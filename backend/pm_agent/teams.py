"""Teams, roles, task assignment and delegation."""
from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import SQLModel, Field, Session, select

from .auth import current_user
from .db import get_session
from .schemas import User, Project, Milestone, Task

Discipline = Literal["frontend", "backend", "fullstack", "other"]


class Team(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str


class TeamMember(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    team_id: int = Field(foreign_key="team.id", index=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    role: str = "member"  # owner | admin | member
    discipline: str = "other"


class ProjectTeam(SQLModel, table=True):
    project_id: int = Field(foreign_key="project.id", primary_key=True)
    team_id: int = Field(foreign_key="team.id", index=True)


class TaskAssignment(SQLModel, table=True):
    task_id: int = Field(foreign_key="task.id", primary_key=True)
    assignee_id: int = Field(foreign_key="user.id", index=True)


class TeamActivity(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    team_id: int = Field(foreign_key="team.id", index=True)
    text: str
    created_at: datetime = Field(default_factory=datetime.utcnow)


class TeamIn(BaseModel):
    name: str

class MemberIn(BaseModel):
    email: str
    discipline: Discipline = "other"

class MemberPatch(BaseModel):
    role: Optional[Literal["admin", "member"]] = None
    discipline: Optional[Discipline] = None

class LinkIn(BaseModel):
    team_id: Optional[int] = None

class AssignIn(BaseModel):
    user_id: Optional[int] = None


router = APIRouter(tags=["teams"])
MANAGERS = ("owner", "admin")


def membership(s: Session, team_id: int, user_id: int) -> Optional[TeamMember]:
    return s.exec(select(TeamMember).where(
        TeamMember.team_id == team_id, TeamMember.user_id == user_id)).first()


def project_role(s: Session, p: Project, user_id: int) -> Optional[str]:
    if p.user_id == user_id:
        return "owner"
    link = s.get(ProjectTeam, p.id)
    m = membership(s, link.team_id, user_id) if link else None
    return m.role if m else None


def team_projects(s: Session, user_id: int) -> list[int]:
    mine = select(TeamMember.team_id).where(TeamMember.user_id == user_id)
    return s.exec(select(ProjectTeam.project_id).where(ProjectTeam.team_id.in_(mine))).all()


def _need(s, team_id, user, roles=("owner", "admin", "member")) -> TeamMember:
    m = membership(s, team_id, user.id)
    if not m:
        raise HTTPException(404, "team not found")
    if m.role not in roles:
        raise HTTPException(403, "You don't have permission to do that.")
    return m


def _log(s, team_id, text):
    s.add(TeamActivity(team_id=team_id, text=text))


def _who(u: User) -> str:
    return u.name or u.email


def _project_tasks(s, project_id):
    return s.exec(select(Task).join(Milestone, Task.milestone_id == Milestone.id)
                  .where(Milestone.project_id == project_id)).all()


def _members(s, team_id):
    links = s.exec(select(ProjectTeam.project_id).where(ProjectTeam.team_id == team_id)).all()
    tasks = {t.id: t for pid in links for t in _project_tasks(s, pid)}
    out = []
    for m in s.exec(select(TeamMember).where(TeamMember.team_id == team_id)).all():
        u = s.get(User, m.user_id)
        ids = s.exec(select(TaskAssignment.task_id).where(TaskAssignment.assignee_id == u.id)).all()
        mine = [tasks[i] for i in ids if i in tasks]
        done = sum(t.status == "done" for t in mine)
        out.append({"user_id": u.id, "name": _who(u), "email": u.email, "role": m.role,
                    "discipline": m.discipline, "open": len(mine) - done, "done": done})
    return out


@router.get("/teams")
def list_teams(user: User = Depends(current_user), s: Session = Depends(get_session)):
    rows = s.exec(select(Team, TeamMember).join(TeamMember, TeamMember.team_id == Team.id)
                  .where(TeamMember.user_id == user.id)).all()
    return [{"id": t.id, "name": t.name, "role": m.role} for t, m in rows]


@router.post("/teams")
def create_team(body: TeamIn, user: User = Depends(current_user),
                s: Session = Depends(get_session)):
    if not body.name.strip():
        raise HTTPException(400, "Team name is required.")
    t = Team(name=body.name.strip())
    s.add(t); s.commit(); s.refresh(t)
    s.add(TeamMember(team_id=t.id, user_id=user.id, role="owner")); s.commit()
    return t


@router.get("/teams/{tid}")
def get_team(tid: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
    me = _need(s, tid, user)
    activity = s.exec(select(TeamActivity).where(TeamActivity.team_id == tid)
                      .order_by(TeamActivity.id.desc()).limit(20)).all()
    return {"id": tid, "name": s.get(Team, tid).name, "my_role": me.role,
            "members": _members(s, tid), "activity": [a.text for a in activity]}


@router.post("/teams/{tid}/members")
def add_member(tid: int, body: MemberIn, user: User = Depends(current_user),
               s: Session = Depends(get_session)):
    _need(s, tid, user, MANAGERS)
    u = s.exec(select(User).where(User.email == body.email.strip())).first()
    if not u:
        raise HTTPException(404, "No account with that email. Ask them to sign up first.")
    if membership(s, tid, u.id):
        raise HTTPException(409, "Already on this team.")
    s.add(TeamMember(team_id=tid, user_id=u.id, discipline=body.discipline))
    _log(s, tid, f"{_who(user)} added {_who(u)}")
    s.commit()
    return {"ok": True}


@router.patch("/teams/{tid}/members/{uid}")
def update_member(tid: int, uid: int, body: MemberPatch,
                  user: User = Depends(current_user), s: Session = Depends(get_session)):
    me = _need(s, tid, user, MANAGERS)
    m = membership(s, tid, uid)
    if not m:
        raise HTTPException(404, "member not found")
    if body.role:
        if me.role != "owner" or m.role == "owner":
            raise HTTPException(403, "Only the owner can choose admins.")
        m.role = body.role
        _log(s, tid, f"{_who(user)} made {_who(s.get(User, uid))} {body.role}")
    if body.discipline:
        m.discipline = body.discipline
    s.add(m); s.commit()
    return {"ok": True}


@router.delete("/teams/{tid}/members/{uid}")
def remove_member(tid: int, uid: int, user: User = Depends(current_user),
                  s: Session = Depends(get_session)):
    me = _need(s, tid, user)
    m = membership(s, tid, uid)
    if not m:
        raise HTTPException(404, "member not found")
    allowed = uid == user.id or me.role == "owner" or (me.role == "admin" and m.role == "member")
    if m.role == "owner" or not allowed:
        raise HTTPException(403, "You can't remove this member.")
    for link in s.exec(select(ProjectTeam).where(ProjectTeam.team_id == tid)).all():
        for t in _project_tasks(s, link.project_id):
            a = s.get(TaskAssignment, t.id)
            if a and a.assignee_id == uid:
                s.delete(a)
    s.delete(m)
    _log(s, tid, f"{_who(user)} removed {_who(s.get(User, uid))}")
    s.commit()
    return {"ok": True}


@router.put("/projects/{pid}/team")
def link_team(pid: int, body: LinkIn, user: User = Depends(current_user),
              s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    if not p or p.user_id != user.id:
        raise HTTPException(404, "Only the project owner can change its team.")
    if body.team_id:
        _need(s, body.team_id, user, MANAGERS)
    link = s.get(ProjectTeam, pid)
    if link and link.team_id == body.team_id:
        return {"ok": True}
    for t in _project_tasks(s, pid):
        a = s.get(TaskAssignment, t.id)
        if a:
            s.delete(a)
    if link:
        s.delete(link); s.commit()
    if body.team_id:
        s.add(ProjectTeam(project_id=pid, team_id=body.team_id))
        _log(s, body.team_id, f"{_who(user)} linked project {p.name}")
    s.commit()
    return {"ok": True}


@router.get("/projects/{pid}/assignees")
def assignees(pid: int, user: User = Depends(current_user), s: Session = Depends(get_session)):
    p = s.get(Project, pid)
    role = project_role(s, p, user.id) if p else None
    if not role:
        raise HTTPException(404, "not found")
    link = s.get(ProjectTeam, pid)
    found = {t.id: s.get(TaskAssignment, t.id) for t in _project_tasks(s, pid)}
    return {"me": user.id, "can_manage": role in MANAGERS, "can_link": p.user_id == user.id,
            "team_id": link.team_id if link else None,
            "members": _members(s, link.team_id) if link else [],
            "assignments": {k: a.assignee_id for k, a in found.items() if a}}


@router.put("/tasks/{task_id}/assignee")
def assign(task_id: int, body: AssignIn, user: User = Depends(current_user),
           s: Session = Depends(get_session)):
    """Managers assign anyone; the current assignee may delegate to a teammate."""
    task = s.get(Task, task_id)
    ms = s.get(Milestone, task.milestone_id) if task else None
    p = s.get(Project, ms.project_id) if ms else None
    role = project_role(s, p, user.id) if p else None
    link = s.get(ProjectTeam, p.id) if role else None
    if not link:
        raise HTTPException(404, "Task not found, or its project has no team.")
    cur = s.get(TaskAssignment, task_id)
    delegating = bool(cur and cur.assignee_id == user.id and body.user_id)
    if role not in MANAGERS and not delegating:
        raise HTTPException(403, "Only an admin or the current assignee can do that.")
    if body.user_id is None:
        if cur:
            s.delete(cur)
        _log(s, link.team_id, f"{_who(user)} unassigned: {task.title}")
    else:
        if not membership(s, link.team_id, body.user_id):
            raise HTTPException(400, "That person is not on this team.")
        verb = "delegated" if delegating else "assigned"
        cur = cur or TaskAssignment(task_id=task_id, assignee_id=body.user_id)
        cur.assignee_id = body.user_id
        s.add(cur)
        _log(s, link.team_id,
             f"{_who(user)} {verb} \"{task.title}\" to {_who(s.get(User, body.user_id))}")
    s.commit()
    return {"ok": True}
