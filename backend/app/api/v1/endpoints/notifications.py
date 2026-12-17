import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user, get_token_user_id
from app.db import SessionLocal, get_db
from app.models.user import User
from app.repositories import notifications
from app.schemas.notification import NotificationPage, NotificationRead

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/stream")
async def stream_notifications(
    request: Request,
    user_id: int = Depends(get_token_user_id),
) -> StreamingResponse:
    async def events():
        previous_signature: tuple[int, int] | None = None
        heartbeat_ticks = 0
        while not await request.is_disconnected():
            with SessionLocal() as db:
                user = db.get(User, user_id)
                if user is None or not user.is_active:
                    return
                items, unread_count = notifications.list_for_user(db, user_id)
                latest_id = items[0].id if items else 0
                signature = (latest_id, unread_count)
                if signature != previous_signature:
                    payload = NotificationPage(items=items, unread_count=unread_count).model_dump_json()
                    yield f"event: notifications\ndata: {payload}\n\n"
                    previous_signature = signature
                    heartbeat_ticks = 0
                elif heartbeat_ticks >= 7:
                    yield ": keep-alive\n\n"
                    heartbeat_ticks = 0
                else:
                    heartbeat_ticks += 1
            await asyncio.sleep(2)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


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
