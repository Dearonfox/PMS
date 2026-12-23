import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import TaskFilterBar from "./TaskFilterBar";

const filters = { status: "all" as const, assignee: "all" as const, due: "all" as const, priority: "all" as const, sort: "default" as const };

describe("TaskFilterBar", () => {
    it("선택한 상태 필터를 상위 컴포넌트에 전달한다", () => {
        const onChange = vi.fn();
        render(<TaskFilterBar filters={filters} activeCount={0} onChange={onChange} onReset={vi.fn()} />);

        fireEvent.change(screen.getByLabelText("상태"), { target: { value: "In Progress" } });

        expect(onChange).toHaveBeenCalledWith({ ...filters, status: "In Progress" });
    });

    it("활성 조건 수와 초기화 동작을 표시한다", () => {
        const onReset = vi.fn();
        render(<TaskFilterBar filters={{ ...filters, due: "overdue" }} activeCount={2} onChange={vi.fn()} onReset={onReset} />);

        fireEvent.click(screen.getByRole("button", { name: /조건 초기화/ }));

        expect(screen.getByText("2")).toBeInTheDocument();
        expect(onReset).toHaveBeenCalledOnce();
    });

    it("우선순위를 필터링한다", () => {
        const onChange = vi.fn();
        render(<TaskFilterBar filters={filters} activeCount={0} onChange={onChange} onReset={vi.fn()} />);

        fireEvent.change(screen.getByLabelText("우선순위"), { target: { value: "urgent" } });

        expect(onChange).toHaveBeenCalledWith({ ...filters, priority: "urgent" });
    });
});
