import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../../../App";
import type { Task, TaskAttachment } from "../types";
import TaskAttachments from "./TaskAttachments";

const task: Task = { id: 7, title: "첨부 작업", projectId: 1, status: "Todo", creatorId: 1 };
const user: AuthUser = {
    id: 2, email: "member@example.com", display_name: "멤버", auth_provider: "local",
    provider_user_id: "member@example.com", is_active: true,
};
const attachment: TaskAttachment = {
    id: 3, task_id: 7, original_name: "기획서.pdf", content_type: "application/pdf", size: 2048,
    uploader: { id: 2, display_name: "멤버" }, created_at: "2026-12-14T10:00:00",
};
const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
});

describe("TaskAttachments", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("첨부 목록을 표시하고 새 파일을 추가한다", async () => {
        const uploaded = { ...attachment, id: 4, original_name: "메모.txt", content_type: "text/plain" };
        const fetchMock = vi.fn().mockImplementation((_url: string, options?: RequestInit) =>
            Promise.resolve(options?.method === "POST" ? jsonResponse(uploaded, 201) : jsonResponse([attachment])),
        );
        vi.stubGlobal("fetch", fetchMock);
        render(<TaskAttachments task={task} user={user} canWrite canManage={false} />);

        expect(await screen.findByText("기획서.pdf")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("첨부 파일 선택"), {
            target: { files: [new File(["memo"], "메모.txt", { type: "text/plain" })] },
        });

        expect(await screen.findByText("메모.txt")).toBeInTheDocument();
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
        expect((fetchMock.mock.calls[1][1] as RequestInit).body).toBeInstanceOf(FormData);
    });

    it("업로더는 첨부 파일을 삭제할 수 있다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockImplementation((_url: string, options?: RequestInit) =>
            Promise.resolve(options?.method === "DELETE" ? jsonResponse({ deleted: true }) : jsonResponse([attachment])),
        ));
        vi.spyOn(window, "confirm").mockReturnValue(true);
        render(<TaskAttachments task={task} user={user} canWrite canManage={false} />);
        await screen.findByText("기획서.pdf");

        fireEvent.click(screen.getByRole("button", { name: "삭제" }));

        await waitFor(() => expect(screen.queryByText("기획서.pdf")).not.toBeInTheDocument());
    });

    it("viewer에게 업로드와 타인 파일 삭제 버튼을 제공하지 않는다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([
            { ...attachment, uploader: { id: 99, display_name: "다른 사용자" } },
        ])));
        render(<TaskAttachments task={task} user={user} canWrite={false} canManage={false} />);

        await screen.findByText("기획서.pdf");
        expect(screen.queryByRole("button", { name: "파일 추가" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "삭제" })).not.toBeInTheDocument();
    });
});
