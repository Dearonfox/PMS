import re

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db import get_db
from app.models.user import User
from app.repositories import db_store, notifications as notification_store, task_attachments, task_checklist, task_collaboration
from app.schemas.task import Task, TaskCreate, TaskUpdate
from app.schemas.task_collaboration import TaskCommentInput, TaskCommentPage, TaskCommentRead, TaskTimeline
from app.schemas.task_attachment import TaskAttachmentRead
from app.schemas.task_checklist import TaskChecklistCreate, TaskChecklistRead, TaskChecklistUpdate
from app.schemas.space import SpaceMember

router = APIRouter(prefix="/tasks", tags=["tasks"])
SPACE_READ_ROLES = {"admin", "member", "viewer"}
SPACE_WRITE_ROLES = {"admin", "member"}


def mentioned_user_ids(content: str, members: list[SpaceMember]) -> set[int]:
    def includes_mention(value: str) -> bool:
        pattern = rf"(?<![\w@])@{re.escape(value)}(?=$|[\s,.;:!?])"
        return re.search(pattern, content, re.IGNORECASE) is not None

    return {
        member.user_id
        for member in members
        if includes_mention(member.display_name) or includes_mention(member.email)
    }


def require_space_role(db: Session, space_id: int, user_id: int, allowed_roles: set[str]) -> None:
    if db_store.get_space(db, space_id) is None:
        raise HTTPException(status_code=404, detail="Space not found")
    if not db_store.has_space_role(db, space_id, user_id, allowed_roles):
        raise HTTPException(status_code=403, detail="Not enough permissions")


def require_project_space_role(db: Session, project_id: int, user_id: int, allowed_roles: set[str]) -> None:
    space_id = db_store.get_project_space_id(db, project_id)
    if space_id is None:
        raise HTTPException(status_code=404, detail="Project not found")
    require_space_role(db, space_id, user_id, allowed_roles)


def require_task_space_role(db: Session, task_id: int, user_id: int, allowed_roles: set[str]) -> None:
    space_id = db_store.get_task_space_id(db, task_id)
    if space_id is None:
        raise HTTPException(status_code=404, detail="Task not found")
    require_space_role(db, space_id, user_id, allowed_roles)


@router.get("", response_model=list[Task])
def list_tasks(
    project_id: int | None = Query(default=None),
    space_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Task]:
    if space_id is not None:
        require_space_role(db, space_id, current_user.id, SPACE_READ_ROLES)
    if project_id is not None:
        require_project_space_role(db, project_id, current_user.id, SPACE_READ_ROLES)
    return db_store.list_tasks(
        db,
        user_id=current_user.id,
        project_id=project_id,
        space_id=space_id,
    )


@router.get("/{task_id}", response_model=Task)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    require_task_space_role(db, task_id, current_user.id, SPACE_READ_ROLES)
    task = db_store.get_task(db, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


def require_assignee(db: Session, project_id: int, assignee_id: int) -> User:
    space_id = db_store.get_project_space_id(db, project_id)
    assignee = db.get(User, assignee_id)
    if space_id is None or assignee is None or not assignee.is_active or not db_store.has_space_role(
        db, space_id, assignee_id, SPACE_READ_ROLES
    ):
        raise HTTPException(status_code=422, detail="Assignee must be an active member of the project space")
    return assignee


@router.post("", response_model=Task, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    if not db_store.has_project(db, payload.project_id):
        raise HTTPException(status_code=404, detail="Project not found")
    require_project_space_role(db, payload.project_id, current_user.id, SPACE_WRITE_ROLES)
    if payload.assignee_id is not None:
        assignee = require_assignee(db, payload.project_id, payload.assignee_id)
        payload = payload.model_copy(update={"assignee": assignee.display_name})
    task = db_store.create_task(db, payload, creator_id=current_user.id)
    task_collaboration.add_activity(db, task.id, current_user.id, "created")
    if task.assignee_id is not None:
        notification_store.create(
            db,
            user_id=task.assignee_id,
            actor_id=current_user.id,
            task_id=task.id,
            project_id=task.project_id,
            space_id=db_store.get_project_space_id(db, task.project_id),
            kind="assigned",
            message=f"'{task.title}' 작업이 배정되었습니다.",
        )
    db.commit()
    return task


@router.patch("/{task_id}", response_model=Task)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    require_task_space_role(db, task_id, current_user.id, SPACE_WRITE_ROLES)
    if payload.project_id is not None and not db_store.has_project(db, payload.project_id):
        raise HTTPException(status_code=404, detail="Project not found")
    if payload.project_id is not None:
        require_project_space_role(db, payload.project_id, current_user.id, SPACE_WRITE_ROLES)

    previous = db_store.get_task(db, task_id)
    if previous is None:
        raise HTTPException(status_code=404, detail="Task not found")
    if "assignee_id" in payload.model_fields_set or (
        payload.project_id is not None and payload.project_id != previous.project_id
    ):
        assignee_id = payload.assignee_id if "assignee_id" in payload.model_fields_set else previous.assignee_id
        if assignee_id is not None:
            assignee = require_assignee(db, payload.project_id or previous.project_id, assignee_id)
            payload = payload.model_copy(update={"assignee": assignee.display_name})
        elif "assignee_id" in payload.model_fields_set:
            payload = payload.model_copy(update={"assignee": None})
    task = db_store.update_task(db, task_id, payload)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")

    tracked_fields = {
        "title": (previous.title, task.title),
        "status": (previous.status, task.status),
        "priority": (previous.priority, task.priority),
        "assignee": (previous.assignee, task.assignee),
        "due": (previous.due, task.due),
    }
    for field, (old_value, new_value) in tracked_fields.items():
        if old_value != new_value:
            task_collaboration.add_activity(
                db,
                task_id,
                current_user.id,
                "updated",
                field=field,
                old_value=old_value,
                new_value=new_value,
            )
    if previous.assignee_id != task.assignee_id and task.assignee_id is not None:
        notification_store.create(
            db,
            user_id=task.assignee_id,
            actor_id=current_user.id,
            task_id=task.id,
            project_id=task.project_id,
            space_id=db_store.get_project_space_id(db, task.project_id),
            kind="assigned",
            message=f"'{task.title}' 작업이 배정되었습니다.",
        )
    db.commit()
    return task


@router.get("/{task_id}/timeline", response_model=TaskTimeline)
def get_task_timeline(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskTimeline:
    require_task_space_role(db, task_id, current_user.id, SPACE_READ_ROLES)
    comments, next_cursor = task_collaboration.list_comments_page(db, task_id)
    return TaskTimeline(
        comments=comments,
        activities=task_collaboration.list_activities(db, task_id),
        comment_next_cursor=next_cursor,
    )


@router.get("/{task_id}/comments", response_model=TaskCommentPage)
def list_task_comments(
    task_id: int,
    limit: int = Query(default=20, ge=1, le=50),
    before_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskCommentPage:
    require_task_space_role(db, task_id, current_user.id, SPACE_READ_ROLES)
    items, next_cursor = task_collaboration.list_comments_page(db, task_id, limit, before_id)
    return TaskCommentPage(items=items, next_cursor=next_cursor)


@router.get("/{task_id}/attachments", response_model=list[TaskAttachmentRead])
def list_task_attachments(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[TaskAttachmentRead]:
    require_task_space_role(db, task_id, current_user.id, SPACE_READ_ROLES)
    return task_attachments.list_for_task(db, task_id)


@router.get("/{task_id}/checklist", response_model=list[TaskChecklistRead])
def list_task_checklist(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[TaskChecklistRead]:
    require_task_space_role(db, task_id, current_user.id, SPACE_READ_ROLES)
    return task_checklist.list_for_task(db, task_id)


@router.post("/{task_id}/checklist", response_model=TaskChecklistRead, status_code=status.HTTP_201_CREATED)
def create_task_checklist_item(
    task_id: int,
    payload: TaskChecklistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskChecklistRead:
    require_task_space_role(db, task_id, current_user.id, SPACE_WRITE_ROLES)
    item = task_checklist.create(db, task_id, payload)
    db.commit()
    return item


@router.patch("/checklist/{item_id}", response_model=TaskChecklistRead)
def update_task_checklist_item(
    item_id: int,
    payload: TaskChecklistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskChecklistRead:
    item = task_checklist.get(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    require_task_space_role(db, item.task_id, current_user.id, SPACE_WRITE_ROLES)
    updated = task_checklist.update(db, item, payload)
    db.commit()
    return updated


@router.delete("/checklist/{item_id}")
def delete_task_checklist_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    item = task_checklist.get(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    require_task_space_role(db, item.task_id, current_user.id, SPACE_WRITE_ROLES)
    task_checklist.delete(db, item)
    return {"deleted": True}


@router.post("/{task_id}/attachments", response_model=TaskAttachmentRead, status_code=status.HTTP_201_CREATED)
async def upload_task_attachment(
    task_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskAttachmentRead:
    require_task_space_role(db, task_id, current_user.id, SPACE_WRITE_ROLES)
    try:
        return await task_attachments.save(db, task_id, current_user.id, file)
    except task_attachments.AttachmentValidationError as error:
        message = str(error)
        if "10 MB" in message:
            code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
        elif "Unsupported" in message:
            code = status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
        else:
            code = status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=code, detail=message) from None


@router.get("/attachments/{attachment_id}/download")
def download_task_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    attachment = task_attachments.get(db, attachment_id)
    if attachment is None:
        raise HTTPException(status_code=404, detail="Attachment not found")
    require_task_space_role(db, attachment.task_id, current_user.id, SPACE_READ_ROLES)
    path = task_attachments.file_path(attachment)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Attachment file not found")
    return FileResponse(path, media_type=attachment.content_type, filename=attachment.original_name)


@router.delete("/attachments/{attachment_id}")
def delete_task_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    attachment = task_attachments.get(db, attachment_id)
    if attachment is None:
        raise HTTPException(status_code=404, detail="Attachment not found")
    require_task_space_role(db, attachment.task_id, current_user.id, SPACE_READ_ROLES)
    space_id = db_store.get_task_space_id(db, attachment.task_id)
    is_admin = db_store.has_space_role(db, space_id, current_user.id, {"admin"})
    if attachment.uploader_id != current_user.id and not is_admin:
        raise HTTPException(status_code=403, detail="Only the uploader or an admin can delete this attachment")
    task_attachments.delete(db, attachment)
    return {"deleted": True}


@router.post("/{task_id}/comments", response_model=TaskCommentRead, status_code=status.HTTP_201_CREATED)
def create_task_comment(
    task_id: int,
    payload: TaskCommentInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskCommentRead:
    require_task_space_role(db, task_id, current_user.id, SPACE_WRITE_ROLES)
    task = db_store.get_task(db, task_id)
    comment = task_collaboration.create_comment(db, task_id, current_user.id, payload)
    space_id = db_store.get_project_space_id(db, task.project_id)
    mentions = mentioned_user_ids(payload.content, db_store.list_space_members(db, space_id)) - {current_user.id}
    for mentioned_id in mentions:
        notification_store.create(
            db,
            user_id=mentioned_id,
            actor_id=current_user.id,
            task_id=task_id,
            project_id=task.project_id,
            space_id=space_id,
            kind="mentioned",
            message=f"'{task.title}' 작업 댓글에서 회원님을 멘션했습니다.",
        )
    recipients = {task.creator_id, task.assignee_id} - {None, current_user.id} - mentions
    for recipient_id in recipients:
        notification_store.create(
            db,
            user_id=recipient_id,
            actor_id=current_user.id,
            task_id=task_id,
            project_id=task.project_id,
            space_id=space_id,
            kind="commented",
            message=f"'{task.title}' 작업에 댓글이 등록되었습니다.",
        )
    db.commit()
    return comment


@router.put("/comments/{comment_id}", response_model=TaskCommentRead)
def update_task_comment(
    comment_id: int,
    payload: TaskCommentInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TaskCommentRead:
    comment = task_collaboration.get_comment(db, comment_id)
    if comment is None:
        raise HTTPException(status_code=404, detail="Comment not found")
    require_task_space_role(db, comment.task_id, current_user.id, SPACE_READ_ROLES)
    if comment.author_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the author can edit this comment")
    return task_collaboration.update_comment(db, comment, payload)


@router.delete("/comments/{comment_id}")
def delete_task_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    comment = task_collaboration.get_comment(db, comment_id)
    if comment is None:
        raise HTTPException(status_code=404, detail="Comment not found")
    require_task_space_role(db, comment.task_id, current_user.id, SPACE_READ_ROLES)
    if comment.author_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the author can delete this comment")
    task_collaboration.delete_comment(db, comment)
    return {"deleted": True}


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    require_task_space_role(db, task_id, current_user.id, SPACE_WRITE_ROLES)
    attachment_paths = task_attachments.paths_for_task(db, task_id)
    deleted = db_store.delete_task(db, task_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    for path in attachment_paths:
        path.unlink(missing_ok=True)
    return {"deleted": True}
