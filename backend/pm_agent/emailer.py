import asyncio
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, parseaddr

from . import config  # importing config also loads the .env file

log = logging.getLogger("emailer")

DEFAULT_FROM_ADDR = "no-reply@qweillo.local"


def _cfg(*names: str, default: str = "") -> str:
    """Read a setting from config.py, falling back to the environment.
    Accepts several spellings (e.g. SMTP_PASSWORD or SMTP_PASS)."""
    for n in names:
        v = getattr(config, n, None)
        if v not in (None, ""):
            return str(v).strip()
    for n in names:
        v = os.getenv(n)
        if v not in (None, ""):
            return v.strip()
    return default


def _truthy(v: str) -> bool:
    return str(v).strip().lower() in ("1", "true", "yes", "on")


def _sender() -> str:
    user = _cfg("SMTP_USER")
    from_addr = _cfg("SMTP_FROM") or user
    # Gmail/Outlook reject or rewrite a From address they don't own,
    # so fall back to the login address when SMTP_FROM isn't a real mailbox.
    if user and (not from_addr or from_addr.lower().endswith(".local")):
        from_addr = user
    if not from_addr or not parseaddr(from_addr)[1]:
        from_addr = DEFAULT_FROM_ADDR
    return formataddr(("Qweillo PM Agent", parseaddr(from_addr)[1]))


def send_email(to: str, subject: str, html: str, text: str = "") -> None:
    host = _cfg("SMTP_HOST")
    if not host:
        log.warning("SMTP not configured. Email to %s:\nSUBJECT: %s\n%s",
                    to, subject, text or html)
        print(f"\n=== [DEV EMAIL] to={to} subject={subject} ===\n{text or html}\n")
        return

    port = int(_cfg("SMTP_PORT", default="587"))
    user = _cfg("SMTP_USER")
    # Gmail app passwords are shown with spaces; they must be removed
    password = _cfg("SMTP_PASSWORD", "SMTP_PASS").replace(" ", "")
    use_tls = _truthy(_cfg("SMTP_TLS", default="true"))

    if port == 587 and not use_tls:
        log.warning("SMTP port 587 without TLS usually fails authentication. "
                    "Set SMTP_TLS=true (default) unless your relay requires plaintext.")
    if port == 465 and not use_tls:
        log.info("SMTP port 465 uses implicit TLS; SMTP_TLS setting is ignored.")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = _sender()
    msg["To"] = to
    msg.set_content(text or "Please view this email in an HTML-capable client.")
    msg.add_alternative(html, subtype="html")

    ctx = ssl.create_default_context()
    try:
        if port == 465:  # implicit TLS
            with smtplib.SMTP_SSL(host, port, timeout=15, context=ctx) as s:
                if user:
                    s.login(user, password)
                s.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as s:
                s.ehlo()
                if use_tls:
                    s.starttls(context=ctx)
                    s.ehlo()
                if user:
                    s.login(user, password)
                s.send_message(msg)
    except smtplib.SMTPAuthenticationError:
        log.error("SMTP login rejected for %s. For Gmail, use a 16-character "
                  "App Password (needs 2-Step Verification), not your normal password.",
                  user)
        raise
    except Exception:
        log.exception("Failed to send email to %s via %s:%s", to, host, port)
        raise
    log.info("Email sent to %s (%s)", to, subject)


async def send_email_async(to: str, subject: str, html: str, text: str = "") -> None:
    """Non-blocking wrapper: run the blocking SMTP call in a worker thread."""
    await asyncio.to_thread(send_email, to, subject, html, text)


def send_reset_email(to: str, reset_link: str) -> None:
    html = f"""
    <p>You requested a password reset.</p>
    <p><a href="{reset_link}">Reset your password</a></p>
    <p>This link expires in 30 minutes. If you didn't request this, ignore this email.</p>
    """
    text = f"Reset your password: {reset_link}\nExpires in 30 minutes."
    send_email(to, "Reset your PM Agent password", html, text)


def try_send_reset_email(to: str, reset_link: str) -> bool:
    """Best-effort send for the forgot-password flow.

    Never raises: logs failures so the endpoint can always return the same
    generic response and avoid leaking whether an account exists.
    Returns True if the email was handed to SMTP (or logged in dev mode).
    """
    try:
        send_reset_email(to, reset_link)
        return True
    except Exception:
        log.exception("Password reset email to %s could not be sent", to)
        return False