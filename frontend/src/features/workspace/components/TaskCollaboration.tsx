import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { AuthUser } from "../../../App";
import { apiRequest } from "../../../api/client";
import { showToast } from "../../../lib/toast";
import { priorityLabels } from "../constants";
import type { SpaceMember, Task, TaskActivity, TaskComment, TaskCommentPage, TaskTimeline } from "../types";

type Props = {
    task: Task;
    user: AuthUser | null;
    canWrite: boolean;
    members?: SpaceMember[];
};

const fieldLabels: Record<string, string> = {
    title: "제목",
    status: "상태",
    priority: "우선순위",
    assignee: "담당자",
    due: "마감일",
};

const formatTime = (value: string) => new Intl.DateTimeFormat("ko-KR", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

const activityMessage = (activity: TaskActivity) => {
    if (activity.action === "created") return "작업을 만들었습니다.";
    const field = fieldLabels[activity.field ?? ""] ?? activity.field ?? "작업";
    const displayValue = (value: string | null | undefined) => activity.field === "priority" && value && value in priorityLabels
        ? priorityLabels[value as keyof typeof priorityLabels]
        : value || "없음";
    const before = displayValue(activity.old_value);
    const after = displayValue(activity.new_value);
    return `${field}을(를) ${before} → ${after}(으)로 변경했습니다.`;
};

export default function TaskCollaboration({ task, user, canWrite, members = [] }: Props) {
    const [timeline, setTimeline] = useState<TaskTimeline>({ comments: [], activities: [], comment_next_cursor: null });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [content, setContent] = useState("");
    const [busy, setBusy] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editingContent, setEditingContent] = useState("");
    const [loadingOlder, setLoadingOlder] = useState(false);

    const refreshKey = `${task.id}:${task.title}:${task.status}:${task.assignee ?? ""}:${task.due ?? ""}`;
    const mentionMatch = content.match(/(?:^|\s)@([^\s@]*)$/);
    const mentionQuery = mentionMatch?.[1].toLocaleLowerCase("ko") ?? null;
    const mentionSuggestions = mentionQuery === null ? [] : members
        .filter((member) => member.userId !== user?.id)
        .filter((member) =>
            member.displayName.toLocaleLowerCase("ko").includes(mentionQuery)
            || member.email.toLowerCase().includes(mentionQuery),
        )
        .slice(0, 5);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        apiRequest<TaskTimeline>(`/tasks/${task.id}/timeline`, { signal: controller.signal })
            .then(setTimeline)
            .catch((requestError) => {
                if (!controller.signal.aborted) {
                    console.error(requestError);
                    setError("댓글과 활동 기록을 불러오지 못했습니다.");
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [task.id, refreshKey]);

    const items = useMemo(() => [
        ...timeline.activities.map((item) => ({ kind: "activity" as const, item, at: item.created_at })),
        ...timeline.comments.map((item) => ({ kind: "comment" as const, item, at: item.created_at })),
    ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()), [timeline]);

    const submitComment = async (event: FormEvent) => {
        event.preventDefault();
        if (!content.trim() || busy) return;
        setBusy(true);
        try {
            const comment = await apiRequest<TaskComment>(`/tasks/${task.id}/comments`, {
                method: "POST", body: JSON.stringify({ content: content.trim() }),
            });
            setTimeline((current) => ({ ...current, comments: [...current.comments, comment] }));
            setContent("");
            showToast("댓글을 작성했습니다.");
        } catch (requestError) {
            console.error(requestError);
            showToast("댓글을 작성하지 못했습니다.", "error");
        } finally { setBusy(false); }
    };

    const loadOlderComments = async () => {
        const cursor = timeline.comment_next_cursor;
        if (!cursor || loadingOlder) return;
        setLoadingOlder(true);
        try {
            const page = await apiRequest<TaskCommentPage>(`/tasks/${task.id}/comments?limit=20&before_id=${cursor}`);
            setTimeline((current) => {
                const knownIds = new Set(current.comments.map((comment) => comment.id));
                return {
                    ...current,
                    comments: [...page.items.filter((comment) => !knownIds.has(comment.id)), ...current.comments],
                    comment_next_cursor: page.next_cursor ?? null,
                };
            });
        } catch (requestError) {
            console.error(requestError);
            showToast("이전 댓글을 불러오지 못했습니다.", "error");
        } finally {
            setLoadingOlder(false);
        }
    };

    const insertMention = (member: SpaceMember) => {
        const mentionStart = content.lastIndexOf("@");
        if (mentionStart < 0) return;
        setContent(`${content.slice(0, mentionStart)}@${member.displayName} `);
    };

    const saveComment = async (commentId: number) => {
        if (!editingContent.trim() || busy) return;
        setBusy(true);
        try {
            const updated = await apiRequest<TaskComment>(`/tasks/comments/${commentId}`, {
                method: "PUT", body: JSON.stringify({ content: editingContent.trim() }),
            });
            setTimeline((current) => ({
                ...current,
                comments: current.comments.map((comment) => comment.id === commentId ? updated : comment),
            }));
            setEditingId(null);
            showToast("댓글을 수정했습니다.");
        } catch (requestError) {
            console.error(requestError);
            showToast("댓글을 수정하지 못했습니다.", "error");
        } finally { setBusy(false); }
    };

    const deleteComment = async (commentId: number) => {
        if (busy || !window.confirm("이 댓글을 삭제할까요?")) return;
        setBusy(true);
        try {
            await apiRequest(`/tasks/comments/${commentId}`, { method: "DELETE" });
            setTimeline((current) => ({
                ...current, comments: current.comments.filter((comment) => comment.id !== commentId),
            }));
            showToast("댓글을 삭제했습니다.");
        } catch (requestError) {
            console.error(requestError);
            showToast("댓글을 삭제하지 못했습니다.", "error");
        } finally { setBusy(false); }
    };

    return (
        <section className="detailSection collaborationSection">
            <h3>댓글 및 활동</h3>
            {loading ? <div className="timelineStatus" role="status">기록을 불러오는 중...</div> : null}
            {error ? <div className="errorBanner">{error}</div> : null}
            {!loading && !error && !items.length ? <div className="timelineStatus">아직 활동 기록이 없습니다.</div> : null}
            {!loading && !error && timeline.comment_next_cursor ? (
                <button className="loadOlderComments" type="button" onClick={() => void loadOlderComments()} disabled={loadingOlder}>
                    {loadingOlder ? "이전 댓글 불러오는 중..." : "이전 댓글 불러오기"}
                </button>
            ) : null}
            <div className="taskTimeline">
                {items.map(({ kind, item }) => kind === "activity" ? (
                    <article className="timelineItem activityItem" key={`activity-${item.id}`}>
                        <div className="timelineAvatar" aria-hidden="true">{item.actor.display_name.slice(0, 1).toUpperCase()}</div>
                        <div><div className="timelineMeta"><strong>{item.actor.display_name}</strong><time>{formatTime(item.created_at)}</time></div><p>{activityMessage(item)}</p></div>
                    </article>
                ) : (
                    <article className="timelineItem commentItem" key={`comment-${item.id}`}>
                        <div className="timelineAvatar" aria-hidden="true">{item.author.display_name.slice(0, 1).toUpperCase()}</div>
                        <div className="timelineContent">
                            <div className="timelineMeta"><strong>{item.author.display_name}</strong><time>{formatTime(item.created_at)}</time></div>
                            {editingId === item.id ? (
                                <div className="commentEdit"><textarea value={editingContent} onChange={(event) => setEditingContent(event.target.value)} maxLength={2000} /><div><button type="button" onClick={() => void saveComment(item.id)} disabled={busy}>저장</button><button type="button" onClick={() => setEditingId(null)} disabled={busy}>취소</button></div></div>
                            ) : <p>{item.content}</p>}
                            {user?.id === item.author.id && editingId !== item.id ? (
                                <div className="commentActions"><button type="button" onClick={() => { setEditingId(item.id); setEditingContent(item.content); }}>수정</button><button type="button" onClick={() => void deleteComment(item.id)}>삭제</button></div>
                            ) : null}
                        </div>
                    </article>
                ))}
            </div>
            {canWrite ? (
                <form className="commentComposer" onSubmit={submitComment}>
                    <label htmlFor="task-comment">댓글 작성</label>
                    <textarea id="task-comment" value={content} onChange={(event) => setContent(event.target.value)} placeholder="진행 상황이나 의견을 남겨보세요." maxLength={2000} disabled={busy} />
                    {mentionSuggestions.length ? (
                        <div className="mentionSuggestions" aria-label="멘션할 멤버">
                            {mentionSuggestions.map((member) => (
                                <button key={member.userId} type="button" onClick={() => insertMention(member)}>
                                    <strong>@{member.displayName}</strong><span>{member.email}</span>
                                </button>
                            ))}
                        </div>
                    ) : null}
                    <button className="primaryBtn" type="submit" disabled={busy || !content.trim()}>{busy ? "처리 중..." : "댓글 등록"}</button>
                </form>
            ) : <div className="timelineStatus">읽기 권한으로 참여 중입니다.</div>}
        </section>
    );
}
