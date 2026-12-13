from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db import get_db
from app.models.user import User
from app.repositories import db_store, notifications as notification_store, task_collaboration
from app.schemas.task import Task, TaskCreate, TaskUpdate
from app.schemas.task_collaboration import TaskCommentInput, TaskCommentRead, TaskTimeline

router = APIRouter(prefix="/tasks", tags=["tasks"])
SPACE_READ_ROLES = {"admin", "member", "viewer"}
SPACE_WRITE_ROLES = {"admin", "member"}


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


@router.post("", response_model=Task, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Task:
    if not db_store.has_project(db, payload.project_id):
        raise HTTPException(status_code=404, detail="Project not found")
    require_project_space_role(db, payload.project_id, current_user.id, SPACE_WRITE_ROLES)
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
    task = db_store.update_task(db, task_id, payload)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")

    tracked_fields = {
        "title": (previous.title, task.title),
        "status": (previous.status, task.status),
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
    return TaskTimeline(
        comments=task_collaboration.list_comments(db, task_id),
        activities=task_collaboration.list_activities(db, task_id),
    )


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
    recipients = {task.creator_id, task.assignee_id} - {None, current_user.id}
    for recipient_id in recipients:
        notification_store.create(
            db,
            user_id=recipient_id,
            actor_id=current_user.id,
            task_id=task_id,
            project_id=task.project_id,
            space_id=db_store.get_project_space_id(db, task.project_id),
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
    deleted = db_store.delete_task(db, task_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"deleted": True}
