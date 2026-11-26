import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Task } from "./types";
import { getDueState, parseDueDate } from "./utils";

const task = (due: string | null, status: Task["status"] = "Todo"): Task => ({
    id: 1,
    title: "테스트 작업",
    projectId: 1,
    status,
    due,
    creatorId: 1,
});

describe("마감 상태 계산", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 10, 26, 12));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("오늘과 내일 표현을 날짜로 변환한다", () => {
        expect(parseDueDate("오늘")).toEqual(new Date(2026, 10, 26));
        expect(parseDueDate("tomorrow")).toEqual(new Date(2026, 10, 27));
    });

    it("유효하지 않거나 비어 있는 마감일은 없음으로 처리한다", () => {
        expect(getDueState(task(null))).toBe("none");
        expect(getDueState(task("날짜 아님"))).toBe("none");
    });

    it("완료되지 않은 지난 작업은 지연으로 분류한다", () => {
        expect(getDueState(task("2026-11-25"))).toBe("overdue");
    });

    it("3일 이내의 미완료 작업은 임박으로 분류한다", () => {
        expect(getDueState(task("2026-11-29"))).toBe("soon");
    });

    it("4일 이상 남은 작업은 예정으로 분류한다", () => {
        expect(getDueState(task("2026-11-30"))).toBe("later");
    });

    it("완료한 작업은 과거 마감일이어도 지연으로 표시하지 않는다", () => {
        expect(getDueState(task("2026-11-20", "Done"))).toBe("later");
    });
});
