import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../../../App";
import type { Project, Task, TaskStatus } from "../types";
import useTaskActions from "./useTaskActions";

const apiRequestMock = vi.hoisted(() => vi.fn());

vi.mock("../../../api/client", () => ({
    apiRequest: apiRequestMock,
}));

const user: AuthUser = {
    id: 7,
    email: "member@example.com",
    display_name: "테스트 사용자",
    auth_provider: "local",
    provider_user_id: "7",
    is_active: true,
};

const project: Project = { id: 10, spaceId: 1, name: "PMS" };
const initialTask: Task = {
    id: 1,
    title: "기존 작업",
    projectId: project.id,
    status: "Todo",
    assignee: user.display_name,
    assigneeId: user.id,
    due: null,
    description: "기존 설명",
    creatorId: user.id,
};

const apiTask = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    title: "기존 작업",
    project_id: project.id,
    status: "Todo",
    assignee: user.display_name,
    assignee_id: user.id,
    due: null,
    description: "기존 설명",
    creator_id: user.id,
    created_at: "2026-12-21T10:00:00",
    updated_at: "2026-12-21T10:00:00",
    ...overrides,
});

const submitEvent = { preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>;

const dropEvent = (taskId: number) => ({
    preventDefault: vi.fn(),
    dataTransfer: {
        getData: vi.fn().mockReturnValue(String(taskId)),
    },
}) as unknown as DragEvent<HTMLDivElement>;

const renderTaskActions = (startingTasks: Task[] = [initialTask]) => renderHook(() => {
    const [tasks, setTasks] = useState(startingTasks);
    const [selectedTaskId, setSelectedTaskId] = useState<number | null>(initialTask.id);
    const actions = useTaskActions({
        user,
        activeProject: project,
        canWriteTasks: true,
        tasks,
        setTasks,
        setSelectedTaskId,
        requireAuth: vi.fn(),
    });

    return { tasks, selectedTaskId, ...actions };
});

describe("작업 CRUD와 상태 변경", () => {
    beforeEach(() => {
        apiRequestMock.mockReset();
    });

    it("작업을 생성하고 서버 응답을 목록에 반영한다", async () => {
        apiRequestMock.mockResolvedValue(apiTask({ id: 2, title: "새 작업" }));
        const { result } = renderTaskActions([]);

        act(() => {
            result.current.openCreateModal("In Progress");
            result.current.setForm({
                title: " 새 작업 ",
                status: "In Progress",
                priority: "high",
                assignee: user.email,
                assigneeId: user.id,
                due: "2026-12-01",
                description: " 설명 ",
            });
        });
        await act(async () => result.current.handleCreateTask(submitEvent));

        expect(apiRequestMock).toHaveBeenCalledWith("/tasks", expect.objectContaining({ method: "POST" }));
        const requestBody = JSON.parse(apiRequestMock.mock.calls[0][1].body as string);
        expect(requestBody).toMatchObject({
            title: "새 작업",
            project_id: project.id,
            assignee_id: user.id,
            description: "설명",
        });
        expect(result.current.tasks.map((task) => task.id)).toEqual([2]);
        expect(result.current.isCreateOpen).toBe(false);
    });

    it("작업 수정 결과를 기존 목록에 반영한다", async () => {
        apiRequestMock.mockResolvedValue(apiTask({ title: "수정한 작업", status: "Done" }));
        const { result } = renderTaskActions();

        act(() => {
            result.current.openEditModal(initialTask);
            result.current.setEditForm({
                title: "수정한 작업",
                status: "Done",
                priority: "urgent",
                assignee: user.display_name,
                assigneeId: user.id,
                due: "",
                description: "수정한 설명",
            });
        });
        await act(async () => result.current.handleUpdateTask(submitEvent));

        expect(apiRequestMock).toHaveBeenCalledWith("/tasks/1", expect.objectContaining({ method: "PATCH" }));
        expect(result.current.tasks[0]).toMatchObject({ title: "수정한 작업", status: "Done" });
        expect(result.current.editingTask).toBeNull();
    });

    it("작업 삭제 후 목록과 선택 상태를 함께 정리한다", async () => {
        apiRequestMock.mockResolvedValue({ deleted: true });
        const { result } = renderTaskActions();

        act(() => result.current.setDeleteConfirmTask(initialTask));
        await act(async () => result.current.handleDeleteTask());

        expect(apiRequestMock).toHaveBeenCalledWith("/tasks/1", { method: "DELETE" });
        expect(result.current.tasks).toEqual([]);
        expect(result.current.selectedTaskId).toBeNull();
        expect(result.current.deleteConfirmTask).toBeNull();
    });

    it("작업 삭제가 실패하면 낙관적으로 제거한 작업을 복원한다", async () => {
        apiRequestMock.mockRejectedValue(new Error("서버 오류"));
        const { result } = renderTaskActions();

        act(() => result.current.setDeleteConfirmTask(initialTask));
        await act(async () => result.current.handleDeleteTask());

        expect(result.current.tasks).toEqual([initialTask]);
        expect(result.current.deleteError).toBe("작업을 삭제할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
    });

    it("드래그 상태 변경이 성공하면 서버 결과를 유지한다", async () => {
        apiRequestMock.mockResolvedValue(apiTask({ status: "In Progress" }));
        const { result } = renderTaskActions();

        await act(async () => result.current.handleTaskDrop(dropEvent(initialTask.id), "In Progress"));

        expect(apiRequestMock).toHaveBeenCalledWith("/tasks/1", expect.objectContaining({ method: "PATCH" }));
        expect(result.current.tasks[0].status).toBe("In Progress");
        expect(result.current.statusChangeError).toBeNull();
    });

    it("드래그 상태 변경이 실패하면 이전 상태로 롤백한다", async () => {
        apiRequestMock.mockRejectedValue(new Error("서버 오류"));
        const { result } = renderTaskActions();

        await act(async () => result.current.handleTaskDrop(dropEvent(initialTask.id), "Done" as TaskStatus));

        expect(result.current.tasks[0].status).toBe("Todo");
        expect(result.current.statusChangeError).toBe("작업 상태를 변경할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
    });

    it("키보드 상태 변경도 동일한 서버 갱신 로직을 사용한다", async () => {
        apiRequestMock.mockResolvedValue(apiTask({ status: "In Progress" }));
        const { result } = renderTaskActions();

        await act(async () => result.current.handleTaskStatusChange(initialTask, "In Progress"));

        expect(apiRequestMock).toHaveBeenCalledWith("/tasks/1", expect.objectContaining({ method: "PATCH" }));
        expect(JSON.parse(apiRequestMock.mock.calls[0][1].body as string)).toEqual({ status: "In Progress" });
        expect(result.current.tasks[0].status).toBe("In Progress");
    });

    it("키보드 상태 변경 실패 시 이전 상태로 롤백한다", async () => {
        apiRequestMock.mockRejectedValue(new Error("서버 오류"));
        const { result } = renderTaskActions();

        await act(async () => result.current.handleTaskStatusChange(initialTask, "Done"));

        expect(result.current.tasks[0].status).toBe("Todo");
        expect(result.current.statusChangeError).toBe("작업 상태를 변경할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
    });

    it("한 작업의 변경 실패가 다른 작업의 성공을 되돌리지 않는다", async () => {
        const second = { ...initialTask, id: 2 };
        let rejectFirst!: (error: Error) => void;
        apiRequestMock.mockImplementationOnce(() => new Promise((_, reject) => { rejectFirst = reject; }))
            .mockResolvedValueOnce(apiTask({ id: 2, status: "Done" }));
        const { result } = renderTaskActions([initialTask, second]);
        let first!: Promise<unknown>;
        act(() => { first = result.current.handleTaskStatusChange(initialTask, "Done"); });
        await act(async () => result.current.handleTaskStatusChange(initialTask, "In Progress"));
        expect(apiRequestMock).toHaveBeenCalledTimes(1);
        await act(async () => result.current.handleTaskStatusChange(second, "Done"));
        await act(async () => { rejectFirst(new Error("저장 실패")); await first; });
        expect(result.current.tasks.map((task) => task.status)).toEqual(["Todo", "Done"]);
    });
});
