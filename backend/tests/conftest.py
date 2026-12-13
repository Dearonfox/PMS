import os
from pathlib import Path
import tempfile


_test_directory = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_test_directory.name) / 'test.db'}"
os.environ["JWT_SECRET_KEY"] = "test-only-secret"


def pytest_sessionfinish() -> None:
    from app.db import engine

    engine.dispose()
    _test_directory.cleanup()
