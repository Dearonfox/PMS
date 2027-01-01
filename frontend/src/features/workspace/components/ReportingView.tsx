import { useMemo, useState } from "react";

import { statusLabels, taskStatuses } from "../constants";
import type { Project, Task } from "../types";
import { getDueState } from "../utils";
import { buildReportCsv } from "../reportCsv";

type Props = { isSearching: boolean; tasks: Task[]; projects: Project[] };
type Period = "all" | "7" | "30" | "90";

const periodLabels: Record<Period, string> = {
    all: "전체 기간", "7": "최근 7일", "30": "최근 30일", "90": "최근 90일",
};
const periods: Period[] = ["all", "7", "30", "90"];

const assigneeKey = (task: Task) => task.assigneeId != null
    ? `id:${task.assigneeId}`
    : task.assignee ? `name:${task.assignee}` : "unassigned";

export default function ReportingView({ isSearching, tasks, projects }: Props) {
    const [period, setPeriod] = useState<Period>("all");
    const [assignee, setAssignee] = useState("all");
    const [projectId, setProjectId] = useState("all");
    const [referenceTime] = useState(() => Date.now());

    const assigneeOptions = useMemo(() => {
        const values = new Map<string, string>();
        tasks.forEach((task) => values.set(assigneeKey(task), task.assignee || "담당자 없음"));
        return [...values].map(([value, label]) => ({ value, label }))
            .sort((first, second) => first.label.localeCompare(second.label, "ko"));
    }, [tasks]);

    const filteredTasks = useMemo(() => {
        const threshold = period === "all" ? null : referenceTime - Number(period) * 86_400_000;
        return tasks.filter((task) => {
            if (threshold !== null) {
                const created = task.createdAt ? new Date(task.createdAt).getTime() : Number.NaN;
                if (!Number.isFinite(created) || created < threshold) return false;
            }
            if (assignee !== "all" && assigneeKey(task) !== assignee) return false;
            if (projectId !== "all" && task.projectId !== Number(projectId)) return false;
            return true;
        });
    }, [assignee, period, projectId, referenceTime, tasks]);

    const totalCount = filteredTasks.length;
    const downloadCsv = () => {
        const blob = new Blob([buildReportCsv(filteredTasks, projects)], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "pms-report.csv";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const doneCount = filteredTasks.filter((task) => task.status === "Done").length;
    const todoCount = filteredTasks.filter((task) => task.status === "Todo").length;
    const inProgressCount = filteredTasks.filter((task) => task.status === "In Progress").length;
    const dueRiskCount = filteredTasks.filter((task) => ["overdue", "soon"].includes(getDueState(task))).length;
    const completionRate = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

    const projectReports = projects.map((project) => {
        const values = filteredTasks.filter((task) => task.projectId === project.id);
        const completed = values.filter((task) => task.status === "Done").length;
        return { ...project, count: values.length, completed, rate: values.length ? Math.round((completed / values.length) * 100) : 0 };
    }).filter((project) => project.count > 0).sort((a, b) => b.count - a.count || b.rate - a.rate);

    const assigneeReports = assigneeOptions.map((option) => {
        const values = filteredTasks.filter((task) => assigneeKey(task) === option.value);
        const completed = values.filter((task) => task.status === "Done").length;
        return { ...option, count: values.length, completed, rate: values.length ? Math.round((completed / values.length) * 100) : 0 };
    }).filter((item) => item.count > 0).sort((a, b) => b.count - a.count || b.rate - a.rate);

    return (
        <div className="reportLayout">
            <section className="reportHero">
                <div>
                    <span className="reportEyebrow">Analytics</span>
                    <h2>프로젝트 상세 통계</h2>
                    <p>{isSearching ? "상단 검색·필터 결과에 아래 통계 조건을 추가 적용합니다." : "기간, 담당자, 프로젝트 기준으로 작업 성과를 비교합니다."}</p>
                </div>
                <div className="completionRing" style={{ background: `conic-gradient(rgba(90, 169, 255, 0.90) ${completionRate}%, rgba(255, 255, 255, 0.08) 0)` }} aria-label={`완료율 ${completionRate}%`}>
                    <strong>{completionRate}%</strong><span>완료율</span>
                </div>
            </section>

            <section className="reportFilters" aria-label="통계 필터">
                <label>생성 기간<select aria-label="생성 기간" value={period} onChange={(event) => setPeriod(event.target.value as Period)}>{periods.map((value) => <option value={value} key={value}>{periodLabels[value]}</option>)}</select></label>
                <label>담당자<select aria-label="담당자별 통계" value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value="all">전체 담당자</option>{assigneeOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>
                <label>프로젝트<select aria-label="프로젝트별 통계" value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="all">전체 프로젝트</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label>
                <button type="button" onClick={() => { setPeriod("all"); setAssignee("all"); setProjectId("all"); }}>초기화</button>
                <button type="button" onClick={downloadCsv} disabled={!totalCount}>CSV 다운로드</button>
            </section>

            <section className="reportKpis">
                <div className="reportKpi"><span>전체 작업</span><strong>{totalCount}</strong></div>
                <div className="reportKpi"><span>할 일</span><strong>{todoCount}</strong></div>
                <div className="reportKpi"><span>진행 중</span><strong>{inProgressCount}</strong></div>
                <div className="reportKpi"><span>완료</span><strong>{doneCount}</strong></div>
                <div className="reportKpi warning"><span>마감 주의</span><strong>{dueRiskCount}</strong></div>
            </section>

            <section className="reportPanel">
                <div className="reportSectionHeader"><h3>상태별 작업 분포</h3><span>{periodLabels[period]} · {totalCount}개</span></div>
                <div className="statusBars">
                    {taskStatuses.map((status) => {
                        const count = filteredTasks.filter((task) => task.status === status).length;
                        const rate = totalCount ? Math.round((count / totalCount) * 100) : 0;
                        return <div className="statusBarRow" key={status}><div className="statusBarLabel"><strong>{statusLabels[status]}</strong><span>{count}개 · {rate}%</span></div><div className="statusBarTrack"><div className={`statusBarFill statusBarFill-${status.replaceAll(" ", "")}`} style={{ width: `${rate}%` }} /></div></div>;
                    })}
                </div>
            </section>

            <div className="reportBreakdownGrid">
                <BreakdownPanel title="담당자별 완료율" countLabel={`${assigneeReports.length}명`} items={assigneeReports} empty="집계할 담당자 작업이 없습니다." />
                <BreakdownPanel title="프로젝트별 완료율" countLabel={`${projectReports.length}개`} items={projectReports.map((item) => ({ ...item, value: String(item.id), label: `${item.emoji ?? "[ ]"} ${item.name}` }))} empty="집계할 프로젝트 작업이 없습니다." />
            </div>
        </div>
    );
}

type BreakdownItem = { value: string; label: string; count: number; completed: number; rate: number };

function BreakdownPanel({ title, countLabel, items, empty }: { title: string; countLabel: string; items: BreakdownItem[]; empty: string }) {
    return (
        <section className="reportPanel">
            <div className="reportSectionHeader"><h3>{title}</h3><span>{countLabel}</span></div>
            <div className="breakdownList">{items.map((item) => <div className="breakdownRow" key={item.value}><div><strong>{item.label}</strong><span>{item.completed}/{item.count} 완료</span></div><div className="statusBarTrack"><div className="statusBarFill" style={{ width: `${item.rate}%` }} /></div><b>{item.rate}%</b></div>)}</div>
            {!items.length ? <div className="emptyState">{empty}</div> : null}
        </section>
    );
}
