from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.task_checklist import TaskChecklistItem
from app.schemas.task_checklist import TaskChecklistCreate, TaskChecklistUpdate


def list_for_task(db: Session, task_id: int) -> list[TaskChecklistItem]:
    return list(db.scalars(
        select(TaskChecklistItem)
        .where(TaskChecklistItem.task_id == task_id)
        .order_by(TaskChecklistItem.position, TaskChecklistItem.id)
    ))


def create(db: Session, task_id: int, payload: TaskChecklistCreate) -> TaskChecklistItem:
    next_position = db.scalar(
        select(func.coalesce(func.max(TaskChecklistItem.position), -1) + 1)
        .where(TaskChecklistItem.task_id == task_id)
    )
    item = TaskChecklistItem(task_id=task_id, title=payload.title, position=next_position)
    db.add(item)
    db.flush()
    db.refresh(item)
    return item


def get(db: Session, item_id: int) -> TaskChecklistItem | None:
    return db.get(TaskChecklistItem, item_id)


def update(db: Session, item: TaskChecklistItem, payload: TaskChecklistUpdate) -> TaskChecklistItem:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.flush()
    db.refresh(item)
    return item


def delete(db: Session, item: TaskChecklistItem) -> None:
    db.delete(item)
    db.commit()
