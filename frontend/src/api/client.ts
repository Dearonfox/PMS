export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
export const ACCESS_TOKEN_KEY = "pms_access_token";
export const AUTH_EXPIRED_EVENT = "pms:auth-expired";

type ApiRequestOptions = RequestInit & {
    auth?: boolean;
};

type ErrorPayload = {
    detail?: unknown;
    message?: unknown;
};

export class ApiError extends Error {
    readonly status: number;
    readonly payload: unknown;

    constructor(status: number, message: string, payload?: unknown) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.payload = payload;
    }
}

const getErrorMessage = (status: number, payload: ErrorPayload) => {
    if (typeof payload.detail === "string") return payload.detail;
    if (typeof payload.message === "string") return payload.message;
    if (status === 401) return "로그인이 필요하거나 만료되었습니다. 다시 로그인해주세요.";
    if (status === 403) return "이 작업을 수행할 권한이 없습니다.";
    if (status === 404) return "요청한 정보를 찾을 수 없습니다.";
    if (status === 409) return "이미 존재하거나 현재 상태와 충돌하는 정보입니다.";
    if (status === 422) return "입력값을 확인해주세요.";
    return "서버 요청에 실패했습니다. 잠시 후 다시 시도해주세요.";
};

const parseResponseBody = async (response: Response): Promise<unknown> => {
    if (response.status === 204) return undefined;

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
        return response.json().catch(() => undefined);
    }

    const text = await response.text();
    return text || undefined;
};

const expireSession = () => {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
};

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const { auth = true, headers: customHeaders, ...requestOptions } = options;
    const headers = new Headers(customHeaders);
    const token = auth ? window.localStorage.getItem(ACCESS_TOKEN_KEY) : null;

    if (requestOptions.body && !(requestOptions.body instanceof FormData) && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }
    if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, { ...requestOptions, headers });
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        throw new ApiError(0, "서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.", error);
    }

    const payload = await parseResponseBody(response);
    if (!response.ok) {
        if (response.status === 401 && auth) expireSession();
        throw new ApiError(response.status, getErrorMessage(response.status, (payload ?? {}) as ErrorPayload), payload);
    }

    return payload as T;
}

export async function apiDownload(path: string): Promise<{ blob: Blob; filename: string | null }> {
    const headers = new Headers();
    const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, { headers });
    } catch (error) {
        throw new ApiError(0, "파일을 다운로드할 수 없습니다.", error);
    }
    if (!response.ok) {
        const payload = await parseResponseBody(response);
        if (response.status === 401) expireSession();
        throw new ApiError(response.status, getErrorMessage(response.status, (payload ?? {}) as ErrorPayload), payload);
    }

    const disposition = response.headers.get("content-disposition") ?? "";
    const encodedName = disposition.match(/filename\*=utf-8''([^;]+)/i)?.[1];
    const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    const filename = encodedName ? decodeURIComponent(encodedName) : plainName ?? null;
    return { blob: await response.blob(), filename };
}

export async function apiEventStream<T>(
    path: string,
    options: { signal: AbortSignal; onEvent: (event: T) => void },
): Promise<void> {
    const headers = new Headers({ Accept: "text/event-stream" });
    const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, { headers, signal: options.signal });
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        throw new ApiError(0, "실시간 알림 서버에 연결할 수 없습니다.", error);
    }
    if (!response.ok) {
        const payload = await parseResponseBody(response);
        if (response.status === 401) expireSession();
        throw new ApiError(response.status, getErrorMessage(response.status, (payload ?? {}) as ErrorPayload), payload);
    }
    if (!response.body) throw new ApiError(0, "실시간 알림 스트림을 열 수 없습니다.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
            const data = block.split(/\r?\n/)
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trimStart())
                .join("\n");
            if (data) options.onEvent(JSON.parse(data) as T);
        }
        if (done) break;
    }
}

export const errorMessage = (error: unknown, fallback = "서버 요청에 실패했습니다.") =>
    error instanceof Error ? error.message : fallback;
