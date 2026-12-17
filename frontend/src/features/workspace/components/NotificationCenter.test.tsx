import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../../../App";
import NotificationCenter from "./NotificationCenter";

const user: AuthUser = {
    id: 2,
    email: "member@example.com",
    display_name: "멤버",
    auth_provider: "local",
    provider_user_id: "member@example.com",
    is_active: true,
};

const item = {
    id: 11,
    task_id: 7,
    project_id: 3,
    space_id: 1,
    kind: "assigned",
    message: "'알림 작업' 작업이 배정되었습니다.",
    actor: { id: 1, display_name: "관리자" },
    read_at: null,
    created_at: "2026-12-13T10:00:00",
} as const;

const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
});

describe("NotificationCenter", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("읽지 않은 알림을 표시하고 클릭 시 읽음 처리 후 작업을 연다", async () => {
        const onOpenTask = vi.fn();
        const fetchMock = vi.fn().mockImplementation((_url: string, options?: RequestInit) => {
            if (options?.method === "PATCH") return Promise.resolve(jsonResponse({ ...item, read_at: "2026-12-13T10:01:00" }));
            return Promise.resolve(jsonResponse({ items: [item], unread_count: 1 }));
        });
        vi.stubGlobal("fetch", fetchMock);
        render(<NotificationCenter user={user} onOpenTask={onOpenTask} />);

        expect(await screen.findByRole("button", { name: "알림 1개 읽지 않음" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "알림 1개 읽지 않음" }));
        expect(await screen.findByText(item.message)).toBeInTheDocument();
        fireEvent.click(screen.getByText(item.message));

        await waitFor(() => expect(onOpenTask).toHaveBeenCalledWith(expect.objectContaining({ task_id: 7 })));
        expect(fetchMock.mock.calls.some(([url, options]) =>
            String(url).includes("/notifications/11/read") && (options as RequestInit)?.method === "PATCH",
        )).toBe(true);
    });

    it("전체 읽음 처리로 배지를 제거한다", async () => {
        const fetchMock = vi.fn().mockImplementation((_url: string, options?: RequestInit) => {
            if (options?.method === "POST") return Promise.resolve(jsonResponse({ updated: true }));
            return Promise.resolve(jsonResponse({ items: [item], unread_count: 1 }));
        });
        vi.stubGlobal("fetch", fetchMock);
        render(<NotificationCenter user={user} onOpenTask={vi.fn()} />);
        const bell = await screen.findByRole("button", { name: "알림 1개 읽지 않음" });
        fireEvent.click(bell);
        fireEvent.click(await screen.findByRole("button", { name: "모두 읽음" }));

        await waitFor(() => expect(screen.getByRole("button", { name: "알림" })).toBeInTheDocument());
    });

    it("실시간 스트림으로 새 알림 배지를 갱신한다", async () => {
        const fetchMock = vi.fn().mockImplementation((_url: string, options?: RequestInit) => {
            const headers = new Headers(options?.headers);
            if (headers.get("Accept") === "text/event-stream") {
                const page = { items: [item], unread_count: 1 };
                return Promise.resolve(new Response(
                    `event: notifications\ndata: ${JSON.stringify(page)}\n\n`,
                    { headers: { "Content-Type": "text/event-stream" } },
                ));
            }
            return Promise.resolve(jsonResponse({ items: [], unread_count: 0 }));
        });
        vi.stubGlobal("fetch", fetchMock);

        render(<NotificationCenter user={user} onOpenTask={vi.fn()} />);

        expect(await screen.findByRole("button", { name: "알림 1개 읽지 않음" })).toBeInTheDocument();
    });
});
