import os
from sqlmodel import create_engine

# Environment variable wins; then .env; then a safe SQLite default
DB_URL = os.getenv("DB_URL")
if not DB_URL:
    # load from .env if present (python-dotenv already in requirements)
    from dotenv import load_dotenv
    load_dotenv()
    DB_URL = os.getenv("DB_URL", "sqlite:///./pm.db")

engine = create_engine(DB_URL, echo=False, pool_pre_ping=True)
