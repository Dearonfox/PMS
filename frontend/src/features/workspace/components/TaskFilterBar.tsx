import type { TaskFilters } from "../types";

type Props = {
    filters: TaskFilters;
    activeCount: number;
    onChange: (filters: TaskFilters) => void;
    onReset: () => void;
};

export default function TaskFilterBar({ filters, activeCount, onChange, onReset }: Props) {
    const update = <Key extends keyof TaskFilters>(key: Key, value: TaskFilters[Key]) => onChange({ ...filters, [key]: value });

    return (
        <div className="taskFilterBar" aria-label="작업 필터와 정렬">
            <label>
                <span>상태</span>
                <select value={filters.status} onChange={(event) => update("status", event.target.value as TaskFilters["status"])}>
                    <option value="all">전체</option>
                    <option value="Todo">할 일</option>
                    <option value="In Progress">진행 중</option>
                    <option value="Done">완료</option>
                </select>
            </label>
            <label>
                <span>담당</span>
                <select value={filters.assignee} onChange={(event) => update("assignee", event.target.value as TaskFilters["assignee"])}>
                    <option value="all">전체</option>
                    <option value="me">내 작업</option>
                    <option value="assigned">배정됨</option>
                    <option value="unassigned">미배정</option>
                </select>
            </label>
            <label>
                <span>마감</span>
                <select value={filters.due} onChange={(event) => update("due", event.target.value as TaskFilters["due"])}>
                    <option value="all">전체</option>
                    <option value="overdue">지연</option>
                    <option value="soon">임박</option>
                    <option value="later">여유</option>
                    <option value="none">없음</option>
                </select>
            </label>
            <label>
                <span>우선순위</span>
                <select value={filters.priority} onChange={(event) => update("priority", event.target.value as TaskFilters["priority"])}>
                    <option value="all">전체</option>
                    <option value="urgent">긴급</option>
                    <option value="high">높음</option>
                    <option value="normal">보통</option>
                    <option value="low">낮음</option>
                </select>
            </label>
            <label>
                <span>정렬</span>
                <select value={filters.sort} onChange={(event) => update("sort", event.target.value as TaskFilters["sort"])}>
                    <option value="default">보드 순서</option>
                    <option value="newest">최신 생성</option>
                    <option value="title">제목</option>
                    <option value="due">마감일</option>
                    <option value="priority">우선순위</option>
                </select>
            </label>
            {activeCount > 0 ? <button className="filterResetBtn" type="button" onClick={onReset}>조건 초기화 <span>{activeCount}</span></button> : null}
        </div>
    );
}
