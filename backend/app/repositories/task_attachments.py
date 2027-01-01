import os
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.task_attachment import TaskAttachment

MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
ALLOWED_EXTENSIONS = {
    ".jpg": {"image/jpeg"},
    ".jpeg": {"image/jpeg"},
    ".png": {"image/png"},
    ".gif": {"image/gif"},
    ".webp": {"image/webp"},
    ".pdf": {"application/pdf"},
    ".txt": {"text/plain"},
    ".docx": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
    ".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
}
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads")).resolve()


class AttachmentValidationError(Exception):
    pass


def list_for_task(db: Session, task_id: int) -> list[TaskAttachment]:
    return list(db.scalars(
        select(TaskAttachment)
        .options(joinedload(TaskAttachment.uploader))
        .where(TaskAttachment.task_id == task_id)
        .order_by(TaskAttachment.created_at.asc(), TaskAttachment.id.asc())
    ).all())


async def save(db: Session, task_id: int, uploader_id: int, upload: UploadFile) -> TaskAttachment:
    original_name = Path((upload.filename or "").replace("\\", "/")).name.strip()
    content_type = (upload.content_type or "application/octet-stream").lower()
    if not original_name or len(original_name) > 255:
        raise AttachmentValidationError("Invalid file name")
    suffix = Path(original_name).suffix.lower()
    if content_type not in ALLOWED_CONTENT_TYPES or content_type not in ALLOWED_EXTENSIONS.get(suffix, set()):
        raise AttachmentValidationError("Unsupported file type")

    stored_name = f"{uuid4().hex}{suffix}"
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    file_path = UPLOAD_DIR / stored_name
    size = 0
    try:
        with file_path.open("wb") as destination:
            while chunk := await upload.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ATTACHMENT_SIZE:
                    raise AttachmentValidationError("File is larger than 10 MB")
                destination.write(chunk)
        attachment = TaskAttachment(
            task_id=task_id,
            uploader_id=uploader_id,
            original_name=original_name,
            stored_name=stored_name,
            content_type=content_type,
            size=size,
        )
        db.add(attachment)
        db.commit()
        return db.scalar(
            select(TaskAttachment)
            .options(joinedload(TaskAttachment.uploader))
            .where(TaskAttachment.id == attachment.id)
        )
    except Exception:
        file_path.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()


def get(db: Session, attachment_id: int) -> TaskAttachment | None:
    return db.scalar(
        select(TaskAttachment)
        .options(joinedload(TaskAttachment.uploader))
        .where(TaskAttachment.id == attachment_id)
    )


def file_path(attachment: TaskAttachment) -> Path:
    return UPLOAD_DIR / attachment.stored_name


def delete(db: Session, attachment: TaskAttachment) -> None:
    path = file_path(attachment)
    db.delete(attachment)
    db.commit()
    path.unlink(missing_ok=True)


def paths_for_task(db: Session, task_id: int) -> list[Path]:
    names = db.scalars(select(TaskAttachment.stored_name).where(TaskAttachment.task_id == task_id)).all()
    return [UPLOAD_DIR / name for name in names]
