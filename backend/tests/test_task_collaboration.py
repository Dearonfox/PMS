import uuid

from fastapi.testclient import TestClient


def test_task_comments_activity_and_permissions():
    from app.init_db import create_tables
    from app.main import app

    create_tables()
    suffix = uuid.uuid4().hex[:8]
    client = TestClient(app)
    try:
        def signup(name: str) -> tuple[str, dict]:
            email = f"{name}-{suffix}@example.com"
            response = client.post("/api/v1/auth/signup", json={
                "email": email, "password": "password123", "display_name": name,
            })
            assert response.status_code == 201
            token = response.json()["access_token"]
            profile = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
            return token, profile

        owner_token, owner = signup("owner")
        member_token, member = signup("member")
        viewer_token, viewer = signup("viewer")
        _, outsider = signup("outsider")
        owner_headers = {"Authorization": f"Bearer {owner_token}"}
        member_headers = {"Authorization": f"Bearer {member_token}"}
        viewer_headers = {"Authorization": f"Bearer {viewer_token}"}

        assert client.get("/api/v1/notifications/stream").status_code == 401

        space = client.post("/api/v1/spaces", json={"name": f"Collaboration {suffix}"}, headers=owner_headers).json()
        for profile, role in [(member, "member"), (viewer, "viewer")]:
            response = client.post(
                f"/api/v1/spaces/{space['id']}/members",
                json={"email": profile["email"], "role": role},
                headers=owner_headers,
            )
            assert response.status_code == 201

        project = client.post(
            "/api/v1/projects",
            json={"space_id": space["id"], "name": "Timeline project"},
            headers=owner_headers,
        ).json()
        task_response = client.post(
            "/api/v1/tasks",
            json={"project_id": project["id"], "title": "Original", "status": "Todo", "priority": "high"},
            headers=owner_headers,
        )
        assert task_response.status_code == 201
        task = task_response.json()
        assert task["priority"] == "high"
        assert task["created_at"]
        assert task["updated_at"]

        assert client.get(f"/api/v1/tasks/{task['id']}/timeline", headers=viewer_headers).status_code == 200
        assert client.post(
            f"/api/v1/tasks/{task['id']}/comments", json={"content": "viewer comment"}, headers=viewer_headers,
        ).status_code == 403

        comment_response = client.post(
            f"/api/v1/tasks/{task['id']}/comments", json={"content": " @viewer first update "}, headers=member_headers,
        )
        assert comment_response.status_code == 201
        comment = comment_response.json()
        assert comment["content"] == "@viewer first update"
        assert comment["author"]["id"] == member["id"]

        assert client.put(
            f"/api/v1/tasks/comments/{comment['id']}", json={"content": "hacked"}, headers=owner_headers,
        ).status_code == 403
        edited = client.put(
            f"/api/v1/tasks/comments/{comment['id']}", json={"content": "edited update"}, headers=member_headers,
        )
        assert edited.status_code == 200
        assert edited.json()["content"] == "edited update"

        updated = client.patch(
            f"/api/v1/tasks/{task['id']}",
            json={"title": "Updated", "status": "In Progress", "priority": "urgent", "due": "Tomorrow", "assignee_id": member["id"], "assignee": member["display_name"]},
            headers=owner_headers,
        )
        assert updated.status_code == 200
        assert updated.json()["assignee_id"] == member["id"]
        assert updated.json()["assignee"] == member["display_name"]
        assert client.patch(
            f"/api/v1/tasks/{task['id']}", json={"assignee_id": outsider["id"]}, headers=owner_headers,
        ).status_code == 422

        timeline = client.get(f"/api/v1/tasks/{task['id']}/timeline", headers=viewer_headers).json()
        assert [activity["action"] for activity in timeline["activities"]] == ["created", "updated", "updated", "updated", "updated", "updated"]
        assert {activity["field"] for activity in timeline["activities"][1:]} == {"title", "status", "priority", "due", "assignee"}
        assert timeline["comments"][0]["content"] == "edited update"

        owner_notifications = client.get("/api/v1/notifications", headers=owner_headers).json()
        member_notifications = client.get("/api/v1/notifications", headers=member_headers).json()
        viewer_notifications = client.get("/api/v1/notifications", headers=viewer_headers).json()
        assert owner_notifications["unread_count"] == 1
        assert owner_notifications["items"][0]["kind"] == "commented"
        assert member_notifications["unread_count"] == 1
        assert viewer_notifications["unread_count"] == 1
        assert viewer_notifications["items"][0]["kind"] == "mentioned"
        assignment = member_notifications["items"][0]
        assert assignment["kind"] == "assigned"
        assert assignment["task_id"] == task["id"]
        assigned_tasks = client.get(f"/api/v1/tasks?space_id={space['id']}", headers=member_headers).json()
        assert any(row["id"] == task["id"] and row["assignee_id"] == member["id"] for row in assigned_tasks)
        assert client.patch(f"/api/v1/notifications/{assignment['id']}/read", headers=owner_headers).status_code == 404
        assert client.patch(f"/api/v1/notifications/{assignment['id']}/read", headers=member_headers).json()["read_at"] is not None
        assert client.post("/api/v1/notifications/read-all", headers=owner_headers).status_code == 200
        assert client.get("/api/v1/notifications", headers=owner_headers).json()["unread_count"] == 0

        assert client.post(
            f"/api/v1/tasks/{task['id']}/attachments",
            files={"file": ("viewer.txt", b"no", "text/plain")},
            headers=viewer_headers,
        ).status_code == 403
        assert client.post(
            f"/api/v1/tasks/{task['id']}/attachments",
            files={"file": ("script.exe", b"no", "application/octet-stream")},
            headers=member_headers,
        ).status_code == 415
        upload = client.post(
            f"/api/v1/tasks/{task['id']}/attachments",
            files={"file": ("notes.txt", b"attachment body", "text/plain")},
            headers=member_headers,
        )
        assert upload.status_code == 201
        attachment = upload.json()
        assert attachment["original_name"] == "notes.txt"
        assert attachment["uploader"]["id"] == member["id"]
        assert client.get(f"/api/v1/tasks/{task['id']}/attachments", headers=viewer_headers).json()[0]["id"] == attachment["id"]
        download = client.get(f"/api/v1/tasks/attachments/{attachment['id']}/download", headers=viewer_headers)
        assert download.status_code == 200
        assert download.content == b"attachment body"
        assert client.delete(f"/api/v1/tasks/attachments/{attachment['id']}", headers=viewer_headers).status_code == 403
        assert client.delete(f"/api/v1/tasks/attachments/{attachment['id']}", headers=owner_headers).status_code == 200
        assert client.get(f"/api/v1/tasks/{task['id']}/attachments", headers=member_headers).json() == []

        assert client.post(
            f"/api/v1/tasks/{task['id']}/checklist", json={"title": "viewer item"}, headers=viewer_headers,
        ).status_code == 403
        checklist_response = client.post(
            f"/api/v1/tasks/{task['id']}/checklist", json={"title": "  API 연결  "}, headers=member_headers,
        )
        assert checklist_response.status_code == 201
        checklist_item = checklist_response.json()
        assert checklist_item["title"] == "API 연결"
        assert checklist_item["is_completed"] is False
        assert client.get(f"/api/v1/tasks/{task['id']}/checklist", headers=viewer_headers).json()[0]["id"] == checklist_item["id"]
        assert client.patch(
            f"/api/v1/tasks/checklist/{checklist_item['id']}", json={"is_completed": True}, headers=viewer_headers,
        ).status_code == 403
        completed = client.patch(
            f"/api/v1/tasks/checklist/{checklist_item['id']}", json={"is_completed": True}, headers=owner_headers,
        )
        assert completed.status_code == 200
        assert completed.json()["is_completed"] is True
        assert client.delete(f"/api/v1/tasks/checklist/{checklist_item['id']}", headers=member_headers).status_code == 200
        assert client.get(f"/api/v1/tasks/{task['id']}/checklist", headers=viewer_headers).json() == []

        paging_task = client.post(
            "/api/v1/tasks",
            json={"project_id": project["id"], "title": "Paging comments", "status": "Todo"},
            headers=owner_headers,
        ).json()
        for index in range(21):
            assert client.post(
                f"/api/v1/tasks/{paging_task['id']}/comments",
                json={"content": f"comment {index + 1}"},
                headers=member_headers,
            ).status_code == 201
        first_page = client.get(f"/api/v1/tasks/{paging_task['id']}/timeline", headers=viewer_headers).json()
        assert len(first_page["comments"]) == 20
        assert first_page["comments"][-1]["content"] == "comment 21"
        assert first_page["comment_next_cursor"] is not None
        older_page = client.get(
            f"/api/v1/tasks/{paging_task['id']}/comments?limit=20&before_id={first_page['comment_next_cursor']}",
            headers=viewer_headers,
        ).json()
        assert [item["content"] for item in older_page["items"]] == ["comment 1"]
        assert older_page["next_cursor"] is None
        assert client.delete(f"/api/v1/tasks/{paging_task['id']}", headers=owner_headers).status_code == 200

        assert client.delete(f"/api/v1/tasks/comments/{comment['id']}", headers=owner_headers).status_code == 403
        assert client.delete(f"/api/v1/tasks/comments/{comment['id']}", headers=member_headers).status_code == 200
        assert client.get(f"/api/v1/tasks/{task['id']}/timeline", headers=viewer_headers).json()["comments"] == []
    finally:
        client.close()
