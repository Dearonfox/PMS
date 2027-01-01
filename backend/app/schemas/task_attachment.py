from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.task_collaboration import CollaborationUser


class TaskAttachmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    original_name: str
    content_type: str
    size: int
    uploader: CollaborationUser
    created_at: datetime
