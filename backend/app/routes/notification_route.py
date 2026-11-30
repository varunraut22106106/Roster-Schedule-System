
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.dependencies import get_current_user
from app.services import notification_service
from app.schemas.notification_schema import NotificationInboxResponse


router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"],
)


@router.get("/me", response_model=list[NotificationInboxResponse])
def get_my_notifications(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    rows = notification_service.get_employee_notifications(
        db=db,
        employee_id=current_user.employee_id,
        skip=skip,
        limit=limit,
    )

    return [
        {
            "user_notification_id": user_notification.user_notification_id,
            "notification_id": notification.notification_id,
            "employee_id": user_notification.employee_id,
            "title": notification.title,
            "message": notification.message,
            "notification_type": notification.notification_type,
            "is_read": user_notification.is_read,
            "read_at": user_notification.read_at,
            "created_at": user_notification.created_at,
        }
        for user_notification, notification in rows
    ]


@router.get("/unread-count")
def get_my_unread_count(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    count = notification_service.get_unread_count(
        db=db,
        employee_id=current_user.employee_id,
    )

    return {"unread_count": count}


@router.patch("/read-all")
def mark_all_as_read(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    updated_count = notification_service.mark_all_notifications_read(
        db=db,
        employee_id=current_user.employee_id,
    )

    return {
        "message": "Notifications marked as read.",
        "updated_count": updated_count,
    }


@router.patch("/{user_notification_id}/read")
def mark_as_read(
    user_notification_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    item = notification_service.mark_notification_read(
        db=db,
        employee_id=current_user.employee_id,
        user_notification_id=user_notification_id,
    )

    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )

    return {
        "message": "Notification marked as read.",
        "user_notification_id": item.user_notification_id,
        "is_read": item.is_read,
        "read_at": item.read_at,
    }


@router.delete("/{user_notification_id}")
def delete_my_notification(
    user_notification_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    deleted = notification_service.delete_employee_notification(
        db=db,
        employee_id=current_user.employee_id,
        user_notification_id=user_notification_id,
    )

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )

    return {"message": "Notification deleted successfully."}
