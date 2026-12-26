import os
from dotenv import load_dotenv
from sqlmodel import SQLModel, Session, create_engine

load_dotenv()

DB_URL = os.getenv("DB_URL", "sqlite:///./pm.db")
# If you want Postgres support too, psycopg2-binary is already installed,
# so postgresql:// URLs will work as well.

engine = create_engine(DB_URL, echo=False, pool_pre_ping=True)


def init_db() -> None:
    """Create all tables. Call this on app startup."""
    SQLModel.metadata.create_all(engine)


def get_session():
    """Yield a DB session for FastAPI dependency injection."""
    with Session(engine) as session:
        yield session
