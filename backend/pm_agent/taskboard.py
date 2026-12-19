"""Task board data (priority, due dates), comments with @mentions,
full-data export (JSON / CSV) and team workload."""
import base64
import csv
import io
import json
from datetime import date, datetime, timedelta
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlmodel import SQLModel, Field, Session, select

from .analysis import Analysis, TaskSchedule
from .auth import current_user
from .db import get_session
from .delivery import TaskDocument
from .schemas import User, Project, Milestone, Task
from .teams import (
    MANAGERS, ProjectTeam, Team, TeamActivity, TeamMember, TaskAssignment,
    project_role, team_projects,
)

Priority = Literal["low", "medium", "high", "urgent"]
PRIORITY_ORDER = {"urgent": 0, "high": 1, "medium": 2, "low": 3}
DEFAULT_TASK_DAYS = 2
MAX_COMMENT = 4000


# ---------- tables ----------

class TaskMeta(SQLModel, table=True):
    task_id: int = Field(foreign_key="task.id", primary_key=True)
    priority: str = "medium"
    due_date: Optional[date] = None


class TaskComment(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    task_id: int = Field(foreign_key="task.id", index=True)
    user_id: int = Field(foreign_key="user.id")
    body: str
    mentions: str = ""  # ",3,7," so "contains ',7,'" finds user 7
    created_at: datetime = Field(default_factory=datetime.utcnow)


# ---------- payloads ----------

class MetaIn(BaseModel):
    priority: Optional[Priority] = None
    due_date: Optional[date] = None
    clear_due: bool = False


class CommentIn(BaseModel):
    body: str
    mentions: List[int] = []


# ---------- helpers ----------

def _name(u: Optional[User]) -> str:
    return (u.name or u.email) if u else "Unknown"


def _project_of_task(s: Session, task_id: int):
    t = s.get(Task, task_id)
    ms = s.get(Milestone, t.milestone_id) if t else None
    p = s.get(Project, ms.project_id) if ms else None
    return t, ms, p


def _load_project(s: Session, pid: int, user: User):
    p = s.get(Project, pid)
    role = project_role(s, p, user.id) if p else None
    if not role:
        raise HTTPException(404, "not found")
    return p, role


def _load_task(s: Session, task_id: int, user: User):
    t, ms, p = _project_of_task(s, task_id)
    role = project_role(s, p, user.id) if p else None
    if not role:
        raise HTTPException(404, "not found")
    return t, ms, p, role


def project_people(s: Session, p: Project) -> dict[int, User]:
    """The project owner plus everyone on its linked team."""
    ids = {p.user_id} if p.user_id else set()
    link = s.get(ProjectTeam, p.id)
    if link:
        ids |= set(s.exec(select(TeamMember.user_id)
                          .where(TeamMember.team_id == link.team_id)).all())
    return {i: s.get(User, i) for i in ids if s.get(User, i)}


def _tasks_rows(s: Session, pid: int):
    return s.exec(select(Task, Milestone).join(Milestone, Task.milestone_id == Milestone.id)
                  .where(Milestone.project_id == pid)
                  .order_by(Milestone.order, Task.id)).all()


def _meta(s: Session, task_id: int):
    m = s.get(TaskMeta, task_id)
    return (m.priority if m else "medium"), (m.due_date if m else None)


def _is_overdue(due: Optional[date], status: str) -> bool:
    return bool(due and status != "done" and due < date.today())


def _task_dict(s: Session, t: Task, ms: Milestone, people: dict[int, User]) -> dict:
    prio, due = _meta(s, t.id)
    a = s.get(TaskAssignment, t.id)
    comments = s.exec(select(TaskComment.id).where(TaskComment.task_id == t.id)).all()
    sched = s.get(TaskSchedule, t.id)
    return {
        "id": t.id, "title": t.title, "spec": t.spec, "status": t.status,
        "milestone_id": ms.id, "milestone_title": ms.title, "milestone_order": ms.order,
        "priority": prio, "due_date": due.isoformat() if due else None,
        "overdue": _is_overdue(due, t.status),
        "days": sched.days if sched else DEFAULT_TASK_DAYS,
        "assignee_id": a.assignee_id if a else None,
        "assignee": _name(people.get(a.assignee_id)) if a else None,
        "comment_count": len(comments),
    }


def _comment_dict(s: Session, c: TaskComment, me: int, can_manage: bool) -> dict:
    author = s.get(User, c.user_id)
    ids = [int(x) for x in c.mentions.split(",") if x]
    return {
        "id": c.id, "body": c.body, "created_at": c.created_at.isoformat(),
        "author_id": c.user_id, "author": _name(author),
        "mentions": [{"user_id": i, "name": _name(s.get(User, i))} for i in ids],
        "can_delete": c.user_id == me or can_manage,
    }


# ---------- export ----------

def _export_project(s: Session, p: Project, include_files: bool) -> dict:
    people = project_people(s, p)
    link = s.get(ProjectTeam, p.id)
    team = s.get(Team, link.team_id) if link else None
    milestones = []
    for ms in s.exec(select(Milestone).where(Milestone.project_id == p.id)
                     .order_by(Milestone.order)).all():
        tasks = []
        for t in s.exec(select(Task).where(Task.milestone_id == ms.id).order_by(Task.id)).all():
            d = _task_dict(s, t, ms, people)
            d["comments"] = [
                {"author": _name(s.get(User, c.user_id)), "body": c.body,
                 "created_at": c.created_at.isoformat()}
                for c in s.exec(select(TaskComment).where(TaskComment.task_id == t.id)
                                .order_by(TaskComment.id)).all()]
            docs = []
            for dc in s.exec(select(TaskDocument).where(TaskDocument.task_id == t.id)).all():
                item = {"filename": dc.filename, "status": dc.status,
                        "review_comment": dc.comment, "size_bytes": len(dc.data)}
                if include_files:
                    item["content_base64"] = base64.b64encode(dc.data).decode()
                docs.append(item)
            d["documents"] = docs
            for k in ("milestone_id", "milestone_title", "milestone_order", "comment_count"):
                d.pop(k)
            tasks.append(d)
        milestones.append({
            "id": ms.id, "order": ms.order, "title": ms.title,
            "acceptance_criteria": ms.acceptance_criteria, "status": ms.status,
            "forecast_cost": ms.forecast_cost, "actual_cost": ms.actual_cost,
            "tasks": tasks})
    analysis = {a.kind: _loads(a.data) for a in
                s.exec(select(Analysis).where(Analysis.project_id == p.id)).all()}
    return {"id": p.id, "name": p.name, "brief": p.brief, "status": p.status,
            "created_at": p.created_at.isoformat(), "team": team.name if team else None,
            "milestones": milestones, "analysis": analysis}


def _loads(raw: str):
    try:
        return json.loads(raw)
    except ValueError:
        return raw


TASK_COLUMNS = ["project", "milestone", "task_id", "title", "spec", "status", "priority",
                "due_date", "overdue", "assignee", "estimate_days", "comments"]


def _csv(rows: list[list], header: list[str]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    for r in rows:
        # neutralise spreadsheet formula injection in user-supplied text
        w.writerow([("'" + c) if isinstance(c, str) and c and c[0] in "=+-@\t\r" else c for c in r])
    return "\ufeff" + buf.getvalue()


def _export_response(data: dict, fmt: str, kind: str, stem: str) -> Response:
    stamp = date.today().isoformat()
    if fmt == "json":
        return Response(json.dumps(data, indent=2, ensure_ascii=False), media_type="application/json",
                        headers={"Content-Disposition": f'attachment; filename="{stem}-{stamp}.json"'})
    rows, header = [], TASK_COLUMNS
    if kind == "comments":
        header = ["project", "milestone", "task", "author", "created_at", "comment"]
    for p in data["projects"]:
        for ms in p["milestones"]:
            for t in ms["tasks"]:
                if kind == "comments":
                    rows += [[p["name"], ms["title"], t["title"], c["author"], c["created_at"], c["body"]]
                             for c in t["comments"]]
                else:
                    rows.append([p["name"], ms["title"], t["id"], t["title"], t["spec"], t["status"],
                                 t["priority"], t["due_date"] or "", t["overdue"],
                                 t["assignee"] or "", t["days"],
                                 " | ".join(f'{c["author"]}: {c["body"]}' for c in t["comments"])])
    return Response(_csv(rows, header), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{stem}-{kind}-{stamp}.csv"'})


# ---------- router ----------

router = APIRouter(tags=["taskboard"])


@router.get("/projects/{pid}/board")
def board(pid: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
    p, role = _load_project(s, pid, user)
    people = project_people(s, p)
    tasks = [_task_dict(s, t, ms, people) for t, ms in _tasks_rows(s, pid)]
    return {"me": user.id, "can_manage": role in MANAGERS, "tasks": tasks,
            "people": [{"user_id": i, "name": _name(u)} for i, u in people.items()]}


@router.put("/tasks/{task_id}/meta")
def set_meta(task_id: int, body: MetaIn, user: User = Depends(current_user),
             s: Session = Depends(get_session)):
    t, ms, p, role = _load_task(s, task_id, user)
    a = s.get(TaskAssignment, task_id)
    if role not in MANAGERS and not (a and a.assignee_id == user.id):
        raise HTTPException(403, "Only the assignee or a lead can change priority and due date.")
    meta = s.get(TaskMeta, task_id) or TaskMeta(task_id=task_id)
    if body.priority:
        meta.priority = body.priority
    if body.clear_due:
        meta.due_date = None
    elif body.due_date:
        meta.due_date = body.due_date
    s.add(meta); s.commit()
    return {"ok": True}


@router.get("/tasks/{task_id}/comments")
def list_comments(task_id: int, user: User = Depends(current_user),
                  s: Session = Depends(get_session)):
    t, ms, p, role = _load_task(s, task_id, user)
    rows = s.exec(select(TaskComment).where(TaskComment.task_id == task_id)
                  .order_by(TaskComment.id)).all()
    return [_comment_dict(s, c, user.id, role in MANAGERS) for c in rows]


@router.post("/tasks/{task_id}/comments")
def add_comment(task_id: int, body: CommentIn, user: User = Depends(current_user),
                s: Session = Depends(get_session)):
    t, ms, p, role = _load_task(s, task_id, user)
    text = body.body.strip()
    if not text:
        raise HTTPException(400, "Write something first.")
    if len(text) > MAX_COMMENT:
        raise HTTPException(400, f"Comments are limited to {MAX_COMMENT} characters.")
    people = project_people(s, p)
    mentioned = sorted({i for i in body.mentions if i in people and i != user.id})
    c = TaskComment(task_id=task_id, user_id=user.id, body=text,
                    mentions="," + ",".join(map(str, mentioned)) + "," if mentioned else "")
    s.add(c)
    link = s.get(ProjectTeam, p.id)
    if link and mentioned:
        names = ", ".join(_name(people[i]) for i in mentioned)
        s.add(TeamActivity(team_id=link.team_id,
                           text=f'{_name(user)} mentioned {names} on "{t.title}"'))
    s.commit(); s.refresh(c)
    return _comment_dict(s, c, user.id, role in MANAGERS)


@router.delete("/comments/{cid}")
def delete_comment(cid: int, user: User = Depends(current_user),
                   s: Session = Depends(get_session)):
    c = s.get(TaskComment, cid)
    if not c:
        raise HTTPException(404, "not found")
    t, ms, p, role = _load_task(s, c.task_id, user)
    if c.user_id != user.id and role not in MANAGERS:
        raise HTTPException(403, "You can only delete your own comments.")
    s.delete(c); s.commit()
    return {"ok": True}


@router.get("/me/mentions")
def my_mentions(user: User = Depends(current_user), s: Session = Depends(get_session)):
    rows = s.exec(select(TaskComment).where(TaskComment.mentions.contains(f",{user.id},"))
                  .order_by(TaskComment.id.desc()).limit(50)).all()
    out = []
    for c in rows:
        t, ms, p = _project_of_task(s, c.task_id)
        if not p or not project_role(s, p, user.id):
            continue
        out.append({"id": c.id, "body": c.body, "created_at": c.created_at.isoformat(),
                    "author": _name(s.get(User, c.user_id)), "task": t.title,
                    "project_id": p.id, "project": p.name, "milestone_id": ms.id})
        if len(out) == 10:
            break
    return out


@router.get("/projects/{pid}/export")
def export_project(pid: int, format: Literal["json", "csv"] = "json",
                   kind: Literal["tasks", "comments"] = "tasks", include_files: bool = False,
                   user: User = Depends(current_user), s: Session = Depends(get_session)):
    p, _ = _load_project(s, pid, user)
    data = {"exported_at": datetime.utcnow().isoformat() + "Z",
            "projects": [_export_project(s, p, include_files)]}
    stem = "".join(ch if ch.isalnum() else "-" for ch in p.name.lower()).strip("-") or "project"
    return _export_response(data, format, kind, stem)


@router.get("/export")
def export_all(format: Literal["json", "csv"] = "json",
               kind: Literal["tasks", "comments"] = "tasks", include_files: bool = False,
               user: User = Depends(current_user), s: Session = Depends(get_session)):
    projects = s.exec(select(Project).where(
        (Project.user_id == user.id) | Project.id.in_(team_projects(s, user.id)))
        .order_by(Project.id)).all()
    data = {"exported_at": datetime.utcnow().isoformat() + "Z",
            "account": user.email,
            "projects": [_export_project(s, p, include_files) for p in projects]}
    return _export_response(data, format, kind, "qweillo-export")


@router.get("/workload")
def workload(capacity_days: int = Query(10, ge=1, le=200), team_id: Optional[int] = None,
             user: User = Depends(current_user), s: Session = Depends(get_session)):
    """Open work per person across the projects linked to each team the caller is on.

    A person is *over* when their open estimated days exceed `capacity_days`,
    and *under* when they are below 40% of it.
    """
    q = select(Team, TeamMember).join(TeamMember, TeamMember.team_id == Team.id) \
        .where(TeamMember.user_id == user.id)
    if team_id:
        q = q.where(Team.id == team_id)
    today = date.today()
    soon = today + timedelta(days=7)
    teams_out = []
    for team, mine in s.exec(q).all():
        pids = s.exec(select(ProjectTeam.project_id).where(ProjectTeam.team_id == team.id)).all()
        open_tasks = {}
        for pid in pids:
            for t, ms in _tasks_rows(s, pid):
                if t.status != "done":
                    open_tasks[t.id] = (t, pid)
        per = {}
        unassigned = {"tasks": 0, "days": 0}
        for tid, (t, pid) in open_tasks.items():
            sched = s.get(TaskSchedule, tid)
            days = sched.days if sched else DEFAULT_TASK_DAYS
            prio, due = _meta(s, tid)
            a = s.get(TaskAssignment, tid)
            if not a:
                unassigned["tasks"] += 1; unassigned["days"] += days
                continue
            r = per.setdefault(a.assignee_id, {
                "open_tasks": 0, "open_days": 0, "overdue": 0, "due_soon": 0,
                "urgent": 0, "task_titles": []})
            r["open_tasks"] += 1; r["open_days"] += days
            r["overdue"] += bool(due and due < today)
            r["due_soon"] += bool(due and today <= due <= soon)
            r["urgent"] += prio in ("urgent", "high")
            if len(r["task_titles"]) < 5:
                r["task_titles"].append(t.title)
        members = []
        for m in s.exec(select(TeamMember).where(TeamMember.team_id == team.id)).all():
            u = s.get(User, m.user_id)
            r = per.get(m.user_id, {"open_tasks": 0, "open_days": 0, "overdue": 0,
                                    "due_soon": 0, "urgent": 0, "task_titles": []})
            load = r["open_days"] / capacity_days
            state = "over" if load > 1 else "under" if load < 0.4 else "balanced"
            members.append({"user_id": u.id, "name": _name(u), "role": m.role,
                            "discipline": m.discipline, **r,
                            "capacity_days": capacity_days,
                            "load_pct": round(load * 100), "state": state})
        members.sort(key=lambda x: -x["load_pct"])
        teams_out.append({"id": team.id, "name": team.name, "my_role": mine.role,
                          "projects": len(pids), "members": members,
                          "unassigned": unassigned})
    return {"capacity_days": capacity_days, "teams": teams_out}
