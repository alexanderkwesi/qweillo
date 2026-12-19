from datetime import datetime
from typing import Optional, List
from sqlmodel import SQLModel, Field, Relationship
from pydantic import BaseModel


class Project(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    name: str
    brief: str
    status: str = "draft"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    milestones: List["Milestone"] = Relationship(back_populates="project")


class Milestone(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    project_id: int = Field(foreign_key="project.id")
    order: int
    title: str
    acceptance_criteria: str = ""
    status: str = "planned"  # planned|running|checking|approved|done|failed|blocked
    iterations: int = 0
    forecast_cost: float = 0.0
    actual_cost: float = 0.0
    project: Optional[Project] = Relationship(back_populates="milestones")
    tasks: List["Task"] = Relationship(back_populates="milestone")


class Task(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    milestone_id: int = Field(foreign_key="milestone.id")
    title: str
    spec: str = ""
    status: str = "pending"  # pending|running|done|failed
    artifact_ref: Optional[str] = None
    milestone: Optional[Milestone] = Relationship(back_populates="tasks")


class Artifact(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    task_id: int = Field(foreign_key="task.id")
    content: str
    tokens: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)


class LLMCall(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    project_id: Optional[int] = None
    purpose: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cost: float = 0.0
    latency_ms: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)


# ---- API payloads ----

class ProjectCreate(BaseModel):
    name: str
    brief: str


class PlanResult(BaseModel):
    milestones: List[dict]


class CheckerResult(BaseModel):
    passed: bool
    score: float
    gaps: List[str] = []
    remediation: List[str] = []


class ForecastLine(BaseModel):
    milestone_id: int
    title: str
    forecast_cost: float
    actual_cost: float
    variance: float
    status: str


class ForecastReport(BaseModel):
    project_id: int
    total_forecast: float
    total_actual: float
    total_variance: float
    cloud_equiv_forecast: float
    lines: List[ForecastLine]
    
    
    
from pydantic import EmailStr

class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True)
    name: str = ""
    password_hash: str
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)


class PasswordResetToken(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    token: str = Field(index=True, unique=True)
    expires_at: datetime
    used: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)


class Billing(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", unique=True)
    plan: str = "free"           # free | pro | enterprise
    status: str = "active"       # active | past_due | canceled
    monthly_token_quota: int = 100_000
    monthly_token_used: int = 0
    stripe_customer_id: Optional[str] = None
    stripe_subscription_id: Optional[str] = None
    current_period_end: Optional[datetime] = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)


# ---- Auth payloads ----
class SignupIn(BaseModel):
    email: EmailStr
    name: str = ""
    password: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ForgotIn(BaseModel):
    email: EmailStr

class ResetIn(BaseModel):
    token: str
    new_password: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict

class UserOut(BaseModel):
    id: int
    email: str
    name: str
    created_at: datetime

class BillingOut(BaseModel):
    plan: str
    status: str
    monthly_token_quota: int
    monthly_token_used: int
    current_period_end: Optional[datetime]

class SettingsIn(BaseModel):
    name: Optional[str] = None
    new_password: Optional[str] = None
    current_password: Optional[str] = None