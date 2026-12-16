import { useEffect, useState, type FormEvent } from "react";

import { apiRequest } from "../../../api/client";
import { showToast } from "../../../lib/toast";
import type { Task, TaskChecklistItem } from "../types";

type Props = { task: Task; canWrite: boolean };

export default function TaskChecklist({ task, canWrite }: Props) {
    const [items, setItems] = useState<TaskChecklistItem[]>([]);
    const [title, setTitle] = useState("");
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState<number | "create" | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        apiRequest<TaskChecklistItem[]>(`/tasks/${task.id}/checklist`, { signal: controller.signal })
            .then(setItems)
            .catch((requestError) => {
                if (!controller.signal.aborted) {
                    console.error(requestError);
                    setError("체크리스트를 불러오지 못했습니다.");
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [task.id]);

    const completedCount = items.filter((item) => item.is_completed).length;
    const progress = items.length ? Math.round((completedCount / items.length) * 100) : 0;

    const createItem = async (event: FormEvent) => {
        event.preventDefault();
        if (!title.trim()) return;
        setBusyId("create");
        try {
            const item = await apiRequest<TaskChecklistItem>(`/tasks/${task.id}/checklist`, {
                method: "POST",
                body: JSON.stringify({ title: title.trim() }),
            });
            setItems((current) => [...current, item]);
            setTitle("");
        } catch (requestError) {
            console.error(requestError);
            showToast("체크리스트 항목을 추가하지 못했습니다.", "error");
        } finally {
            setBusyId(null);
        }
    };

    const toggleItem = async (item: TaskChecklistItem) => {
        const next = !item.is_completed;
        setBusyId(item.id);
        setItems((current) => current.map((value) => value.id === item.id ? { ...value, is_completed: next } : value));
        try {
            const updated = await apiRequest<TaskChecklistItem>(`/tasks/checklist/${item.id}`, {
                method: "PATCH",
                body: JSON.stringify({ is_completed: next }),
            });
            setItems((current) => current.map((value) => value.id === item.id ? updated : value));
        } catch (requestError) {
            console.error(requestError);
            setItems((current) => current.map((value) => value.id === item.id ? item : value));
            showToast("완료 상태를 변경하지 못했습니다.", "error");
        } finally {
            setBusyId(null);
        }
    };

    const removeItem = async (item: TaskChecklistItem) => {
        setBusyId(item.id);
        try {
            await apiRequest(`/tasks/checklist/${item.id}`, { method: "DELETE" });
            setItems((current) => current.filter((value) => value.id !== item.id));
        } catch (requestError) {
            console.error(requestError);
            showToast("체크리스트 항목을 삭제하지 못했습니다.", "error");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <section className="detailSection checklistSection">
            <div className="checklistHeader">
                <div><h3>체크리스트</h3><span>{completedCount}/{items.length}</span></div>
                <strong>{progress}%</strong>
            </div>
            <div className="checklistProgress" role="progressbar" aria-label="체크리스트 진행률" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${progress}%` }} />
            </div>
            {loading ? <div className="timelineStatus" role="status">체크리스트를 불러오는 중...</div> : null}
            {error ? <div className="errorBanner">{error}</div> : null}
            {!loading && !error && !items.length ? <div className="timelineStatus">아직 체크리스트 항목이 없습니다.</div> : null}
            <div className="checklistItems">
                {items.map((item) => (
                    <div className={`checklistItem${item.is_completed ? " checklistItemDone" : ""}`} key={item.id}>
                        <input
                            type="checkbox"
                            checked={item.is_completed}
                            aria-label={`${item.title} 완료`}
                            onChange={() => void toggleItem(item)}
                            disabled={!canWrite || busyId === item.id}
                        />
                        <span>{item.title}</span>
                        {canWrite ? <button type="button" aria-label={`${item.title} 삭제`} onClick={() => void removeItem(item)} disabled={busyId === item.id}>삭제</button> : null}
                    </div>
                ))}
            </div>
            {canWrite ? (
                <form className="checklistComposer" onSubmit={(event) => void createItem(event)}>
                    <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="새 항목 추가" maxLength={200} aria-label="새 체크리스트 항목" />
                    <button type="submit" disabled={!title.trim() || busyId === "create"}>{busyId === "create" ? "추가 중" : "추가"}</button>
                </form>
            ) : null}
        </section>
    );
}
