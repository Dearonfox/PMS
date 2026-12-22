from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

CommentContent = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class TaskCommentInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: CommentContent


class CollaborationUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    display_name: str


class TaskCommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    task_id: int
    content: str
    author: CollaborationUser
    created_at: datetime
    updated_at: datetime


class TaskActivityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    task_id: int
    actor: CollaborationUser
    action: Literal["created", "updated"]
    field: str | None
    old_value: str | None
    new_value: str | None
    created_at: datetime


class TaskTimeline(BaseModel):
    comments: list[TaskCommentRead]
    activities: list[TaskActivityRead]
    comment_next_cursor: int | None = None


class TaskCommentPage(BaseModel):
    items: list[TaskCommentRead]
    next_cursor: int | None
