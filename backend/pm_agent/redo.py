"""Redo a project with modifications, as a new version or in place."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select, delete

from .analysis import Analysis, TaskSchedule
from .auth import current_user
from .db import get_session
from .delivery import TaskDocument
from .planner import plan_project
from .schemas import User, Project, Milestone, Task, Artifact
from .taskboard import TaskComment, TaskMeta
from .teams import ProjectTeam, TaskAssignment, project_role


class RedoIn(BaseModel):
    name: str
    brief: str
    changes: str = ""
    mode: Literal["copy", "replace"] = "copy"


def build_router(llm, metered) -> APIRouter:
    router = APIRouter(tags=["redo"])

    @router.post("/projects/{pid}/redo")
    async def redo(pid: int, body: RedoIn, user: User = Depends(current_user),
                   s: Session = Depends(get_session)):
        p = s.get(Project, pid)
        role = project_role(s, p, user.id) if p else None
        if not role:
            raise HTTPException(404, "not found")
        if role == "member":
            raise HTTPException(403, "Only an admin can redo a project.")
        name, brief = body.name.strip(), body.brief.strip()
        if not name or not brief:
            raise HTTPException(400, "Name and brief are required.")
        if body.changes.strip():
            brief += f"\n\nRequested changes: {body.changes.strip()}"

        old = s.exec(select(Milestone).where(Milestone.project_id == pid)
                     .order_by(Milestone.order)).all()
        if body.mode == "replace" and any(m.status == "running" for m in old):
            raise HTTPException(409, "A milestone is still running.")
        if body.mode == "replace" and s.exec(select(TaskDocument.id)
                .join(Task, TaskDocument.task_id == Task.id)
                .where(Task.milestone_id.in_([m.id for m in old]))).first():
            raise HTTPException(409, "This project has submitted documents. Save as a new project to keep them.")
        context = ""
        if old:
            context = "\n\nPrevious plan (revise it to fit the brief and changes):\n" + "\n".join(
                f"- {m.title}: {m.acceptance_criteria}" for m in old)

        if body.mode == "copy":
            target = Project(user_id=p.user_id, name=name, brief=brief)
        else:
            target, before = p, (p.name, p.brief)
            target.name, target.brief = name, brief
        s.add(target); s.commit(); s.refresh(target)

        def undo():
            s.rollback()
            if body.mode == "copy":
                s.delete(target)
            else:
                target.name, target.brief = before
                s.add(target)
            s.commit()

        try:
            with metered(s, user.id, target.id):
                new = await plan_project(s, target, llm, context)
        except Exception:
            undo()
            raise
        if not new:
            undo()
            raise HTTPException(502, "The model did not return a usable plan. Nothing was changed.")

        if body.mode == "copy":
            link = s.get(ProjectTeam, pid)
            if link:
                s.add(ProjectTeam(project_id=target.id, team_id=link.team_id))
        else:
            # remove the old plan only now that the new one exists; children first
            mids = [m.id for m in old]
            tids = s.exec(select(Task.id).where(Task.milestone_id.in_(mids))).all()
            for model, column, ids in [
                (TaskSchedule, TaskSchedule.task_id, tids),
                (TaskAssignment, TaskAssignment.task_id, tids),
                (TaskMeta, TaskMeta.task_id, tids),
                (TaskComment, TaskComment.task_id, tids),
                (Artifact, Artifact.task_id, tids),
                (Task, Task.id, tids),
                (Milestone, Milestone.id, mids),
            ]:
                s.exec(delete(model).where(column.in_(ids)))
            s.exec(delete(Analysis).where(Analysis.project_id == pid))
        s.commit()
        return {"id": target.id}

    return router
