import os
from pathlib import Path
from typing import Iterator

from dotenv import load_dotenv

# ---- .env loading (explicit path, cwd-independent) ----
PROJECT_ROOT = Path(__file__).resolve().parents[2]   # backend/pm_agent/db.py -> project root
ENV_FILE = PROJECT_ROOT / "backend" / ".env"          # real secrets live here

print(f"[db] .env path = {ENV_FILE}, exists={ENV_FILE.exists()}")
load_dotenv(ENV_FILE, override=True)

# ---- SQLAlchemy / SQLModel ----
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel, Session as SQLModelSession

# ---- URL resolution ----
DB_URL = os.getenv("DATABASE_URL")
if DB_URL and DB_URL.startswith("postgres://"):
    DB_URL = DB_URL.replace("postgres://", "postgresql://", 1)

print(f"[db] database configured: {bool(DB_URL)}")

if not DB_URL:
    raise RuntimeError(
        f"DATABASE_URL is not set. Add it to {ENV_FILE} "
        f"(see {PROJECT_ROOT / 'backend' / '.env.example'} for the template)."
    )

engine = create_engine(DB_URL, echo=False, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, class_=SQLModelSession, autoflush=False,
                            autocommit=False, expire_on_commit=False)


# ---- Public API ----

def init_db() -> None:
    """Create tables if they don't exist. Imports schema so SQLModel.metadata is populated."""
    from . import schemas  # noqa: F401
    SQLModel.metadata.create_all(engine)


def get_session() -> Iterator[SQLModelSession]:
    """FastAPI dependency AND plain generator.

    - As `Depends(get_session)`: FastAPI consumes the generator and runs `finally`.
    - As manual use: `gen = get_session(); s = next(gen); ...; gen.close()`
      (used by the WebSocket handler in api.py).
    """
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
