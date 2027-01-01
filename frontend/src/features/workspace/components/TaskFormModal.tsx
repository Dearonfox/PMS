import type { FormEvent } from "react";

import { priorityLabels, statusLabels, taskPriorities, taskStatuses } from "../constants";
import type { SpaceMember, TaskForm, TaskPriority, TaskStatus } from "../types";
import AccessibleModal from "./AccessibleModal";

type Props = {
    mode: "create" | "edit";
    projectName?: string;
    form: TaskForm;
    error: string | null;
    busy: boolean;
    members: SpaceMember[];
    onChange: (form: TaskForm) => void;
    onClose: () => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export default function TaskFormModal({ mode, projectName, form, error, busy, members, onChange, onClose, onSubmit }: Props) {
    const isCreate = mode === "create";
    const update = <Key extends keyof TaskForm>(key: Key, value: TaskForm[Key]) => onChange({ ...form, [key]: value });

    return (
        <AccessibleModal className="createModal" labelledBy="task-modal-title" describedBy="task-modal-description" onClose={onClose}>
                <div className="modalHeader">
                    <div>
                        <h2 id="task-modal-title">{isCreate ? "작업 만들기" : "작업 수정"}</h2>
                        <p id="task-modal-description">{projectName ? `프로젝트: ${projectName}` : isCreate ? "프로젝트를 먼저 선택해주세요." : "프로젝트 작업"}</p>
                    </div>
                    <button className="modalCloseBtn" type="button" onClick={onClose}>닫기</button>
                </div>

                <form className="createForm" onSubmit={onSubmit}>
                    <label className="modalField">
                        <span>제목</span>
                        <input className="modalInput" value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="작업 제목을 입력하세요" disabled={busy} data-autofocus />
                    </label>

                    <div className="modalGrid">
                        <label className="modalField">
                            <span>상태</span>
                            <select className="modalInput" value={form.status} onChange={(event) => update("status", event.target.value as TaskStatus)} disabled={busy}>
                                {taskStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                            </select>
                        </label>

                        <label className="modalField">
                            <span>담당자</span>
                            <select className="modalInput" value={form.assigneeId ?? (form.assignee ? "legacy" : "")} disabled={busy}
                                onChange={(event) => {
                                    const member = members.find((item) => String(item.userId) === event.target.value);
                                    onChange({ ...form, assigneeId: member?.userId ?? null, assignee: member?.displayName ?? "" });
                                }}>
                                <option value="">미배정</option>
                                {form.assigneeId === null && form.assignee && <option value="legacy" disabled>{form.assignee} (기존 이름)</option>}
                                {form.assigneeId !== null && !members.some((member) => member.userId === form.assigneeId) &&
                                    <option value={form.assigneeId} disabled>{form.assignee || "기존 담당자"}</option>}
                                {members.map((member) => <option key={member.userId} value={member.userId}>{member.displayName} ({member.email})</option>)}
                            </select>
                        </label>

                        <label className="modalField">
                            <span>우선순위</span>
                            <select className="modalInput" value={form.priority} onChange={(event) => update("priority", event.target.value as TaskPriority)} disabled={busy}>
                                {taskPriorities.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
                            </select>
                        </label>
                    </div>

                    <label className="modalField">
                        <span>마감일</span>
                        <input className="modalInput" value={form.due} onChange={(event) => update("due", event.target.value)} placeholder="오늘, 내일, 2026-04-10" disabled={busy} />
                    </label>

                    <label className="modalField">
                        <span>설명</span>
                        <textarea className="modalTextarea" value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="작업 설명을 입력하세요" disabled={busy} />
                    </label>

                    {error ? <div className="errorBanner">{error}</div> : null}

                    <div className="modalActions">
                        <button className="ghostBtn" type="button" onClick={onClose} disabled={busy}>취소</button>
                        <button className="primaryBtn" type="submit" disabled={busy}>{busy ? (isCreate ? "생성 중..." : "저장 중...") : (isCreate ? "작업 만들기" : "변경사항 저장")}</button>
                    </div>
                </form>
        </AccessibleModal>
    );
}
