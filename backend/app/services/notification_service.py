
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.notification import Notification, UserNotification
from app.models.enums import NotificationType


def create_notification(
    db: Session,
    title: str,
    message: str,
    notification_type: NotificationType,
    employee_ids: list[UUID],
):
    employee_ids = list(set(employee_ids))

    if not employee_ids:
        raise ValueError("At least one recipient is required.")

    notification = Notification(
        title=title,
        message=message,
        notification_type=notification_type,
    )

    db.add(notification)
    db.flush()

    deliveries = [
        UserNotification(
            notification_id=notification.notification_id,
            employee_id=employee_id,
        )
        for employee_id in employee_ids
    ]

    db.add_all(deliveries)
    db.commit()
    db.refresh(notification)

    return notification


def get_employee_notifications(
    db: Session,
    employee_id: UUID,
    skip: int = 0,
    limit: int = 50,
):
    return (
        db.query(UserNotification, Notification)
        .join(
            Notification,
            UserNotification.notification_id == Notification.notification_id,
        )
        .filter(UserNotification.employee_id == employee_id)
        .order_by(UserNotification.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


def get_unread_count(db: Session, employee_id: UUID) -> int:
    return (
        db.query(UserNotification)
        .filter(
            UserNotification.employee_id == employee_id,
            UserNotification.is_read.is_(False),
        )
        .count()
    )


def mark_notification_read(
    db: Session,
    employee_id: UUID,
    user_notification_id: UUID,
):
    from datetime import datetime, timezone

    item = (
        db.query(UserNotification)
        .filter(
            UserNotification.user_notification_id == user_notification_id,
            UserNotification.employee_id == employee_id,
        )
        .first()
    )

    if item is None:
        return None

    if not item.is_read:
        item.is_read = True
        item.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(item)

    return item


def mark_all_notifications_read(db: Session, employee_id: UUID) -> int:
    from datetime import datetime, timezone

    items = (
        db.query(UserNotification)
        .filter(
            UserNotification.employee_id == employee_id,
            UserNotification.is_read.is_(False),
        )
        .all()
    )

    now = datetime.now(timezone.utc)

    for item in items:
        item.is_read = True
        item.read_at = now

    db.commit()
    return len(items)


def delete_employee_notification(
    db: Session,
    employee_id: UUID,
    user_notification_id: UUID,
) -> bool:
    item = (
        db.query(UserNotification)
        .filter(
            UserNotification.user_notification_id == user_notification_id,
            UserNotification.employee_id == employee_id,
        )
        .first()
    )

    if item is None:
        return False

    db.delete(item)
    db.commit()
    return True
