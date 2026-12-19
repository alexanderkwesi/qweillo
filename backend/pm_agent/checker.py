from sqlmodel import Session, select

from .llm import LLMAdapter
from .schemas import Milestone, Task, Artifact, LLMCall, CheckerResult


CHECKER_SYSTEM = (
    "You are a strict milestone reviewer. Given acceptance criteria and produced "
    "artifacts, judge whether the milestone is genuinely complete. Return JSON."
)

SCHEMA_HINT = """{
  "passed": true,
  "score": 0.0,
  "gaps": ["..."],
  "remediation": ["..."]
}"""


async def check_milestone(session: Session, milestone: Milestone,
                          llm: LLMAdapter) -> CheckerResult:
    tasks = session.exec(select(Task).where(Task.milestone_id == milestone.id)).all()

    # --- deterministic guards ---
    missing = [t.title for t in tasks if t.status != "done"]
    if missing:
        return CheckerResult(passed=False, score=0.0,
                             gaps=[f"Tasks not complete: {missing}"],
                             remediation=["Complete pending tasks before checking."])

    artifacts = []
    for t in tasks:
        if t.artifact_ref:
            a = session.get(Artifact, int(t.artifact_ref))
            if a and a.content.strip():
                artifacts.append(f"### {t.title}\n{a.content[:1500]}")

    if not artifacts:
        return CheckerResult(passed=False, score=0.0,
                             gaps=["No non-empty artifacts produced."],
                             remediation=["Re-run tasks; ensure outputs are generated."])

    user = (f"Milestone: {milestone.title}\n"
            f"Acceptance criteria:\n{milestone.acceptance_criteria}\n\n"
            f"Artifacts:\n\n" + "\n\n".join(artifacts))

    res = await llm.complete(CHECKER_SYSTEM, user, schema_hint=SCHEMA_HINT)

    session.add(LLMCall(project_id=milestone.project_id, purpose="check",
                        model=llm.model,
                        prompt_tokens=res["prompt_tokens"],
                        completion_tokens=res["completion_tokens"],
                        cost=res["cost"], latency_ms=res["latency_ms"]))
    session.commit()

    payload = res.get("json")
    if not isinstance(payload, dict):
        payload = {}
    try:
        return CheckerResult(
            passed=bool(payload.get("passed", False)),
            score=float(payload.get("score", 0.0)),
            gaps=list(payload.get("gaps", [])),
            remediation=list(payload.get("remediation", [])),
        )
    except Exception:
        return CheckerResult(passed=False, score=0.0,
                             gaps=["Checker returned malformed JSON."],
                             remediation=["Re-run check."])