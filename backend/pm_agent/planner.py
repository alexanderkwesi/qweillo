import json
from sqlmodel import Session

from .llm import LLMAdapter
from .schemas import Project, Milestone, Task, LLMCall


PLANNER_SYSTEM = (
    "You are a senior project planner. Decompose a project brief into 3-6 milestones, "
    "each with acceptance criteria, then decompose each milestone into 2-5 concrete tasks. "
    "Output strictly JSON."
)

SCHEMA_HINT = """{
  "milestones": [
    {"title": "...", "acceptance_criteria": "...",
     "tasks": [{"title": "...", "spec": "..."}]}
  ]
}"""


async def plan_project(session: Session, project: Project,
                       llm: LLMAdapter,
                       context: str = "") -> list[Milestone]:
    user = f"Project: {project.name}\n\nBrief:\n{project.brief}{context}"
    res = await llm.complete(PLANNER_SYSTEM, user, schema_hint=SCHEMA_HINT)

    session.add(LLMCall(project_id=project.id, purpose="plan",
                        model=llm.model,
                        prompt_tokens=res["prompt_tokens"],
                        completion_tokens=res["completion_tokens"],
                        cost=res["cost"], latency_ms=res["latency_ms"]))
    session.commit()

    payload = res.get("json")
    if not isinstance(payload, dict):
        payload = {}
    created = []
    for i, m in enumerate(payload.get("milestones", []), start=1):
        ms = Milestone(project_id=project.id, order=i,
                       title=str(m.get("title", f"Milestone {i}")),
                       acceptance_criteria=str(m.get("acceptance_criteria", "")))
        session.add(ms)
        session.commit()
        session.refresh(ms)
        for t in m.get("tasks", []):
            session.add(Task(milestone_id=ms.id,
                             title=str(t.get("title", "Task")),
                             spec=str(t.get("spec", ""))))
        session.commit()
        created.append(ms)
    if created:
        project.status = "planned"
        session.add(project)
        session.commit()
    return created