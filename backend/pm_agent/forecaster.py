from sqlmodel import Session, select

from .config import price_for
from .schemas import Project, Milestone, Task, LLMCall, ForecastReport, ForecastLine


# heuristic token estimate per task type (conservative)
EST_INPUT_TOKENS_PER_TASK = 800
EST_OUTPUT_TOKENS_PER_TASK = 900


def estimate_milestone_tokens(milestone: Milestone, tasks: list[Task]) -> tuple[int, int]:
    n = max(1, len(tasks))
    inp = EST_INPUT_TOKENS_PER_TASK * n + 400
    out = EST_OUTPUT_TOKENS_PER_TASK * n
    # include checker call
    inp += 600
    out += 300
    return inp, out


def forecast_project(session: Session, project: Project, model: str) -> ForecastReport:
    price = price_for(model)
    milestones = session.exec(
        select(Milestone).where(Milestone.project_id == project.id)
        .order_by(Milestone.order)
    ).all()

    lines = []
    total_forecast = total_actual = cloud_equiv = 0.0

    for ms in milestones:
        tasks = session.exec(select(Task).where(Task.milestone_id == ms.id)).all()
        inp, out = estimate_milestone_tokens(ms, tasks)

        fc = (inp / 1000) * price["input"] + (out / 1000) * price["output"]
        ce = (inp / 1000) * price["cloud_equiv_input"] + \
             (out / 1000) * price["cloud_equiv_output"]

        calls = session.exec(
            select(LLMCall).where(LLMCall.project_id == project.id)
        ).all()
        actual = 0.0
        # Only attribute calls from this milestone by purpose tag
        task_ids = {t.id for t in tasks}
        for c in calls:
            if c.purpose.startswith("task:"):
                try:
                    tid = int(c.purpose.split(":")[1])
                except Exception:
                    continue
                if tid in task_ids:
                    actual += c.cost
            elif c.purpose == "check" and ms.status in ("checking", "approved", "done"):
                actual += c.cost

        ms.forecast_cost = fc
        ms.actual_cost = actual
        session.add(ms)
        session.commit()

        lines.append(ForecastLine(
            milestone_id=ms.id, title=ms.title,
            forecast_cost=round(fc, 6), actual_cost=round(actual, 6),
            variance=round(actual - fc, 6), status=ms.status,
        ))
        total_forecast += fc
        total_actual += actual
        cloud_equiv += ce

    return ForecastReport(
        project_id=project.id,
        total_forecast=round(total_forecast, 6),
        total_actual=round(total_actual, 6),
        total_variance=round(total_actual - total_forecast, 6),
        cloud_equiv_forecast=round(cloud_equiv, 6),
        lines=lines,
    )