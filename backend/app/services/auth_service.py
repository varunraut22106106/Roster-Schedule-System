import uuid
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.jwt import decode_access_token
from app.core.security import hash_password, verify_password
from app.database.session import get_db
from app.models.auth import UserAccount

bearer_scheme = HTTPBearer()


def get_password_change_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> UserAccount:
    payload = decode_access_token(credentials.credentials)

    if payload.get("scope") != "password_change":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token is not valid for password change",
        )

    raw_user_id = payload.get("sub")
    try:
        user_id = uuid.UUID(str(raw_user_id))
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject",
        )

    user = db.query(UserAccount).filter(UserAccount.user_id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or inactive user",
        )

    return user


def change_user_password(
    db: Session,
    user_id: uuid.UUID,
    new_password: str,
    current_password: str | None = None,
) -> UserAccount:
    user = db.query(UserAccount).filter(UserAccount.user_id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    if current_password is not None and not verify_password(
        current_password, user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    if verify_password(new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password",
        )

    user.password_hash = hash_password(new_password)
    user.password_change = True
    user.last_login = datetime.now(timezone.utc)

    db.commit()
    db.refresh(user)
    return user