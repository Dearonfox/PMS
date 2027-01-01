from fastapi import APIRouter

from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.board import router as board_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.notifications import router as notifications_router
from app.api.v1.endpoints.projects import router as projects_router
from app.api.v1.endpoints.spaces import router as spaces_router
from app.api.v1.endpoints.tasks import router as tasks_router
from app.api.v1.endpoints.users import router as users_router


api_router = APIRouter()
api_router.include_router(board_router)
api_router.include_router(auth_router)
api_router.include_router(health_router)
api_router.include_router(notifications_router)
api_router.include_router(projects_router)
api_router.include_router(spaces_router)
api_router.include_router(tasks_router)
api_router.include_router(users_router)
