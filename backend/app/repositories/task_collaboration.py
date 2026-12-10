from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.task_collaboration import TaskActivity, TaskComment
from app.schemas.task_collaboration import TaskCommentInput


def list_comments(db: Session, task_id: int) -> list[TaskComment]:
    return list(db.scalars(
        select(TaskComment)
        .options(joinedload(TaskComment.author))
        .where(TaskComment.task_id == task_id)
        .order_by(TaskComment.created_at.asc(), TaskComment.id.asc())
    ).all())


def create_comment(db: Session, task_id: int, author_id: int, payload: TaskCommentInput) -> TaskComment:
    comment = TaskComment(task_id=task_id, author_id=author_id, content=payload.content)
    db.add(comment)
    db.commit()
    return db.scalar(select(TaskComment).options(joinedload(TaskComment.author)).where(TaskComment.id == comment.id))


def get_comment(db: Session, comment_id: int) -> TaskComment | None:
    return db.scalar(select(TaskComment).options(joinedload(TaskComment.author)).where(TaskComment.id == comment_id))


def update_comment(db: Session, comment: TaskComment, payload: TaskCommentInput) -> TaskComment:
    comment.content = payload.content
    db.commit()
    db.refresh(comment)
    return comment


def delete_comment(db: Session, comment: TaskComment) -> None:
    db.delete(comment)
    db.commit()


def list_activities(db: Session, task_id: int) -> list[TaskActivity]:
    return list(db.scalars(
        select(TaskActivity)
        .options(joinedload(TaskActivity.actor))
        .where(TaskActivity.task_id == task_id)
        .order_by(TaskActivity.created_at.asc(), TaskActivity.id.asc())
    ).all())


def add_activity(
    db: Session,
    task_id: int,
    actor_id: int,
    action: str,
    field: str | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
) -> None:
    db.add(TaskActivity(
        task_id=task_id,
        actor_id=actor_id,
        action=action,
        field=field,
        old_value=old_value,
        new_value=new_value,
    ))
