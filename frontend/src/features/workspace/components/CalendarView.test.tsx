import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "../types";
import { buildCalendarDays, dateKey } from "../calendarUtils";
import CalendarView from "./CalendarView";

const tasks: Task[] = [
    { id: 1, title: "캘린더 작업", projectId: 10, status: "In Progress", due: "2026-12-15", creatorId: 1 },
    { id: 2, title: "날짜 없는 작업", projectId: 10, status: "Todo", due: null, creatorId: 1 },
];

describe("CalendarView", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 13, 12));
    });

    afterEach(() => vi.useRealTimers());

    it("월간 6주 날짜와 마감 작업을 표시한다", () => {
        const onOpenTask = vi.fn();
        const { container } = render(
            <CalendarView tasks={tasks} getProjectName={() => "PMS"} onOpenTask={onOpenTask} />,
        );

        expect(screen.getByRole("heading", { name: "2026년 12월" })).toBeInTheDocument();
        expect(container.querySelectorAll(".calendarDay")).toHaveLength(42);
        expect(screen.getByText("마감일 없음 1개")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /캘린더 작업/ }));
        expect(onOpenTask).toHaveBeenCalledWith(tasks[0]);
    });

    it("이전·다음 달과 오늘로 이동한다", () => {
        render(<CalendarView tasks={[]} getProjectName={() => "PMS"} onOpenTask={vi.fn()} />);

        fireEvent.click(screen.getByRole("button", { name: "다음 달" }));
        expect(screen.getByRole("heading", { name: "2027년 1월" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "오늘" }));
        expect(screen.getByRole("heading", { name: "2026년 12월" })).toBeInTheDocument();
    });

    it("달력 시작일을 포함해 연속된 42일을 만든다", () => {
        const days = buildCalendarDays(new Date(2026, 11, 1));
        expect(days).toHaveLength(42);
        expect(dateKey(days[0])).toBe("2026-11-29");
        expect(dateKey(days[41])).toBe("2027-01-09");
    });
});
