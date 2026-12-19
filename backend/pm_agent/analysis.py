"""Gantt schedule, use case / collaboration diagrams and test case analysis."""
import json
from datetime import timedelta
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ValidationError
from sqlmodel import SQLModel, Field, Session, select

from .auth import current_user
from .db import get_session
from .schemas import User, Project, Milestone, Task, LLMCall
from .teams import TaskAssignment, project_role


class Analysis(SQLModel, table=True):
    project_id: int = Field(foreign_key="project.id", primary_key=True)
    kind: str = Field(primary_key=True)
    data: str


class TaskSchedule(SQLModel, table=True):
    task_id: int = Field(foreign_key="task.id", primary_key=True)
    days: int = 2


class UseCase(BaseModel):
    name: str
    actors: List[str] = []

class UseCaseDiagram(BaseModel):
    system: str
    actors: List[str]
    use_cases: List[UseCase]

class Message(BaseModel):
    source: str
    target: str
    label: str

class Collaboration(BaseModel):
    objects: List[str]
    messages: List[Message]

class TestCase(BaseModel):
    milestone: int
    title: str
    type: str = "positive"
    priority: str = "medium"
    steps: List[str] = []
    expected: str = ""
    status: str = "not run"

class Tests(BaseModel):
    cases: List[TestCase]


KINDS = {
    "usecase": (UseCaseDiagram, "Identify the actors and 4-10 use cases.",
        '{"system":"...","actors":["User"],"use_cases":[{"name":"Log in","actors":["User"]}]}'),
    "collaboration": (Collaboration, "Model the main scenario as a UML collaboration diagram: 3-7 objects and 5-12 messages in order.",
        '{"objects":["User","WebApp"],"messages":[{"source":"User","target":"WebApp","label":"login()"}]}'),
    "tests": (Tests, "Write 2-3 test cases per milestone, covering positive, negative and boundary cases.",
        '{"cases":[{"milestone":1,"title":"...","type":"negative","priority":"high","steps":["..."],"expected":"..."}]}'),
}


class DaysIn(BaseModel):
    days: int

class StatusIn(BaseModel):
    status: Literal["not run", "passed", "failed", "blocked"]


def build_router(llm, metered) -> APIRouter:
    router = APIRouter(tags=["analysis"])

    def load(s, pid, user):
        p = s.get(Project, pid)
        role = project_role(s, p, user.id) if p else None
        if not role:
            raise HTTPException(404, "not found")
        return p, role

    def milestones(s, pid):
        return s.exec(select(Milestone).where(Milestone.project_id == pid)
                      .order_by(Milestone.order)).all()

    @router.get("/projects/{pid}/gantt")
    def gantt(pid: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
        p, _ = load(s, pid, user)
        rows, start = [], 0
        for m in milestones(s, pid):
            # one person's tasks run in sequence; different people work in parallel
            free = {}
            for t in s.exec(select(Task).where(Task.milestone_id == m.id).order_by(Task.id)).all():
                a = s.get(TaskAssignment, t.id)
                who = s.get(User, a.assignee_id) if a else None
                key = who.id if who else 0
                plan = s.get(TaskSchedule, t.id)
                days = plan.days if plan else 2
                begin = free.get(key, start)
                free[key] = begin + days
                rows.append({"task_id": t.id, "title": t.title, "milestone": m.order,
                             "assignee": (who.name or who.email) if who else "Unassigned",
                             "start": begin, "days": days, "status": t.status})
            start = max(free.values(), default=start)
        return {"start_date": p.created_at.date().isoformat(), "rows": rows}

    @router.put("/tasks/{task_id}/schedule")
    def schedule(task_id: int, body: DaysIn, user: User = Depends(current_user),
                 s: Session = Depends(get_session)):
        t = s.get(Task, task_id)
        if not t:
            raise HTTPException(404, "not found")
        _, role = load(s, s.get(Milestone, t.milestone_id).project_id, user)
        if role == "member":
            raise HTTPException(403, "Only an admin can change the schedule.")
        row = s.get(TaskSchedule, task_id) or TaskSchedule(task_id=task_id)
        row.days = min(max(body.days, 1), 90)
        s.add(row); s.commit()
        return {"ok": True}

    @router.get("/projects/{pid}/analysis/{kind}")
    def read(pid: int, kind: str, user: User = Depends(current_user),
             s: Session = Depends(get_session)):
        load(s, pid, user)
        row = s.get(Analysis, (pid, kind))
        return {"data": json.loads(row.data) if row else None,
                "milestones": [m.order for m in milestones(s, pid)]}

    @router.post("/projects/{pid}/analysis/{kind}")
    async def generate(pid: int, kind: str, user: User = Depends(current_user),
                       s: Session = Depends(get_session)):
        p, role = load(s, pid, user)
        if kind not in KINDS:
            raise HTTPException(404, "unknown analysis")
        if role == "member":
            raise HTTPException(403, "Only an admin can generate this.")
        model, ask, hint = KINDS[kind]
        plan = "\n".join(f"{m.order}. {m.title}: {m.acceptance_criteria}" for m in milestones(s, pid))
        with metered(s, user.id, pid):
            res = await llm.complete(f"You are a software analyst. {ask} Return JSON only.",
                                     f"Project: {p.name}\n{p.brief}\n\nMilestones:\n{plan}",
                                     schema_hint=hint)
            s.add(LLMCall(project_id=pid, purpose=kind, model=llm.model,
                          prompt_tokens=res["prompt_tokens"],
                          completion_tokens=res["completion_tokens"],
                          cost=res["cost"], latency_ms=res["latency_ms"]))
            s.commit()
        try:
            data = model.model_validate(res.get("json")).model_dump()
        except ValidationError:
            raise HTTPException(502, "The model returned an unusable result. Try again.")
        row = s.get(Analysis, (pid, kind)) or Analysis(project_id=pid, kind=kind, data="")
        row.data = json.dumps(data)
        s.add(row); s.commit()
        return {"data": data}

    @router.patch("/projects/{pid}/tests/{index}")
    def set_status(pid: int, index: int, body: StatusIn, user: User = Depends(current_user),
                   s: Session = Depends(get_session)):
        load(s, pid, user)
        row = s.get(Analysis, (pid, "tests"))
        data = json.loads(row.data) if row else {"cases": []}
        if not 0 <= index < len(data["cases"]):
            raise HTTPException(404, "test case not found")
        data["cases"][index]["status"] = body.status
        row.data = json.dumps(data)
        s.add(row); s.commit()
        return {"ok": True}

    return router
