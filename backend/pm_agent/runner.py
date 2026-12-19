from typing import AsyncIterator
from sqlmodel import Session, select

from .llm import LLMAdapter
from .schemas import Milestone, Task, Artifact, LLMCall
from .config import TOKEN_BUDGET_PER_MILESTONE


RUNNER_SYSTEM = (
    "You are an autonomous project executor. Given a task spec and project context, "
    "produce the deliverable as concise, well-structured markdown."
)


async def run_milestone(session: Session, milestone: Milestone,
                        llm: LLMAdapter,
                        project_brief: str) -> AsyncIterator[dict]:
    """Yield progress events; caller (WS) forwards to client."""
    tasks = session.exec(select(Task).where(Task.milestone_id == milestone.id)).all()
    tokens_used = 0

    milestone.status = "running"
    session.add(milestone)
    session.commit()
    yield {"event": "milestone_start", "milestone_id": milestone.id,
           "tasks": len(tasks)}

    for task in tasks:
        if tokens_used >= TOKEN_BUDGET_PER_MILESTONE:
            yield {"event": "budget_exceeded",
                   "task_id": task.id, "tokens_used": tokens_used}
            milestone.status = "blocked"
            session.add(milestone)
            session.commit()
            return

        task.status = "running"
        session.add(task)
        session.commit()
        yield {"event": "task_start", "task_id": task.id, "title": task.title}

        user = (f"Project brief:\n{project_brief}\n\n"
                f"Milestone: {milestone.title}\n"
                f"Acceptance criteria: {milestone.acceptance_criteria}\n\n"
                f"Task: {task.title}\nSpec: {task.spec}\n\n"
                f"Produce the deliverable.")

        try:
            res = await llm.complete(RUNNER_SYSTEM, user)
        except Exception:
            # don't leave the task and milestone stuck on "running"
            task.status = "pending"
            milestone.status = "planned"
            session.add(task)
            session.add(milestone)
            session.commit()
            raise
        tokens_used += res["prompt_tokens"] + res["completion_tokens"]

        artifact = Artifact(task_id=task.id, content=res["text"],
                            tokens=res["completion_tokens"])
        session.add(artifact)
        session.commit()
        session.refresh(artifact)

        session.add(LLMCall(project_id=milestone.project_id, purpose=f"task:{task.id}",
                            model=llm.model,
                            prompt_tokens=res["prompt_tokens"],
                            completion_tokens=res["completion_tokens"],
                            cost=res["cost"], latency_ms=res["latency_ms"]))
        session.commit()

        task.status = "done"
        task.artifact_ref = str(artifact.id)
        session.add(task)
        session.commit()

        yield {"event": "task_done", "task_id": task.id,
               "tokens": res["completion_tokens"],
               "artifact_id": artifact.id}

    milestone.status = "checking"
    session.add(milestone)
    session.commit()
    yield {"event": "milestone_ready_for_check", "milestone_id": milestone.id}