import { useEffect, useState } from "react";

import { TOAST_EVENT, type ToastDetail } from "../lib/toast";

type Toast = ToastDetail & { id: number };

export default function ToastViewport() {
    const [toasts, setToasts] = useState<Toast[]>([]);

    useEffect(() => {
        const handleToast = (event: Event) => {
            const detail = (event as CustomEvent<ToastDetail>).detail;
            const toast = { ...detail, id: Date.now() + Math.random() };
            setToasts((current) => [...current.slice(-2), toast]);
            window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== toast.id)), detail.duration ?? 3200);
        };
        window.addEventListener(TOAST_EVENT, handleToast);
        return () => window.removeEventListener(TOAST_EVENT, handleToast);
    }, []);

    return (
        <div className="toastViewport" aria-live="polite" aria-atomic="false">
            {toasts.map((toast) => (
                <div key={toast.id} className={`toast toast-${toast.type ?? "success"}`} role="status">
                    <span className="toastIcon" aria-hidden="true">{toast.type === "error" ? "!" : "✓"}</span>
                    <span>{toast.message}</span>
                    <button type="button" aria-label="알림 닫기" onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}>×</button>
                </div>
            ))}
        </div>
    );
}
