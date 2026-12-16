from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.schemas.task_collaboration import CollaborationUser


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    project_id: int
    space_id: int
    kind: Literal["assigned", "commented", "mentioned"]
    message: str
    actor: CollaborationUser
    read_at: datetime | None
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationRead]
    unread_count: int
