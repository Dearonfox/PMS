import { useEffect, useRef, useState, type ChangeEvent } from "react";

import type { AuthUser } from "../../../App";
import { apiDownload, apiRequest } from "../../../api/client";
import { showToast } from "../../../lib/toast";
import type { Task, TaskAttachment } from "../types";

type Props = {
    task: Task;
    user: AuthUser | null;
    canWrite: boolean;
    canManage: boolean;
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const formatSize = (size: number) => size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / 1024 / 1024).toFixed(1)} MB`;

export default function TaskAttachments({ task, user, canWrite, canManage }: Props) {
    const [items, setItems] = useState<TaskAttachment[]>([]);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState<number | "upload" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        apiRequest<TaskAttachment[]>(`/tasks/${task.id}/attachments`, { signal: controller.signal })
            .then(setItems)
            .catch((requestError) => {
                if (!controller.signal.aborted) {
                    console.error(requestError);
                    setError("첨부 파일을 불러오지 못했습니다.");
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [task.id]);

    const upload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (file.size > MAX_FILE_SIZE) {
            showToast("파일은 10MB 이하만 업로드할 수 있습니다.", "error");
            return;
        }
        const formData = new FormData();
        formData.append("file", file);
        setBusyId("upload");
        try {
            const attachment = await apiRequest<TaskAttachment>(`/tasks/${task.id}/attachments`, {
                method: "POST",
                body: formData,
            });
            setItems((current) => [...current, attachment]);
            showToast("파일을 첨부했습니다.");
        } catch (requestError) {
            console.error(requestError);
            showToast("파일을 첨부하지 못했습니다. 형식과 크기를 확인해주세요.", "error");
        } finally {
            setBusyId(null);
        }
    };

    const download = async (attachment: TaskAttachment) => {
        setBusyId(attachment.id);
        try {
            const { blob, filename } = await apiDownload(`/tasks/attachments/${attachment.id}/download`);
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = filename || attachment.original_name;
            anchor.click();
            URL.revokeObjectURL(url);
        } catch (requestError) {
            console.error(requestError);
            showToast("파일을 다운로드하지 못했습니다.", "error");
        } finally {
            setBusyId(null);
        }
    };

    const remove = async (attachment: TaskAttachment) => {
        if (!window.confirm(`'${attachment.original_name}' 파일을 삭제할까요?`)) return;
        setBusyId(attachment.id);
        try {
            await apiRequest(`/tasks/attachments/${attachment.id}`, { method: "DELETE" });
            setItems((current) => current.filter((item) => item.id !== attachment.id));
            showToast("첨부 파일을 삭제했습니다.");
        } catch (requestError) {
            console.error(requestError);
            showToast("첨부 파일을 삭제하지 못했습니다.", "error");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <section className="detailSection attachmentSection">
            <div className="attachmentHeader">
                <div><h3>첨부 파일</h3><span>{items.length}개</span></div>
                {canWrite ? (
                    <>
                        <input
                            ref={inputRef}
                            className="srOnly"
                            type="file"
                            aria-label="첨부 파일 선택"
                            accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.docx,.xlsx"
                            onChange={(event) => void upload(event)}
                        />
                        <button type="button" onClick={() => inputRef.current?.click()} disabled={busyId === "upload"}>
                            {busyId === "upload" ? "업로드 중..." : "파일 추가"}
                        </button>
                    </>
                ) : null}
            </div>
            <p className="attachmentHint">이미지, PDF, TXT, DOCX, XLSX · 파일당 최대 10MB</p>
            {loading ? <div className="timelineStatus" role="status">첨부 파일을 불러오는 중...</div> : null}
            {error ? <div className="errorBanner">{error}</div> : null}
            {!loading && !error && !items.length ? <div className="timelineStatus">첨부된 파일이 없습니다.</div> : null}
            <div className="attachmentList">
                {items.map((attachment) => {
                    const canDelete = canManage || user?.id === attachment.uploader.id;
                    return (
                        <article className="attachmentItem" key={attachment.id}>
                            <span className="attachmentIcon" aria-hidden="true">↗</span>
                            <div>
                                <strong>{attachment.original_name}</strong>
                                <span>{formatSize(attachment.size)} · {attachment.uploader.display_name}</span>
                            </div>
                            <div className="attachmentActions">
                                <button type="button" onClick={() => void download(attachment)} disabled={busyId === attachment.id}>다운로드</button>
                                {canDelete ? <button type="button" onClick={() => void remove(attachment)} disabled={busyId === attachment.id}>삭제</button> : null}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
