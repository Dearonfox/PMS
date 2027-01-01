import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../../../App";
import type { Task } from "../types";
import TaskCollaboration from "./TaskCollaboration";

const task: Task = {
    id: 7, title: "협업 기능", projectId: 1, status: "Todo", creatorId: 1,
};
const user: AuthUser = {
    id: 1, email: "owner@example.com", display_name: "민수", auth_provider: "local",
    provider_user_id: "owner@example.com", is_active: true,
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
});

describe("TaskCollaboration", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("활동과 댓글을 시간순으로 표시한다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({
            activities: [{
                id: 1, task_id: 7, actor: { id: 1, display_name: "민수" }, action: "created",
                field: null, old_value: null, new_value: null, created_at: "2026-12-10T10:00:00",
            }],
            comments: [{
                id: 2, task_id: 7, author: { id: 1, display_name: "민수" }, content: "진행합니다.",
                created_at: "2026-12-10T11:00:00", updated_at: "2026-12-10T11:00:00",
            }],
        })));

        render(<TaskCollaboration task={task} user={user} canWrite />);

        expect(await screen.findByText("작업을 만들었습니다.")).toBeInTheDocument();
        expect(screen.getByText("진행합니다.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "수정" })).toBeInTheDocument();
    });

    it("댓글을 작성해 타임라인에 즉시 추가한다", async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(response({ activities: [], comments: [] }))
            .mockResolvedValueOnce(response({
                id: 3, task_id: 7, author: { id: 1, display_name: "민수" }, content: "새 댓글",
                created_at: "2026-12-10T12:00:00", updated_at: "2026-12-10T12:00:00",
            }, 201));
        vi.stubGlobal("fetch", fetchMock);
        render(<TaskCollaboration task={task} user={user} canWrite />);
        await screen.findByText("아직 활동 기록이 없습니다.");

        fireEvent.change(screen.getByLabelText("댓글 작성"), { target: { value: "새 댓글" } });
        fireEvent.click(screen.getByRole("button", { name: "댓글 등록" }));

        expect(await screen.findByText("새 댓글")).toBeInTheDocument();
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect(fetchMock.mock.calls[1][0]).toContain("/tasks/7/comments");
    });

    it("viewer에게는 댓글 작성 폼을 제공하지 않는다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ activities: [], comments: [] })));
        render(<TaskCollaboration task={task} user={user} canWrite={false} />);

        expect(await screen.findByText("읽기 권한으로 참여 중입니다.")).toBeInTheDocument();
        expect(screen.queryByLabelText("댓글 작성")).not.toBeInTheDocument();
    });

    it("@ 입력 시 Space 멤버를 검색해 댓글에 멘션을 삽입한다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ activities: [], comments: [] })));
        render(
            <TaskCollaboration
                task={task}
                user={user}
                canWrite
                members={[{
                    spaceId: 1,
                    userId: 2,
                    email: "viewer@example.com",
                    displayName: "뷰어",
                    role: "viewer",
                }]}
            />,
        );
        await screen.findByText("아직 활동 기록이 없습니다.");

        fireEvent.change(screen.getByLabelText("댓글 작성"), { target: { value: "확인 부탁 @뷰" } });
        fireEvent.click(screen.getByRole("button", { name: /@뷰어/ }));

        expect(screen.getByLabelText("댓글 작성")).toHaveValue("확인 부탁 @뷰어 ");
    });

    it("커서로 이전 댓글을 불러와 기존 타임라인 앞에 합친다", async () => {
        const recent = {
            id: 22, task_id: 7, author: { id: 1, display_name: "민수" }, content: "최근 댓글",
            created_at: "2026-12-22T12:00:00", updated_at: "2026-12-22T12:00:00",
        };
        const older = {
            ...recent, id: 1, content: "이전 댓글", created_at: "2026-12-01T12:00:00", updated_at: "2026-12-01T12:00:00",
        };
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(response({ activities: [], comments: [recent], comment_next_cursor: 22 }))
            .mockResolvedValueOnce(response({ items: [older], next_cursor: null }));
        vi.stubGlobal("fetch", fetchMock);
        render(<TaskCollaboration task={task} user={user} canWrite />);

        await screen.findByText("최근 댓글");
        fireEvent.click(screen.getByRole("button", { name: "이전 댓글 불러오기" }));

        expect(await screen.findByText("이전 댓글")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "이전 댓글 불러오기" })).not.toBeInTheDocument();
        expect(fetchMock.mock.calls[1][0]).toContain("/tasks/7/comments?limit=20&before_id=22");
    });
});
