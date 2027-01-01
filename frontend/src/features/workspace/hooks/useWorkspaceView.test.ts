import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AuthUser } from "../../../App";
import type { SpaceMemberRole } from "../types";
import useWorkspaceView from "./useWorkspaceView";

const user: AuthUser = {
    id: 7,
    email: "member@example.com",
    display_name: "테스트 사용자",
    auth_provider: "local",
    provider_user_id: "7",
    is_active: true,
};

const baseParams = {
    spaces: [{ id: 1, name: "개발팀", creatorId: 99 }],
    projects: [{ id: 10, spaceId: 1, name: "PMS" }],
    tasks: [
        { id: 1, title: "내 작업", projectId: 10, status: "Todo" as const, assigneeId: 7, creatorId: 99 },
        { id: 2, title: "다른 작업", projectId: 10, status: "Done" as const, assigneeId: 8, creatorId: 99 },
    ],
    activeSpaceId: 1,
    activeProjectId: 10,
    selectedTaskId: null,
    viewMode: "home" as const,
    query: "",
    filters: { status: "all" as const, assignee: "all" as const, due: "all" as const, priority: "all" as const, sort: "default" as const },
    user,
    loading: false,
    loadError: null,
};

const renderForRole = (role: SpaceMemberRole) => renderHook(() => useWorkspaceView({
    ...baseParams,
    spaceMembers: [{
        spaceId: 1,
        userId: user.id,
        email: user.email,
        displayName: user.display_name,
        role,
    }],
}));

describe("워크스페이스 역할 권한", () => {
    it("관리자는 Space·프로젝트·작업을 모두 관리할 수 있다", () => {
        const { result } = renderForRole("admin");

        expect(result.current.canManageSpace).toBe(true);
        expect(result.current.canManageProjects).toBe(true);
        expect(result.current.canWriteTasks).toBe(true);
    });

    it("멤버는 작업만 수정할 수 있다", () => {
        const { result } = renderForRole("member");

        expect(result.current.canManageSpace).toBe(false);
        expect(result.current.canManageProjects).toBe(false);
        expect(result.current.canWriteTasks).toBe(true);
    });

    it("뷰어는 모든 쓰기 권한이 없다", () => {
        const { result } = renderForRole("viewer");

        expect(result.current.canManageSpace).toBe(false);
        expect(result.current.canManageProjects).toBe(false);
        expect(result.current.canWriteTasks).toBe(false);
    });

    it("멤버 정보가 아직 없어도 Space 생성자는 관리자로 판정한다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            spaces: [{ id: 1, name: "개발팀", creatorId: user.id }],
            spaceMembers: [],
        }));

        expect(result.current.currentSpaceRole).toBe("admin");
        expect(result.current.canManageSpace).toBe(true);
    });

    it("Space 생성자가 아니고 멤버십도 없으면 쓰기 권한을 부여하지 않는다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            spaceMembers: [],
        }));

        expect(result.current.currentSpaceRole).toBeNull();
        expect(result.current.currentSpaceRoleLabel).toBe("역할 확인 중");
        expect(result.current.canManageSpace).toBe(false);
        expect(result.current.canManageProjects).toBe(false);
        expect(result.current.canWriteTasks).toBe(false);
    });

    it("다른 Space의 관리자 멤버십으로 현재 Space 권한을 얻을 수 없다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            spaceMembers: [{
                spaceId: 2,
                userId: user.id,
                email: user.email,
                displayName: user.display_name,
                role: "admin",
            }],
        }));

        expect(result.current.currentSpaceRole).toBeNull();
        expect(result.current.canManageSpace).toBe(false);
        expect(result.current.canWriteTasks).toBe(false);
    });

    it("내 작업 화면에서는 담당자 ID가 현재 사용자와 같은 작업만 표시한다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            viewMode: "my-tasks",
            spaceMembers: [],
        }));

        expect(result.current.visibleTasks.map((task) => task.id)).toEqual([1]);
    });

    it("상태와 담당 조건을 함께 적용한다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            filters: { ...baseParams.filters, status: "Todo", assignee: "me" },
            spaceMembers: [],
        }));

        expect(result.current.visibleTasks.map((task) => task.id)).toEqual([1]);
        expect(result.current.isFiltering).toBe(true);
    });

    it("제목 정렬을 원본 배열 변경 없이 적용한다", () => {
        const tasks = [
            { id: 3, title: "나 작업", projectId: 10, status: "Todo" as const, creatorId: 99 },
            { id: 4, title: "가 작업", projectId: 10, status: "Todo" as const, creatorId: 99 },
        ];
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            tasks,
            filters: { ...baseParams.filters, sort: "title" },
            spaceMembers: [],
        }));

        expect(result.current.visibleTasks.map((task) => task.title)).toEqual(["가 작업", "나 작업"]);
        expect(tasks.map((task) => task.title)).toEqual(["나 작업", "가 작업"]);
    });

    it("우선순위를 필터링하고 긴급도순으로 정렬한다", () => {
        const priorityTasks = [
            { ...baseParams.tasks[0], id: 10, priority: "low" as const },
            { ...baseParams.tasks[1], id: 11, priority: "urgent" as const },
            { ...baseParams.tasks[0], id: 12, priority: "high" as const },
        ];
        const filtered = renderHook(() => useWorkspaceView({
            ...baseParams, tasks: priorityTasks, spaceMembers: [],
            filters: { ...baseParams.filters, priority: "urgent" as const },
        }));
        expect(filtered.result.current.visibleTasks.map((task) => task.id)).toEqual([11]);

        const sorted = renderHook(() => useWorkspaceView({
            ...baseParams, tasks: priorityTasks, spaceMembers: [],
            filters: { ...baseParams.filters, sort: "priority" as const },
        }));
        expect(sorted.result.current.visibleTasks.map((task) => task.id)).toEqual([11, 12, 10]);
    });

    it("캘린더 화면에서는 현재 Space의 모든 프로젝트 작업을 표시한다", () => {
        const { result } = renderHook(() => useWorkspaceView({
            ...baseParams,
            viewMode: "calendar",
            spaceMembers: [],
        }));

        expect(result.current.visibleTasks.map((task) => task.id)).toEqual([1, 2]);
    });
});
