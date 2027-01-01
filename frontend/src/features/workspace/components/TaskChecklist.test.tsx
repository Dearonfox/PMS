import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Task, TaskChecklistItem } from "../types";
import TaskChecklist from "./TaskChecklist";

const task: Task = { id: 7, title: "체크리스트 작업", projectId: 1, status: "Todo", creatorId: 1 };
const item: TaskChecklistItem = {
    id: 3, task_id: 7, title: "API 연결", is_completed: false, position: 0,
    created_at: "2026-12-16T10:00:00", updated_at: "2026-12-16T10:00:00",
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
});

describe("TaskChecklist", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("항목을 추가하고 완료율을 갱신한다", async () => {
        const created = { ...item, id: 4, title: "테스트 작성", position: 1 };
        const completed = { ...item, is_completed: true };
        const fetchMock = vi.fn().mockImplementation((_url: string, options?: RequestInit) => {
            if (options?.method === "POST") return Promise.resolve(response(created, 201));
            if (options?.method === "PATCH") return Promise.resolve(response(completed));
            return Promise.resolve(response([item]));
        });
        vi.stubGlobal("fetch", fetchMock);
        render(<TaskChecklist task={task} canWrite />);

        expect(await screen.findByText("API 연결")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("새 체크리스트 항목"), { target: { value: "테스트 작성" } });
        fireEvent.click(screen.getByRole("button", { name: "추가" }));
        expect(await screen.findByText("테스트 작성")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("checkbox", { name: "API 연결 완료" }));
        await waitFor(() => expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50"));
    });

    it("viewer는 항목을 조회만 할 수 있다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([item])));
        render(<TaskChecklist task={task} canWrite={false} />);

        expect(await screen.findByText("API 연결")).toBeInTheDocument();
        expect(screen.getByRole("checkbox", { name: "API 연결 완료" })).toBeDisabled();
        expect(screen.queryByLabelText("새 체크리스트 항목")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "API 연결 삭제" })).not.toBeInTheDocument();
    });
});
