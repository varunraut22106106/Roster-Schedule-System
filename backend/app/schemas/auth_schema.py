
from uuid import UUID
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, EmailStr

from app.models.enums import UserRole


# ---------------- ACCOUNT CREATION ----------------

class UserAccountCreate(BaseModel):
    employee_id: UUID
    password_hash: str = Field(min_length=8)
    role: UserRole
    password_change: bool


# ---------------- LOGIN ----------------

class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ---------------- TOKEN RESPONSE ----------------

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    must_change_password: bool = False

# ---------------- USER ACCOUNT RESPONSE ----------------

class UserAccountResponse(BaseModel):
    user_id: UUID
    employee_id: UUID
    role: UserRole
    is_active: bool
    last_login: datetime | None
    created_at: datetime
    password_change: bool

    model_config = ConfigDict(from_attributes=True)



class ChangePasswordRequest(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)
    current_password: str | None = None  # optional if your temp-password flow needs re-check

class ChangePasswordResponse(BaseModel):
    message: str
    access_token: str
    token_type: str = "bearer"
    password_change: bool = True