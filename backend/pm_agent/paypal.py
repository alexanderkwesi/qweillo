"""PayPal subscriptions. State is always read back from PayPal, never trusted from the client."""
import json
import os
from datetime import datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlmodel import Session, select

from .config import APP_BASE_URL
from .auth import current_user
from .db import get_session
from .schemas import User, Billing

LIVE = os.getenv("PAYPAL_MODE", "sandbox").lower() == "live"
BASE = "https://api-m.paypal.com" if LIVE else "https://api-m.sandbox.paypal.com"
CLIENT_ID = os.getenv("PAYPAL_CLIENT_ID", "")
SECRET = os.getenv("PAYPAL_SECRET", "")
WEBHOOK_ID = os.getenv("PAYPAL_WEBHOOK_ID", "")
FREE_TOKENS = 100_000
TIERS = {tier: {"plan_id": os.getenv(f"PAYPAL_PLAN_{tier.upper()}", ""),
                "tokens": int(os.getenv(f"{tier.upper()}_TOKENS", default))}
         for tier, default in [("pro", "1000000"), ("enterprise", "5000000")]}

router = APIRouter(prefix="/billing", tags=["billing"])


def _valid_plan(plan_id: str) -> bool:
    return plan_id.startswith("P-") and len(plan_id) > 10


for _tier, _v in TIERS.items():
    if not _v["plan_id"]:
        print(f"[paypal] PAYPAL_PLAN_{_tier.upper()} is empty - run paypal_setup.py to create the plans")
    elif not _valid_plan(_v["plan_id"]):
        print(f"[paypal] PAYPAL_PLAN_{_tier.upper()} is not a PayPal plan id (expected P-...) - ignoring it")


def call(method: str, path: str, body: dict | None = None) -> dict:
    if not CLIENT_ID or not SECRET:
        raise HTTPException(503, "Payments are not set up yet.")
    try:
        with httpx.Client(base_url=BASE, timeout=30) as c:
            auth = c.post("/v1/oauth2/token", auth=(CLIENT_ID, SECRET),
                          data={"grant_type": "client_credentials"})
            auth.raise_for_status()
            r = c.request(method, path, json=body, headers={
                "Authorization": f"Bearer {auth.json()['access_token']}"})
            r.raise_for_status()
            return r.json() if r.content else {}
    except httpx.HTTPError as e:
        print(f"[paypal] {method} {path} failed: {getattr(e, 'response', None) and e.response.text}")
        raise HTTPException(502, "PayPal could not complete the request. Try again.")


def _record(s: Session, user_id: int) -> Billing:
    b = s.exec(select(Billing).where(Billing.user_id == user_id)).first()
    if not b:
        b = Billing(user_id=user_id)
        s.add(b); s.commit(); s.refresh(b)
    return b


def _to_free(b: Billing, status: str = "active"):
    b.plan, b.status, b.monthly_token_quota = "free", status, FREE_TOKENS
    b.current_period_end = None


def apply(s: Session, b: Billing, sub: dict):
    # the columns are named for Stripe in the existing table; they hold PayPal ids
    state, sid = sub.get("status"), sub.get("id")
    tier = next((t for t, v in TIERS.items() if v["plan_id"] == sub.get("plan_id")), None)
    due = sub.get("billing_info", {}).get("next_billing_time")
    due = datetime.strptime(due, "%Y-%m-%dT%H:%M:%SZ") if due else None
    if state == "ACTIVE" and tier:
        renewed = due and (not b.current_period_end or due > b.current_period_end)
        if renewed or b.plan != tier:
            b.monthly_token_used = 0
        b.plan, b.status, b.stripe_subscription_id = tier, "active", sid
        b.monthly_token_quota = TIERS[tier]["tokens"]
        b.current_period_end = due or b.current_period_end
    elif sid != b.stripe_subscription_id:
        return  # an event for an older subscription
    elif state == "CANCELLED":
        b.status = "canceled"  # keeps access until the paid period ends
        if not b.current_period_end:
            _to_free(b)
    elif state == "SUSPENDED":
        _to_free(b, "past_due")
    elif state == "EXPIRED":
        _to_free(b)
    b.updated_at = datetime.utcnow()
    s.add(b); s.commit()


def refresh(s: Session, b: Billing):
    """Monthly reset for free accounts, lapse handling, and catch-up if a webhook was missed."""
    now = datetime.utcnow()
    if b.plan == "free" and (b.updated_at.year, b.updated_at.month) < (now.year, now.month):
        b.monthly_token_used, b.updated_at = 0, now
        s.add(b); s.commit()
    elif b.current_period_end and b.current_period_end < now:
        if b.status == "canceled":
            _to_free(b)
            s.add(b); s.commit()
        elif b.stripe_subscription_id:
            try:
                apply(s, b, call("GET", f"/v1/billing/subscriptions/{b.stripe_subscription_id}"))
            except HTTPException:
                pass  # PayPal unreachable: try again on the next request


PAYWALL_MSG = "Subscribe to a plan to use Qweillo."


def has_access(s: Session, b: Billing) -> bool:
    """True only while a paid plan is active, or cancelled but still inside the paid period."""
    refresh(s, b)
    if b.plan not in TIERS:
        return False
    if b.status == "active":
        return True
    return (b.status == "canceled" and b.current_period_end is not None
            and b.current_period_end > datetime.utcnow())


def paid_user(user: User = Depends(current_user),
              s: Session = Depends(get_session)) -> User:
    """Use in place of current_user on every route that needs a paid plan."""
    if not has_access(s, _record(s, user.id)):
        raise HTTPException(402, PAYWALL_MSG)
    return user


@router.get("/access")
def access(user: User = Depends(current_user), s: Session = Depends(get_session)):
    b = _record(s, user.id)
    return {"paid": has_access(s, b), "plan": b.plan, "status": b.status,
            "until": b.current_period_end}


@router.get("/plans")
def plans(user: User = Depends(current_user), s: Session = Depends(get_session)):
    b = _record(s, user.id)
    refresh(s, b)
    out = []
    if CLIENT_ID and SECRET:
        for tier, v in TIERS.items():
            if _valid_plan(v["plan_id"]):
                try:
                    info = call("GET", f"/v1/billing/plans/{v['plan_id']}")
                except HTTPException:
                    continue  # one bad plan id should not hide the others
                price = info["billing_cycles"][-1]["pricing_scheme"]["fixed_price"]
                out.append({"tier": tier, "tokens": v["tokens"],
                            "price": f"{price['currency_code']} {price['value']}"})
    return {"plans": out, "current": b.plan, "status": b.status,
            "until": b.current_period_end, "sandbox": not LIVE}


class SubscribeIn(BaseModel):
    tier: str


@router.post("/subscribe")
def subscribe(body: SubscribeIn, user: User = Depends(current_user),
              s: Session = Depends(get_session)):
    plan_id = TIERS.get(body.tier, {}).get("plan_id")
    if not plan_id:
        raise HTTPException(400, "That plan is not available.")
    b = _record(s, user.id)
    if b.plan != "free" and b.status == "active":
        raise HTTPException(409, "Cancel your current subscription before choosing another.")
    sub = call("POST", "/v1/billing/subscriptions", {
        "plan_id": plan_id, "custom_id": str(user.id),
        "application_context": {
            "brand_name": "Qweillo", "user_action": "SUBSCRIBE_NOW",
            "shipping_preference": "NO_SHIPPING",
            "return_url": f"{APP_BASE_URL}/billing?paypal=success",
            "cancel_url": f"{APP_BASE_URL}/billing"}})
    return {"url": next(l["href"] for l in sub["links"] if l["rel"] == "approve")}


class ConfirmIn(BaseModel):
    subscription_id: str


@router.post("/confirm")
def confirm(body: ConfirmIn, user: User = Depends(current_user),
            s: Session = Depends(get_session)):
    if not body.subscription_id.replace("-", "").isalnum():
        raise HTTPException(400, "Invalid subscription.")
    sub = call("GET", f"/v1/billing/subscriptions/{body.subscription_id}")
    if sub.get("custom_id") != str(user.id):
        raise HTTPException(403, "This subscription belongs to another account.")
    apply(s, _record(s, user.id), sub)
    return {"status": sub.get("status")}


@router.post("/cancel")
def cancel(user: User = Depends(current_user), s: Session = Depends(get_session)):
    b = _record(s, user.id)
    if not b.stripe_subscription_id or b.status != "active":
        raise HTTPException(400, "There is no active subscription.")
    path = f"/v1/billing/subscriptions/{b.stripe_subscription_id}"
    sub = call("GET", path)
    apply(s, b, sub)  # record the paid-through date first
    call("POST", path + "/cancel", {"reason": "Cancelled by customer"})
    apply(s, b, {**sub, "status": "CANCELLED"})
    return {"ok": True}


@router.post("/webhook")
async def webhook(request: Request, s: Session = Depends(get_session)):
    try:
        event = json.loads(await request.body())
    except ValueError:
        raise HTTPException(400, "bad payload")
    h = request.headers
    check = call("POST", "/v1/notifications/verify-webhook-signature", {
        "webhook_id": WEBHOOK_ID, "webhook_event": event,
        **{k: h.get("paypal-" + k.replace("_", "-"), "") for k in
           ["auth_algo", "cert_url", "transmission_id", "transmission_sig", "transmission_time"]}})
    if check.get("verification_status") != "SUCCESS":
        raise HTTPException(400, "signature check failed")
    res, kind = event.get("resource", {}), event.get("event_type", "")
    sid = (res.get("id") if kind.startswith("BILLING.SUBSCRIPTION.")
           else res.get("billing_agreement_id"))
    if sid:
        sub = call("GET", f"/v1/billing/subscriptions/{sid}")
        uid = sub.get("custom_id", "")
        if uid.isdigit() and s.get(User, int(uid)):
            apply(s, _record(s, int(uid)), sub)
    return {"ok": True}