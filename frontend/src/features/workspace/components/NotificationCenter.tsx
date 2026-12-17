import { useCallback, useEffect, useRef, useState } from "react";

import type { AuthUser } from "../../../App";
import { apiEventStream, apiRequest } from "../../../api/client";
import { showToast } from "../../../lib/toast";
import type { Notification, NotificationPage } from "../types";

type Props = {
    user: AuthUser | null;
    onOpenTask: (notification: Notification) => void;
};

const formatTime = (value: string) => new Intl.DateTimeFormat("ko-KR", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

export default function NotificationCenter({ user, onOpenTask }: Props) {
    const [items, setItems] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [streamReady, setStreamReady] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    const loadNotifications = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        setError(null);
        try {
            const page = await apiRequest<NotificationPage>("/notifications");
            setItems(page.items);
            setUnreadCount(page.unread_count);
        } catch (requestError) {
            console.error(requestError);
            setError("알림을 불러오지 못했습니다.");
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (!user) {
            setItems([]);
            setUnreadCount(0);
            setOpen(false);
            setStreamReady(false);
            return;
        }
        setStreamReady(false);
        void loadNotifications().finally(() => setStreamReady(true));
    }, [loadNotifications, user]);

    useEffect(() => {
        if (!user || !streamReady) return;
        const controller = new AbortController();
        let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

        const connect = async () => {
            try {
                await apiEventStream<NotificationPage>("/notifications/stream", {
                    signal: controller.signal,
                    onEvent: (page) => {
                        setItems(page.items);
                        setUnreadCount(page.unread_count);
                        setError(null);
                    },
                });
            } catch (streamError) {
                if (controller.signal.aborted) return;
                console.error(streamError);
            }
            if (!controller.signal.aborted) reconnectTimer = setTimeout(() => void connect(), 3000);
        };

        void connect();
        return () => {
            controller.abort();
            if (reconnectTimer) clearTimeout(reconnectTimer);
        };
    }, [streamReady, user]);

    useEffect(() => {
        if (!open) return;
        const closeOnOutside = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", closeOnOutside);
        return () => document.removeEventListener("mousedown", closeOnOutside);
    }, [open]);

    if (!user) return null;

    const openNotification = async (item: Notification) => {
        if (!item.read_at) {
            try {
                const updated = await apiRequest<Notification>(`/notifications/${item.id}/read`, { method: "PATCH" });
                setItems((current) => current.map((notification) => notification.id === item.id ? updated : notification));
                setUnreadCount((current) => Math.max(0, current - 1));
            } catch (requestError) {
                console.error(requestError);
                showToast("알림을 읽음 처리하지 못했습니다.", "error");
            }
        }
        onOpenTask(item);
        setOpen(false);
    };

    const readAll = async () => {
        try {
            await apiRequest("/notifications/read-all", { method: "POST" });
            const readAt = new Date().toISOString();
            setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
            setUnreadCount(0);
        } catch (requestError) {
            console.error(requestError);
            showToast("알림을 읽음 처리하지 못했습니다.", "error");
        }
    };

    return (
        <div className="notificationCenter" ref={rootRef}>
            <button
                className="notificationBell"
                type="button"
                aria-label={unreadCount ? `알림 ${unreadCount}개 읽지 않음` : "알림"}
                aria-expanded={open}
                onClick={() => {
                    const next = !open;
                    setOpen(next);
                    if (next) void loadNotifications();
                }}
            >
                <span aria-hidden="true">🔔</span>
                {unreadCount > 0 ? <strong>{unreadCount > 99 ? "99+" : unreadCount}</strong> : null}
            </button>
            {open ? (
                <section className="notificationPanel" aria-label="알림 센터">
                    <header>
                        <div><strong>알림</strong><span>{unreadCount}개 읽지 않음</span></div>
                        {unreadCount > 0 ? <button type="button" onClick={() => void readAll()}>모두 읽음</button> : null}
                    </header>
                    {loading ? <div className="notificationState" role="status">알림을 불러오는 중...</div> : null}
                    {error ? <div className="notificationState notificationError">{error}<button type="button" onClick={() => void loadNotifications()}>다시 시도</button></div> : null}
                    {!loading && !error && !items.length ? <div className="notificationState">새 알림이 없습니다.</div> : null}
                    {!loading && !error ? (
                        <div className="notificationList">
                            {items.map((item) => (
                                <button
                                    key={item.id}
                                    className={`notificationItem ${item.read_at ? "" : "notificationUnread"}`}
                                    type="button"
                                    onClick={() => void openNotification(item)}
                                >
                                    <span className="notificationAvatar">{item.actor.display_name.slice(0, 1).toUpperCase()}</span>
                                    <span>
                                        <strong>{item.actor.display_name}</strong>
                                        <span>{item.message}</span>
                                        <time>{formatTime(item.created_at)}</time>
                                    </span>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </section>
            ) : null}
        </div>
    );
}
