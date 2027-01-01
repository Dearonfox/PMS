import { useMemo, useState } from "react";

import { buildCalendarDays, dateKey } from "../calendarUtils";
import { statusLabels } from "../constants";
import type { Task } from "../types";
import { getDueState, parseDueDate } from "../utils";

type Props = {
    tasks: Task[];
    getProjectName: (projectId: number) => string;
    onOpenTask: (task: Task) => void;
};

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

export default function CalendarView({ tasks, getProjectName, onOpenTask }: Props) {
    const today = new Date();
    const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
    const days = useMemo(() => buildCalendarDays(month), [month]);
    const tasksByDate = useMemo(() => {
        const result = new Map<string, Task[]>();
        tasks.forEach((task) => {
            const dueDate = parseDueDate(task.due);
            if (!dueDate) return;
            const key = dateKey(dueDate);
            result.set(key, [...(result.get(key) ?? []), task]);
        });
        return result;
    }, [tasks]);
    const unscheduledCount = tasks.filter((task) => !parseDueDate(task.due)).length;
    const moveMonth = (offset: number) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
    const goToday = () => setMonth(new Date(today.getFullYear(), today.getMonth(), 1));

    return (
        <section className="calendarView" aria-label="작업 캘린더">
            <header className="calendarToolbar">
                <div>
                    <span className="calendarEyebrow">Schedule</span>
                    <h2>{month.getFullYear()}년 {month.getMonth() + 1}월</h2>
                    <p>마감일이 등록된 작업을 월간 일정으로 확인합니다.</p>
                </div>
                <div className="calendarControls">
                    <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</button>
                    <button type="button" onClick={goToday}>오늘</button>
                    <button type="button" onClick={() => moveMonth(1)} aria-label="다음 달">›</button>
                </div>
            </header>

            <div className="calendarSummary">
                <span>표시 작업 {tasks.length - unscheduledCount}개</span>
                {unscheduledCount > 0 ? <span>마감일 없음 {unscheduledCount}개</span> : null}
            </div>

            <div className="calendarScroller">
                <div className="calendarCanvas">
                    <div className="calendarWeekdays" aria-hidden="true">
                        {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
                    </div>
                    <div className="calendarGrid">
                    {days.map((day) => {
                    const key = dateKey(day);
                    const dayTasks = tasksByDate.get(key) ?? [];
                    const isCurrentMonth = day.getMonth() === month.getMonth();
                    const isToday = key === dateKey(today);
                    return (
                        <div
                            className={`calendarDay ${isCurrentMonth ? "" : "calendarDayMuted"} ${isToday ? "calendarDayToday" : ""}`}
                            key={key}
                            aria-label={`${day.getFullYear()}년 ${day.getMonth() + 1}월 ${day.getDate()}일, 작업 ${dayTasks.length}개`}
                        >
                            <time dateTime={key}>{day.getDate()}</time>
                            <div className="calendarTasks">
                                {dayTasks.slice(0, 3).map((task) => (
                                    <button
                                        className={`calendarTask calendarTask-${task.status.replaceAll(" ", "")} due-${getDueState(task)}`}
                                        key={task.id}
                                        type="button"
                                        title={`${getProjectName(task.projectId)} · ${statusLabels[task.status]} · ${task.title}`}
                                        onClick={() => onOpenTask(task)}
                                    >
                                        <span>{task.title}</span>
                                        <small>{getProjectName(task.projectId)}</small>
                                    </button>
                                ))}
                                {dayTasks.length > 3 ? <span className="calendarMore">+{dayTasks.length - 3}개</span> : null}
                            </div>
                        </div>
                    );
                    })}
                    </div>
                </div>
            </div>
        </section>
    );
}
