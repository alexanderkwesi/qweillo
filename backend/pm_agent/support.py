"""Public contact form and support chat."""
import html
import os
import time
from datetime import datetime
from typing import List, Literal, Optional

import httpx
from fastapi import APIRouter, HTTPException, Request, Depends
from pydantic import BaseModel, EmailStr, Field as Limit
from sqlmodel import SQLModel, Field, Session

from .db import get_session
from .emailer import send_email
from .llm import LLMAdapter

CONTACT_TO = os.getenv("SMTP_CONTACT_TO", "")


class ContactMessage(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    email: str
    subject: str
    message: str
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ContactIn(BaseModel):
    name: str = Limit(min_length=1, max_length=100)
    email: EmailStr
    subject: str = Limit(min_length=1, max_length=150)
    message: str = Limit(min_length=10, max_length=4000)
    website: str = ""  # honeypot: people never see this field


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Limit(max_length=2000)

class ChatIn(BaseModel):
    messages: List[Turn] = Limit(min_length=1, max_length=50)


HELP = """You are Qweillo's support assistant. Answer briefly, only from these facts.
- Projects: create one with a name and brief, then Generate plan for milestones and tasks. Redo with changes saves a new version or replaces the plan (replace is blocked once documents exist).
- Tasks: status is To do, In progress or Done. A milestone can be approved when all its tasks are done.
- Teams: create on the Teams page, add people who already have accounts. The owner picks admins. Link a team on the project page. Assignees can delegate their tasks.
- Sign-off: upload a document (10 MB max) on a task; the project owner or a team admin approves or rejects it.
- Diagrams & tests: Gantt chart, use case and collaboration diagrams, test cases. Sprints: DevOps sprints from the project page.
- Billing: Settings page, PayPal monthly subscription, cancel any time; access lasts to the end of the paid period. Free plan has 100,000 AI tokens a month.
- Password: use Forgot password on the login page.
You cannot see or change accounts. If unsure, or for payments, refunds or data requests, send people to the Contact page at /contact."""

_hits: dict[str, list[float]] = {}


def _limit(request: Request, key: str, most: int, seconds: int):
    # in memory, per server process
    k = f"{key}:{request.client.host if request.client else '?'}"
    now = time.time()
    recent = [t for t in _hits.get(k, []) if now - t < seconds]
    if len(recent) >= most:
        raise HTTPException(429, "Too many messages. Please try again later.")
    _hits[k] = recent + [now]


def build_router(llm: LLMAdapter) -> APIRouter:
    router = APIRouter(prefix="/support", tags=["support"])

    @router.post("/contact")
    def contact(body: ContactIn, request: Request, s: Session = Depends(get_session)):
        _limit(request, "contact", 5, 3600)
        if body.website:
            return {"ok": True}
        s.add(ContactMessage(**body.model_dump(exclude={"website"})))
        s.commit()
        if CONTACT_TO:
            text = f"From: {body.name} <{body.email}>\n\n{body.message}"
            try:
                send_email(CONTACT_TO, "Qweillo contact: " + " ".join(body.subject.split()),
                           f"<pre>{html.escape(text)}</pre>", text)
            except Exception as e:  # the message is already saved
                print(f"[support] contact email failed: {e}")
        return {"ok": True}

    @router.post("/chat")
    async def chat(body: ChatIn, request: Request):
        _limit(request, "chat", 20, 600)
        talk = "\n".join(f"{t.role}: {t.text}" for t in body.messages[-6:])
        try:
            res = await llm.complete(HELP, talk + "\nassistant:")
        except (httpx.HTTPError, KeyError):
            raise HTTPException(502, "Chat is unavailable right now. Please use the Contact page.")
        return {"reply": res["text"].strip()}

    return router
