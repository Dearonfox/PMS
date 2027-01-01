import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Task } from "../types";
import { expect, it, vi } from "vitest";
import TaskListView from "./TaskListView";

it("목록 헤더로 정렬을 선택하고 다시 눌러 기본 순서로 돌아간다", () => {
    const onSortChange = vi.fn();
    const props = { tasks: [], onSortChange, onOpenTask: vi.fn() };
    const { rerender } = render(<TaskListView {...props} sort="default" />);

    fireEvent.click(screen.getByRole("button", { name: "마감일" }));
    expect(onSortChange).toHaveBeenLastCalledWith("due");

    rerender(<TaskListView {...props} sort="due" />);
    expect(screen.getByRole("columnheader", { name: "마감일" })).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(screen.getByRole("button", { name: "마감일" }));
    expect(onSortChange).toHaveBeenLastCalledWith("default");
});

it("쓰기 권한이 있을 때만 목록에서 상태 변경을 요청한다", async () => {
    const task: Task = { id: 1, projectId: 2, creatorId: 3, title: "릴리스", status: "Todo" };
    const props = { tasks: [task], sort: "default" as const, onSortChange: vi.fn(), onOpenTask: vi.fn() };
    const { rerender } = render(<TaskListView {...props} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    const onStatusChange = vi.fn().mockResolvedValue(undefined);
    rerender(<TaskListView {...props} onStatusChange={onStatusChange} />);
    const select = screen.getByRole("combobox", { name: "릴리스 상태" });
    fireEvent.change(select, { target: { value: "Done" } });
    expect(onStatusChange).toHaveBeenCalledWith(task, "Done");
    await waitFor(() => expect(select).toBeEnabled());
});

it("수정 권한이 있을 때 목록에서 선택한 작업의 수정 폼을 요청한다", () => {
    const task: Task = { id: 1, projectId: 2, creatorId: 3, title: "릴리스", status: "Todo" };
    const props = { tasks: [task], sort: "default" as const, onSortChange: vi.fn(), onOpenTask: vi.fn() };
    const onEditTask = vi.fn();
    const { rerender } = render(<TaskListView {...props} />);
    expect(screen.queryByRole("button", { name: "릴리스 수정" })).not.toBeInTheDocument();

    rerender(<TaskListView {...props} onEditTask={onEditTask} />);
    fireEvent.click(screen.getByRole("button", { name: "릴리스 수정" }));
    expect(onEditTask).toHaveBeenCalledWith(task);
    expect(props.onOpenTask).not.toHaveBeenCalled();
});
