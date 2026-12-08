import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App, { type AuthUser } from "./App";
import { ACCESS_TOKEN_KEY, AUTH_EXPIRED_EVENT, apiRequest } from "./api/client";

vi.mock("./api/client", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./api/client")>();
    return { ...actual, apiRequest: vi.fn() };
});

const user: AuthUser = {
    id: 7,
    email: "member@example.com",
    display_name: "테스트 사용자",
    auth_provider: "local",
    provider_user_id: "7",
    is_active: true,
};

describe("App 세션 만료 처리", () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.mocked(apiRequest).mockReset();
    });

    it("로그인 중 401 이벤트를 받으면 즉시 로그아웃 UI로 전환한다", async () => {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, "expired-token");
        vi.mocked(apiRequest).mockImplementation(async (path) => {
            if (path === "/auth/me") return user;
            if (path === "/spaces") return [];
            throw new Error(`예상하지 못한 요청: ${path}`);
        });
        const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: ["/"] });

        render(<RouterProvider router={router} />);

        expect(await screen.findByText("테스트 사용자")).toBeInTheDocument();

        act(() => window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT)));

        await waitFor(() => expect(screen.queryByText("테스트 사용자")).not.toBeInTheDocument());
        expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/login");
    });
});
