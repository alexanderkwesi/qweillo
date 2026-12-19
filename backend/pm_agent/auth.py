import logging
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import func
from sqlmodel import Session, select

from .db import get_session

try:
    from .config import APP_BASE_URL, OLLAMA_BASE_URL, OLLAMA_MODEL
except ImportError:
    from pm_agent.config import APP_BASE_URL, OLLAMA_BASE_URL, OLLAMA_MODEL

from .security import (
    hash_password, verify_password, make_token, decode_token, random_token,
)
from .emailer import send_reset_email
from .schemas import (
    User, Billing, PasswordResetToken,
    SignupIn, LoginIn, ForgotIn, ResetIn, TokenOut, UserOut, BillingOut,
)

bearer = HTTPBearer(auto_error=False)


def current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    session: Session = Depends(get_session),
) -> User:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")
    uid = decode_token(creds.credentials)
    if not uid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid token")
    user = session.get(User, uid)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user not found")
    return user


def _user_dict(u: User) -> dict:
    return {"id": u.id, "email": u.email, "name": u.name,
            "created_at": u.created_at.isoformat()}


router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("auth")


def _find_user(session: Session, email: str) -> Optional[User]:
    """Case-insensitive, whitespace-tolerant lookup (Bob@x.com == bob@x.com)."""
    e = (email or "").strip().lower()
    return session.exec(select(User).where(func.lower(User.email) == e)).first()


def _send_reset_safely(to: str, link: str) -> None:
    try:
        send_reset_email(to, link)
    except Exception:
        # never surface to the caller (would reveal the account exists);
        # the details are already logged by emailer
        log.exception("reset email to %s failed", to)


@router.post("/signup", response_model=TokenOut)
def signup(payload: SignupIn, session: Session = Depends(get_session)):
    existing = _find_user(session, payload.email)
    if existing:
        raise HTTPException(400, "email already registered")
    if len(payload.password) < 8:
        raise HTTPException(400, "password must be at least 8 characters")

    user = User(
        email=payload.email.strip().lower(),
        name=payload.name,
        password_hash=hash_password(payload.password),
    )
    session.add(user); session.commit(); session.refresh(user)

    session.add(Billing(user_id=user.id))
    session.commit()

    return TokenOut(access_token=make_token(user.id), user=_user_dict(user))


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, session: Session = Depends(get_session)):
    user = _find_user(session, payload.email)
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "invalid email or password")
    if not user.is_active:
        raise HTTPException(403, "account disabled")
    return TokenOut(access_token=make_token(user.id), user=_user_dict(user))


@router.post("/forgot")
def forgot(payload: ForgotIn, background: BackgroundTasks,
           session: Session = Depends(get_session)):
    # Always return 200 to avoid account enumeration
    user = _find_user(session, payload.email)
    if not user:
        log.info("password reset requested for unknown email %r", payload.email)
        return {"ok": True}
    if not user.is_active:
        log.info("password reset requested for disabled account %s", user.id)
        return {"ok": True}

    # invalidate older unused links so only the newest works
    for old in session.exec(select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used == False)).all():  # noqa: E712
        old.used = True
        session.add(old)

    token = random_token()
    session.add(PasswordResetToken(
        user_id=user.id, token=token,
        expires_at=datetime.utcnow() + timedelta(minutes=30),
    ))
    session.commit()
    link = f"{APP_BASE_URL.rstrip('/')}/reset?token={token}"
    background.add_task(_send_reset_safely, user.email, link)
    return {"ok": True}


@router.post("/reset")
def reset(payload: ResetIn, session: Session = Depends(get_session)):
    row = session.exec(
        select(PasswordResetToken).where(PasswordResetToken.token == payload.token)
    ).first()
    if not row or row.used or row.expires_at < datetime.utcnow():
        raise HTTPException(400, "invalid or expired token")
    if len(payload.new_password) < 8:
        raise HTTPException(400, "password must be at least 8 characters")

    user = session.get(User, row.user_id)
    if not user:
        raise HTTPException(400, "invalid token")

    user.password_hash = hash_password(payload.new_password)
    row.used = True
    session.add(user); session.add(row); session.commit()
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return UserOut(id=user.id, email=user.email, name=user.name,
                   created_at=user.created_at)


@router.get("/me/billing", response_model=BillingOut)
def my_billing(user: User = Depends(current_user),
               session: Session = Depends(get_session)):
    b = session.exec(select(Billing).where(Billing.user_id == user.id)).first()
    if not b:
        b = Billing(user_id=user.id)
        session.add(b); session.commit(); session.refresh(b)
    from .paypal import refresh  # imported here: paypal imports this module
    refresh(session, b)
    return BillingOut(plan=b.plan, status=b.status,
                      monthly_token_quota=b.monthly_token_quota,
                      monthly_token_used=b.monthly_token_used,
                      current_period_end=b.current_period_end)


@router.patch("/me")
def update_me(payload: dict, user: User = Depends(current_user),
              session: Session = Depends(get_session)):
    if "name" in payload and payload["name"] is not None:
        user.name = payload["name"]
    session.add(user); session.commit()
    return {"ok": True}


@router.post("/me/password")
def change_password(payload: dict, user: User = Depends(current_user),
                    session: Session = Depends(get_session)):
    cur = payload.get("current_password", "")
    new = payload.get("new_password", "")
    if not verify_password(cur, user.password_hash):
        raise HTTPException(400, "current password incorrect")
    if len(new) < 8:
        raise HTTPException(400, "new password must be at least 8 characters")
    user.password_hash = hash_password(new)
    session.add(user); session.commit()
    return {"ok": True}