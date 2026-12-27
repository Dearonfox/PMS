import { priorityLabels, statusLabels } from "./constants";
import type { Project, Task } from "./types";

function quoteCell(value: string | number) {
    const raw = String(value);
    // Keep user-entered values from being interpreted as spreadsheet formulas.
    const safe = /^\s*[=+@-]|^[\t\r\n]/u.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
}

export function buildReportCsv(tasks: Task[], projects: Project[]) {
    const names = new Map(projects.map((project) => [project.id, project.name]));
    const rows = [["작업 ID", "제목", "프로젝트", "상태", "우선순위", "담당자", "마감일", "생성 시각"]];
    for (const task of tasks) {
        rows.push([
            String(task.id), task.title, names.get(task.projectId) ?? "",
            statusLabels[task.status], priorityLabels[task.priority ?? "normal"],
            task.assignee ?? "", task.due ?? "", task.createdAt ?? "",
        ]);
    }
    return "\uFEFF" + rows.map((row) => row.map(quoteCell).join(",")).join("\r\n") + "\r\n";
}
