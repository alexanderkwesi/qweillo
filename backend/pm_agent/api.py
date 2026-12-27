from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from contextlib import contextmanager
from typing import Literal

import httpx
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlmodel import select, Session

from .config import OLLAMA_MODEL, OLLAMA_BASE_URL
from .db import init_db, get_session
from .llm import LLMAdapter
from .planner import plan_project
from .forecaster import forecast_project
from .schemas import (
    Project, ProjectCreate, Milestone, Task, Artifact, LLMCall, User, Billing,
)
from .auth import router as auth_router, current_user
from .paypal import router as paypal_router, refresh as refresh_billing, paid_user
from .support import build_router as build_support_router
from .teams import TaskAssignment
from .delivery import TaskDocument
from .delivery import build_router as build_delivery_router
from .redo import build_router as build_redo_router
from .analysis import build_router as build_analysis_router
from .teams import router as teams_router, project_role, team_projects
from .taskboard import router as taskboard_router

app = FastAPI(title="PM Agent")
app.add_middleware(
    CORSMiddleware, allow_origins=["*", "http://qweillo-complete-5c445e.localhost:8100" ,"http://localhost:5179"], allow_methods=["*"], allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)
app.include_router(auth_router)
app.include_router(paypal_router)
app.include_router(teams_router, dependencies=[Depends(paid_user)])

from fastapi import APIRouter

auth_router = APIRouter(prefix="/auth", tags=["auth"])

app.include_router(auth_router)  # must come after the handlers

init_db()
llm = LLMAdapter()

LLM_DOWN = (f"The model request failed. Check Ollama is running at {OLLAMA_BASE_URL} "
            f"and that {OLLAMA_MODEL} is pulled.")


@app.exception_handler(httpx.HTTPError)
async def llm_error(request, exc):
    return JSONResponse({"detail": LLM_DOWN}, status_code=502)


def _bump_billing(session: Session, user_id: int, tokens: int) -> None:
    b = session.exec(select(Billing).where(Billing.user_id == user_id)).first()
    if not b:
        return
    b.monthly_token_used += tokens
    from datetime import datetime
    b.updated_at = datetime.utcnow()
    session.add(b)
    session.commit()


def _check_quota(session: Session, user_id: int) -> None:
    b = session.exec(select(Billing).where(Billing.user_id == user_id)).first()
    if not b:
        return
    refresh_billing(session, b)
    if b.monthly_token_used >= b.monthly_token_quota:
        raise HTTPException(402, "monthly token quota exceeded")


def _tokens(session: Session, project_id: int) -> int:
    calls = session.exec(select(LLMCall).where(LLMCall.project_id == project_id)).all()
    return sum(c.prompt_tokens + c.completion_tokens for c in calls)


@contextmanager
def _metered(session: Session, user_id: int, project_id: int):
    """Enforce the quota, then bill the tokens actually used."""
    _check_quota(session, user_id)
    before = _tokens(session, project_id)
    try:
        yield
    finally:
        _bump_billing(session, user_id, _tokens(session, project_id) - before)


@app.get("/health")
def health():
    return {"ok": True, "model": OLLAMA_MODEL}


# ---------- Projects (user-scoped) ----------

@app.post("/projects")
def create_project(payload: ProjectCreate,
                   user: User = Depends(paid_user),
                   s: Session = Depends(get_session)):
    p = Project(user_id=user.id, name=payload.name, brief=payload.brief)
    s.add(p); s.commit(); s.refresh(p)
    return p


@app.get("/projects")
def list_projects(user: User = Depends(paid_user),
                  s: Session = Depends(get_session)):
    return s.exec(select(Project).where(
        (Project.user_id == user.id) | Project.id.in_(team_projects(s, user.id)))).all()


@app.get("/projects/{pid}")
def get_project(pid: int, user: User = Depends(paid_user),
                s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    if not p or not project_role(s, p, user.id):
        raise HTTPException(404, "not found")
    mss = s.exec(select(Milestone).where(Milestone.project_id == pid)
                 .order_by(Milestone.order)).all()
    out = []
    for m in mss:
        tasks = s.exec(select(Task).where(Task.milestone_id == m.id)).all()
        out.append({**m.dict(), "tasks": [t.dict() for t in tasks]})
    return {**p.dict(), "milestones": out}


@app.post("/projects/{pid}/plan")
async def plan(pid: int, user: User = Depends(paid_user),
               s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    if not p or not project_role(s, p, user.id):
        raise HTTPException(404, "not found")
    if project_role(s, p, user.id) == "member":
        raise HTTPException(403, "Only an admin can generate the plan.")
    if s.exec(select(Milestone).where(Milestone.project_id == pid)).first():
        raise HTTPException(409, "This project already has a plan.")
    with _metered(s, user.id, pid):
        mss = await plan_project(s, p, llm)
    if not mss:
        raise HTTPException(502, "The model did not return a usable plan. Try again.")
    return {"milestones": [m.dict() for m in mss]}


# ---------- Milestones ----------

def _load_ms(s: Session, mid: int, user: User) -> Milestone:
    ms = s.get(Milestone, mid)
    if not ms:
        raise HTTPException(404, "not found")
    p = s.get(Project, ms.project_id)
    if not p or not project_role(s, p, user.id):
        raise HTTPException(404, "not found")
    return ms


class TaskStatusIn(BaseModel):
    status: Literal["pending", "running", "done"]


@app.patch("/tasks/{task_id}/status")
def set_task_status(task_id: int, body: TaskStatusIn,
                    user: User = Depends(paid_user),
                    s: Session = Depends(get_session)):
    task = s.get(Task, task_id)
    if not task:
        raise HTTPException(404, "not found")
    ms = _load_ms(s, task.milestone_id, user)
    p = s.get(Project, ms.project_id)
    a = s.get(TaskAssignment, task_id)
    if project_role(s, p, user.id) == "member" and not (a and a.assignee_id == user.id):
        raise HTTPException(403, "Only the assignee or a lead can update this task.")
    # once documents are submitted, sign-off decides completion
    docs = s.exec(select(TaskDocument.status).where(TaskDocument.task_id == task_id)).all()
    if body.status == "done" and docs and ("pending" in docs or "approved" not in docs):
        raise HTTPException(409, "This task needs its documents signed off first.")
    task.status = body.status
    s.add(task)
    if body.status != "done" or ms.status != "done":
        tasks = s.exec(select(Task).where(Task.milestone_id == ms.id)).all()
        started = any(t.status != "pending" for t in tasks)
        ms.status = "running" if started else "planned"
        s.add(ms)
    s.commit()
    return {"ok": True}


@app.post("/milestones/{mid}/approve")
def approve(mid: int, user: User = Depends(paid_user),
            s: Session = Depends(get_session)):
    ms = _load_ms(s, mid, user)
    if project_role(s, s.get(Project, ms.project_id), user.id) == "member":
        raise HTTPException(403, "Only an admin can approve.")
    tasks = s.exec(select(Task).where(Task.milestone_id == mid)).all()
    if not tasks or any(t.status != "done" for t in tasks):
        raise HTTPException(400, "Finish every task before approving this milestone.")
    ms.status = "done"
    s.add(ms); s.commit()
    return {"ok": True, "status": ms.status}


# ---------- Forecast + costs ----------

@app.get("/projects/{pid}/forecast")
def forecast(pid: int, model: str = None,
             user: User = Depends(paid_user),
             s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    if not p or not project_role(s, p, user.id):
        raise HTTPException(404, "not found")
    return forecast_project(s, p, model or OLLAMA_MODEL).dict()


@app.get("/projects/{pid}/costs")
def costs(pid: int, user: User = Depends(paid_user),
          s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    if not p or not project_role(s, p, user.id):
        raise HTTPException(404, "not found")
    calls = s.exec(select(LLMCall).where(LLMCall.project_id == pid)).all()
    return [c.dict() for c in calls]


app.include_router(build_analysis_router(llm, _metered), dependencies=[Depends(paid_user)])


app.include_router(taskboard_router, dependencies=[Depends(paid_user)])


app.include_router(build_redo_router(llm, _metered), dependencies=[Depends(paid_user)])


app.include_router(build_delivery_router(llm, _metered), dependencies=[Depends(paid_user)])


app.include_router(build_support_router(llm))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")
