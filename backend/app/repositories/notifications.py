from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.models.notification import Notification


def create(
    db: Session,
    *,
    user_id: int,
    actor_id: int,
    task_id: int,
    project_id: int,
    space_id: int,
    kind: str,
    message: str,
) -> None:
    if user_id == actor_id:
        return
    db.add(Notification(
        user_id=user_id,
        actor_id=actor_id,
        task_id=task_id,
        project_id=project_id,
        space_id=space_id,
        kind=kind,
        message=message,
    ))


def list_for_user(db: Session, user_id: int, limit: int = 30) -> tuple[list[Notification], int]:
    items = list(db.scalars(
        select(Notification)
        .options(joinedload(Notification.actor))
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(limit)
    ).all())
    unread_count = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == user_id,
            Notification.read_at.is_(None),
        )
    ) or 0
    return items, unread_count


def mark_read(db: Session, notification_id: int, user_id: int) -> Notification | None:
    item = db.scalar(
        select(Notification)
        .options(joinedload(Notification.actor))
        .where(Notification.id == notification_id, Notification.user_id == user_id)
    )
    if item is None:
        return None
    if item.read_at is None:
        item.read_at = datetime.now()
        db.commit()
        db.refresh(item)
    return item


def mark_all_read(db: Session, user_id: int) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=datetime.now())
    )
    db.commit()
