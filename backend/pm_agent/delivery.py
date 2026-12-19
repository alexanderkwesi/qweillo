"""Task documents with sign-off, and DevOps sprint generation."""
import json
from datetime import date, datetime, timedelta
from typing import Literal, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlmodel import SQLModel, Field, Session, select

from .analysis import Analysis, TaskSchedule
from .auth import current_user
from .db import get_session
from .schemas import User, Project, Milestone, Task, LLMCall
from .teams import TaskAssignment, project_role

MAX_BYTES = 10 * 1024 * 1024
PHASES = ["plan", "code", "build", "test", "release", "deploy", "operate", "monitor"]


class TaskDocument(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    task_id: int = Field(foreign_key="task.id", index=True)
    filename: str
    data: bytes
    uploaded_by: int = Field(foreign_key="user.id")
    status: str = "pending"  # pending | approved | rejected
    comment: str = ""
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None


class ReviewIn(BaseModel):
    decision: Literal["approved", "rejected"]
    comment: str = ""

class SprintIn(BaseModel):
    weeks: int = 2
    capacity: int = 10  # task-days per sprint
    start: date


def build_router(llm, metered) -> APIRouter:
    router = APIRouter(tags=["delivery"])

    def load(s, pid, user):
        p = s.get(Project, pid)
        role = project_role(s, p, user.id) if p else None
        if not role:
            raise HTTPException(404, "not found")
        return p, role

    def load_task(s, task_id, user):
        t = s.get(Task, task_id)
        if not t:
            raise HTTPException(404, "not found")
        _, role = load(s, s.get(Milestone, t.milestone_id).project_id, user)
        return t, role

    def tasks_of(s, pid):
        return s.exec(select(Task, Milestone).join(Milestone, Task.milestone_id == Milestone.id)
                      .where(Milestone.project_id == pid)
                      .order_by(Milestone.order, Task.id)).all()

    @router.post("/tasks/{task_id}/documents")
    async def upload(task_id: int, file: UploadFile = File(...),
                     user: User = Depends(current_user), s: Session = Depends(get_session)):
        _, role = load_task(s, task_id, user)
        a = s.get(TaskAssignment, task_id)
        if role == "member" and not (a and a.assignee_id == user.id):
            raise HTTPException(403, "Only the assignee or a lead can upload here.")
        data = await file.read(MAX_BYTES + 1)
        if not data or len(data) > MAX_BYTES:
            raise HTTPException(400, "File must be between 1 byte and 10 MB.")
        s.add(TaskDocument(task_id=task_id, filename=(file.filename or "document")[:200],
                           data=data, uploaded_by=user.id))
        s.commit()
        return {"ok": True}

    @router.get("/projects/{pid}/documents")
    def documents(pid: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
        _, role = load(s, pid, user)
        titles = {t.id: t.title for t, _ in tasks_of(s, pid)}
        D = TaskDocument
        rows = s.exec(select(D.id, D.task_id, D.filename, D.uploaded_by, D.status,
                             D.comment, D.reviewed_by, D.reviewed_at)
                      .where(D.task_id.in_(list(titles))).order_by(D.id)).all()

        def name(uid):
            u = s.get(User, uid) if uid else None
            return (u.name or u.email) if u else None

        return [{"id": r.id, "task_id": r.task_id, "task": titles[r.task_id],
                 "filename": r.filename, "status": r.status, "comment": r.comment,
                 "uploader": name(r.uploaded_by), "reviewer": name(r.reviewed_by),
                 "reviewed_at": r.reviewed_at,
                 "can_review": r.status == "pending" and role != "member"
                               and (role == "owner" or r.uploaded_by != user.id)}
                for r in rows]

    @router.get("/documents/{doc_id}")
    def download(doc_id: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
        d = s.get(TaskDocument, doc_id)
        if not d:
            raise HTTPException(404, "not found")
        load_task(s, d.task_id, user)
        return Response(d.data, media_type="application/octet-stream", headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(d.filename)}"})

    @router.post("/documents/{doc_id}/review")
    def review(doc_id: int, body: ReviewIn, user: User = Depends(current_user),
               s: Session = Depends(get_session)):
        d = s.get(TaskDocument, doc_id)
        if not d:
            raise HTTPException(404, "not found")
        task, role = load_task(s, d.task_id, user)
        if role == "member" or (role != "owner" and d.uploaded_by == user.id):
            raise HTTPException(403, "A team lead or project manager other than the uploader must sign off.")
        if d.status != "pending":
            raise HTTPException(409, "This document has already been reviewed.")
        if body.decision == "rejected" and not body.comment.strip():
            raise HTTPException(400, "Say why you are rejecting it.")
        d.status, d.comment = body.decision, body.comment.strip()
        d.reviewed_by, d.reviewed_at = user.id, datetime.utcnow()
        s.add(d); s.commit()
        waiting = s.exec(select(TaskDocument.id).where(
            TaskDocument.task_id == task.id, TaskDocument.status == "pending")).first()
        if body.decision == "rejected":
            task.status = "pending"
        elif not waiting:
            task.status = "done"
        s.add(task); s.commit()
        return {"ok": True}

    @router.post("/projects/{pid}/sprints")
    async def sprints(pid: int, body: SprintIn, user: User = Depends(current_user),
                      s: Session = Depends(get_session)):
        p, role = load(s, pid, user)
        if role == "member":
            raise HTTPException(403, "Only a lead can generate sprints.")
        if not (1 <= body.weeks <= 6 and 1 <= body.capacity <= 500):
            raise HTTPException(400, "Use 1-6 weeks and a capacity of 1-500 task-days.")
        groups, load_days = [], 0
        for t, _ in tasks_of(s, pid):
            plan = s.get(TaskSchedule, t.id)
            days = plan.days if plan else 2
            if not groups or load_days + days > body.capacity:
                groups.append([]); load_days = 0
            groups[-1].append(t)
            load_days += days
        if not groups:
            raise HTTPException(400, "Generate a project plan first.")
        listing = "\n".join(f"Sprint {i}: " + "; ".join(t.title for t in g)
                            for i, g in enumerate(groups, 1))
        hint = json.dumps({"sprints": [{"goal": "...", **{k: "..." for k in PHASES}}]})
        with metered(s, user.id, pid):
            res = await llm.complete(
                "You are a DevOps delivery lead. For every sprint, in order, give a goal and one "
                "short concrete activity for each DevOps phase. Return JSON only.",
                f"Project: {p.name}\n{p.brief}\n\n{listing}", schema_hint=hint)
            s.add(LLMCall(project_id=pid, purpose="sprints", model=llm.model,
                          prompt_tokens=res["prompt_tokens"],
                          completion_tokens=res["completion_tokens"],
                          cost=res["cost"], latency_ms=res["latency_ms"]))
            s.commit()
        ai = res.get("json")
        ai = ai.get("sprints") if isinstance(ai, dict) else None
        if not isinstance(ai, list) or not ai:
            raise HTTPException(502, "The model returned an unusable result. Try again.")
        out = []
        for i, g in enumerate(groups):
            info = ai[i] if i < len(ai) and isinstance(ai[i], dict) else {}
            begin = body.start + timedelta(weeks=body.weeks * i)
            out.append({"goal": str(info.get("goal", "Not generated")),
                        "start": begin.isoformat(),
                        "end": (begin + timedelta(weeks=body.weeks, days=-1)).isoformat(),
                        "phases": {k: str(info.get(k, "Not generated")) for k in PHASES},
                        "task_ids": [t.id for t in g], "tasks": [t.title for t in g]})
        row = s.get(Analysis, (pid, "sprints")) or Analysis(project_id=pid, kind="sprints", data="")
        row.data = json.dumps({"sprints": out})
        s.add(row); s.commit()
        return {"ok": True}

    return router
