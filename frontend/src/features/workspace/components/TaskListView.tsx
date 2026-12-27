import { priorityLabels, statusLabels } from "../constants";
import type { Task } from "../types";

type Props = { tasks: Task[]; onOpenTask: (task: Task) => void };

export default function TaskListView({ tasks, onOpenTask }: Props) {
    return (
        <div className="taskListScroll">
            <table className="taskListTable" aria-label="프로젝트 작업 목록">
                <thead><tr>
                    <th scope="col">작업</th>
                    <th scope="col">상태</th>
                    <th scope="col">우선순위</th>
                    <th scope="col">담당자</th>
                    <th scope="col">마감일</th>
                </tr></thead>
                <tbody>
                    {tasks.map((task) => (
                        <tr key={task.id}>
                            <th scope="row"><button type="button" onClick={() => onOpenTask(task)}>{task.title}</button></th>
                            <td>{statusLabels[task.status]}</td>
                            <td><span className={`priorityBadge priority-${task.priority ?? "normal"}`}>{priorityLabels[task.priority ?? "normal"]}</span></td>
                            <td>{task.assignee || "미배정"}</td>
                            <td>{task.due || "없음"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
