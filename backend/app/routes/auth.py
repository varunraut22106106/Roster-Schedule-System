from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.jwt import create_access_token
from app.core.permissions import (
    require_employee,
    require_operations_manager,
    require_pod_lead,
)
from app.core.security import verify_password
from app.database.session import get_db
from app.models.auth import UserAccount
from app.models.employee import Employee
from app.schemas.auth_schema import (
    ChangePasswordRequest,
    ChangePasswordResponse,
    LoginRequest,
    TokenResponse,
)
from app.services.auth_service import (
    change_user_password,
    get_password_change_user,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(
    credentials: LoginRequest,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(
        Employee.email == credentials.email
    ).first()
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    user = db.query(UserAccount).filter(
        UserAccount.employee_id == employee.employee_id
    ).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    if not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    requires_password_change = (not user.password_change) or (user.last_login is None)

    if requires_password_change:
        restricted_token = create_access_token(
            data={
                "sub": str(user.user_id),
                "role": user.role.value,
                "scope": "password_change",
            },
            expires_delta=timedelta(minutes=15),
        )
        return TokenResponse(
            access_token=restricted_token,
            token_type="bearer",
            must_change_password=True,
        )

    user.last_login = datetime.now(timezone.utc)
    db.commit()

    access_token = create_access_token(
        data={
            "sub": str(user.user_id),
            "role": user.role.value,
            "scope": "api:access",
        }
    )

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        must_change_password=False,
    )


@router.get("/me")
def get_me(current_user=Depends(get_current_user)):
    return {
        "user_id": str(current_user.user_id),
        "employee_id": str(current_user.employee_id),
        "role": current_user.role.value,
        "is_active": current_user.is_active,
    }


@router.get("/test-manager")
def test_manager(current_user=Depends(require_operations_manager)):
    return {"message": "Operations Manager access granted"}


@router.get("/test-pod-lead")
def test_pod_lead(current_user=Depends(require_pod_lead)):
    return {"message": "Pod Lead access granted"}


@router.get("/test-employee")
def test_employee(current_user=Depends(require_employee)):
    return {"message": "Employee access granted"}


@router.post("/change-password", response_model=ChangePasswordResponse)
def change_password(
    body: ChangePasswordRequest,
    user: UserAccount = Depends(get_password_change_user),
    db: Session = Depends(get_db),
):
    updated_user = change_user_password(
        db=db,
        user_id=user.user_id,
        new_password=body.new_password,
        current_password=body.current_password,
    )

    access_token = create_access_token(
        data={
            "sub": str(updated_user.user_id),
            "role": updated_user.role.value,
            "scope": "api:access",
        }
    )

    return ChangePasswordResponse(
        message="Password updated successfully",
        access_token=access_token,
        token_type="bearer",
        password_change=updated_user.password_change,
    )