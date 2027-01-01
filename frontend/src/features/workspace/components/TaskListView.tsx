import { useState } from "react";
import { priorityLabels, statusLabels, taskStatuses } from "../constants";
import type { Task, TaskSort, TaskStatus } from "../types";

type Props = {
    tasks: Task[];
    sort: TaskSort;
    onSortChange: (sort: TaskSort) => void;
    onOpenTask: (task: Task) => void;
    onEditTask?: (task: Task) => void;
    onStatusChange?: (task: Task, status: TaskStatus) => Promise<unknown>;
};

export default function TaskListView({ tasks, sort, onSortChange, onOpenTask, onEditTask, onStatusChange }: Props) {
    const [pendingTaskId, setPendingTaskId] = useState<number | null>(null);
    const changeStatus = async (task: Task, status: TaskStatus) => {
        if (!onStatusChange || pendingTaskId !== null) return;
        setPendingTaskId(task.id);
        try {
            await onStatusChange(task, status);
        } finally {
            setPendingTaskId(null);
        }
    };
    const sortableHeader = (label: string, column: "title" | "priority" | "due") => {
        const active = sort === column;
        const direction = column === "priority" ? "descending" : "ascending";
        return (
            <th scope="col" aria-sort={active ? direction : undefined}>
                <button type="button" onClick={() => onSortChange(active ? "default" : column)}>
                    {label} <span aria-hidden="true">{active ? (direction === "ascending" ? "↑" : "↓") : "↕"}</span>
                </button>
            </th>
        );
    };

    return (
        <div className="taskListScroll">
            <table className="taskListTable" aria-label="프로젝트 작업 목록">
                <thead><tr>
                    {sortableHeader("작업", "title")}
                    <th scope="col">상태</th>
                    {sortableHeader("우선순위", "priority")}
                    <th scope="col">담당자</th>
                    {sortableHeader("마감일", "due")}
                    {onEditTask && <th scope="col">관리</th>}
                </tr></thead>
                <tbody>
                    {tasks.map((task) => (
                        <tr key={task.id}>
                            <th scope="row"><button type="button" onClick={() => onOpenTask(task)}>{task.title}</button></th>
                            <td>
                                {onStatusChange ? (
                                    <select
                                        aria-label={`${task.title} 상태`}
                                        value={task.status}
                                        disabled={pendingTaskId !== null}
                                        onChange={(event) => void changeStatus(task, event.target.value as TaskStatus)}
                                    >
                                        {taskStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                                    </select>
                                ) : statusLabels[task.status]}
                            </td>
                            <td><span className={`priorityBadge priority-${task.priority ?? "normal"}`}>{priorityLabels[task.priority ?? "normal"]}</span></td>
                            <td>{task.assignee || "미배정"}</td>
                            <td>{task.due || "없음"}</td>
                            {onEditTask && (
                                <td>
                                    <button
                                        type="button"
                                        aria-label={`${task.title} 수정`}
                                        disabled={pendingTaskId !== null}
                                        onClick={() => onEditTask(task)}
                                    >
                                        수정
                                    </button>
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
