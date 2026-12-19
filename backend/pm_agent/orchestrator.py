from sqlmodel import Session, select

from .llm import LLMAdapter
from .planner import plan_project
from .runner import run_milestone
from .checker import check_milestone
from .schemas import Milestone, Task
from .config import MAX_MILESTONE_ITERATIONS


async def advance(session: Session, milestone: Milestone, llm: LLMAdapter, brief: str):
    """Run + check loop with iteration cap."""
    for iteration in range(MAX_MILESTONE_ITERATIONS):
        milestone.iterations = iteration + 1
        session.add(milestone)
        session.commit()

        async for _ in run_milestone(session, milestone, llm, brief):
            pass  # caller may stream separately; here we drain

        result = await check_milestone(session, milestone, llm)
        if result.passed:
            milestone.status = "approved"
            session.add(milestone)
            session.commit()
            return {"passed": True, "score": result.score,
                    "iterations": iteration + 1}

        # create remediation tasks
        for gap in result.remediation:
            session.add(Task(milestone_id=milestone.id,
                             title=f"[remediation] {gap[:60]}",
                             spec=gap))
        session.commit()
        milestone.status = "planned"
        session.add(milestone)
        session.commit()

    milestone.status = "failed"
    session.add(milestone)
    session.commit()
    return {"passed": False, "iterations": MAX_MILESTONE_ITERATIONS}