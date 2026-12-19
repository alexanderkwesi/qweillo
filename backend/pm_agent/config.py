import os
import yaml
from pathlib import Path
from dotenv import load_dotenv
load_dotenv()

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434/v1")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.1:8b")
DB_URL = os.getenv("DATABASE_URL", "")
MAX_MILESTONE_ITERATIONS = int(os.getenv("MAX_MILESTONE_ITERATIONS", "3"))
TOKEN_BUDGET_PER_MILESTONE = int(os.getenv("TOKEN_BUDGET_PER_MILESTONE", "60000"))



JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-change-me")
JWT_ALG = os.getenv("JWT_ALG", "HS256")
JWT_EXPIRES_MIN = int(os.getenv("JWT_EXPIRES_MIN", "1440"))
APP_BASE_URL = os.getenv("APP_BASE_URL", "http://localhost:5179")

SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASS = os.getenv("SMTP_PASSWORD") or os.getenv("SMTP_PASS", "")
SMTP_PASSWORD = SMTP_PASS
SMTP_FROM = os.getenv("SMTP_FROM", "noreply@pm-agent.local")
SMTP_TLS = os.getenv("SMTP_TLS", "true").strip().lower() in ("1", "true", "yes", "on")


PRICING_PATH = Path(__file__).parent.parent / "models_pricing.yaml"


def load_pricing():
    with open(PRICING_PATH) as f:
        return yaml.safe_load(f)["models"]


PRICING = load_pricing()


def price_for(model: str):
    return PRICING.get(model, {"input": 0.0, "output": 0.0,
                               "cloud_equiv_input": 0.0, "cloud_equiv_output": 0.0})