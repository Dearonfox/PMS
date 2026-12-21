import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Project, Task } from "../types";
import ReportingView from "./ReportingView";

const projects: Project[] = [
    { id: 1, spaceId: 1, name: "웹", emoji: "🌐" },
    { id: 2, spaceId: 1, name: "API", emoji: "⚙️" },
];
const tasks: Task[] = [
    { id: 1, title: "완료 작업", projectId: 1, status: "Done", creatorId: 1, assigneeId: 2, assignee: "민지", createdAt: "2026-12-20T10:00:00" },
    { id: 2, title: "이전 작업", projectId: 2, status: "Todo", creatorId: 1, assigneeId: 3, assignee: "준호", createdAt: "2026-11-30T10:00:00" },
    { id: 3, title: "진행 작업", projectId: 1, status: "In Progress", creatorId: 1, createdAt: "2026-12-19T10:00:00" },
];

describe("ReportingView", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-12-21T12:00:00"));
    });

    afterEach(() => vi.useRealTimers());

    it("기간·담당자·프로젝트 필터로 통계를 다시 계산한다", () => {
        const { container } = render(<ReportingView isSearching={false} tasks={tasks} projects={projects} />);
        const kpis = container.querySelector(".reportKpis") as HTMLElement;
        expect(within(kpis).getByText("3")).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("생성 기간"), { target: { value: "7" } });
        expect(screen.getByText("최근 7일 · 2개")).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("담당자별 통계"), { target: { value: "id:2" } });
        expect(screen.getByLabelText("완료율 100%")).toBeInTheDocument();
        expect(screen.getByText("최근 7일 · 1개")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "초기화" }));
        expect(screen.getByText("전체 기간 · 3개")).toBeInTheDocument();
    });

    it("담당자와 프로젝트 완료율을 나란히 표시한다", () => {
        render(<ReportingView isSearching tasks={tasks} projects={projects} />);

        expect(screen.getAllByText("민지")).toHaveLength(2);
        expect(screen.getByText("1/1 완료")).toBeInTheDocument();
        expect(screen.getByText("🌐 웹")).toBeInTheDocument();
        expect(screen.getByText("1/2 완료")).toBeInTheDocument();
    });
});
