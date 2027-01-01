import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ACCESS_TOKEN_KEY, AUTH_EXPIRED_EVENT, ApiError, apiDownload, apiEventStream, apiRequest } from "./client";

const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

describe("apiRequest", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("저장된 JWT와 JSON 헤더를 자동으로 첨부한다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "test-token");
        const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 1 }));
        vi.stubGlobal("fetch", fetchMock);

        await apiRequest("/tasks", { method: "POST", body: JSON.stringify({ title: "테스트" }) });

        const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(options.headers);
        expect(headers.get("Authorization")).toBe("Bearer test-token");
        expect(headers.get("Content-Type")).toBe("application/json");
    });

    it("공개 인증 요청에는 JWT를 첨부하지 않는다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "stale-token");
        const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ access_token: "new-token" }));
        vi.stubGlobal("fetch", fetchMock);

        await apiRequest("/auth/login", { method: "POST", body: "{}", auth: false });

        const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(new Headers(options.headers).has("Authorization")).toBe(false);
    });

    it("FormData 업로드에서는 브라우저가 multipart 경계를 지정하도록 Content-Type을 비워둔다", async () => {
        const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 1 }));
        vi.stubGlobal("fetch", fetchMock);
        const formData = new FormData();
        formData.append("file", new File(["content"], "note.txt", { type: "text/plain" }));

        await apiRequest("/tasks/1/attachments", { method: "POST", body: formData });

        const headers = new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers);
        expect(headers.has("Content-Type")).toBe(false);
    });

    it("인증 헤더와 서버 파일명을 보존해 파일을 내려받는다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "test-token");
        const fetchMock = vi.fn().mockResolvedValue(new Response("file", {
            headers: {
                "Content-Type": "text/plain",
                "Content-Disposition": "attachment; filename*=utf-8''%ED%85%8C%EC%8A%A4%ED%8A%B8.txt",
            },
        }));
        vi.stubGlobal("fetch", fetchMock);

        const result = await apiDownload("/tasks/attachments/1/download");

        expect(result.filename).toBe("테스트.txt");
        expect(new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers).get("Authorization")).toBe("Bearer test-token");
    });

    it("401 응답이면 토큰을 제거하고 세션 만료 이벤트를 발생시킨다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "expired-token");
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "인증이 만료되었습니다." }, 401)));
        const expiredHandler = vi.fn();
        window.addEventListener(AUTH_EXPIRED_EVENT, expiredHandler, { once: true });

        await expect(apiRequest("/auth/me")).rejects.toMatchObject({
            status: 401,
            message: "인증이 만료되었습니다.",
        });
        expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
        expect(expiredHandler).toHaveBeenCalledOnce();
    });

    it("서버 detail과 상태 코드를 ApiError에 보존한다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "이미 존재합니다." }, 409)));

        const request = apiRequest("/spaces", { method: "POST", body: "{}" });

        await expect(request).rejects.toBeInstanceOf(ApiError);
        await expect(request).rejects.toMatchObject({ status: 409, message: "이미 존재합니다." });
    });

    it("응답 본문이 없는 204 요청을 처리한다", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

        await expect(apiRequest<void>("/tasks/1", { method: "DELETE" })).resolves.toBeUndefined();
    });

    it("취소된 요청은 네트워크 오류로 바꾸지 않는다", async () => {
        const abortError = new DOMException("요청 취소", "AbortError");
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

        await expect(apiRequest("/tasks", { signal: AbortSignal.abort() })).rejects.toBe(abortError);
    });

    it("인증 헤더로 SSE 이벤트를 수신한다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "stream-token");
        const page = { items: [], unread_count: 2 };
        const fetchMock = vi.fn().mockResolvedValue(new Response(
            `event: notifications\ndata: ${JSON.stringify(page)}\n\n`,
            { headers: { "Content-Type": "text/event-stream" } },
        ));
        vi.stubGlobal("fetch", fetchMock);
        const onEvent = vi.fn();

        await apiEventStream("/notifications/stream", { signal: new AbortController().signal, onEvent });

        expect(onEvent).toHaveBeenCalledWith(page);
        const headers = new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers);
        expect(headers.get("Authorization")).toBe("Bearer stream-token");
        expect(headers.get("Accept")).toBe("text/event-stream");
    });
});
