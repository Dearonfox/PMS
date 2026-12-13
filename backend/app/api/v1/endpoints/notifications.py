from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db import get_db
from app.models.user import User
from app.repositories import notifications
from app.schemas.notification import NotificationPage, NotificationRead

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=NotificationPage)
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationPage:
    items, unread_count = notifications.list_for_user(db, current_user.id, limit)
    return NotificationPage(items=items, unread_count=unread_count)


@router.patch("/{notification_id}/read", response_model=NotificationRead)
def read_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationRead:
    item = notifications.mark_read(db, notification_id, current_user.id)
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    return item


@router.post("/read-all")
def read_all_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    notifications.mark_all_read(db, current_user.id)
    return {"updated": True}
