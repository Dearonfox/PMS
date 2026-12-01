import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../App";
import { boardApi } from "../api/board";
import Board from "./Board";

vi.mock("../api/board", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../api/board")>();
    return { ...actual, boardApi: vi.fn() };
});

const user: AuthUser = {
    id: 7,
    email: "writer@example.com",
    display_name: "작성자",
    auth_provider: "local",
    provider_user_id: "7",
    is_active: true,
};

const emptyPage = { items: [], page: 1, size: 10, total: 0, total_pages: 0 };

const renderBoard = (initialEntry = "/posts", currentUser: AuthUser | null = user) => {
    const router = createMemoryRouter(
        [{ path: "/posts/*", element: <Board user={currentUser} /> }],
        { initialEntries: [initialEntry] },
    );
    render(<RouterProvider router={router} />);
    return router;
};

describe("게시판 오류와 작성 이탈 보호", () => {
    beforeEach(() => {
        vi.mocked(boardApi).mockReset();
    });

    it("목록 API 오류를 표시하고 다시 시도하면 정상 목록으로 복구한다", async () => {
        vi.mocked(boardApi)
            .mockRejectedValueOnce(new Error("게시판을 불러오지 못했습니다."))
            .mockResolvedValueOnce(emptyPage);
        renderBoard();

        expect(await screen.findByRole("alert")).toHaveTextContent("게시판을 불러오지 못했습니다.");

        await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));

        expect(await screen.findByText("아직 게시글이 없습니다. 첫 이야기를 나눠보세요.")).toBeInTheDocument();
        expect(boardApi).toHaveBeenCalledTimes(2);
    });

    it("작성 내용이 있으면 내부 이동 전에 확인하고 취소 시 현재 화면에 남는다", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        const router = renderBoard("/posts/new");

        await userEvent.type(screen.getByLabelText(/^제목/), "작성 중인 글");
        await router.navigate("/posts");

        await waitFor(() => expect(confirm).toHaveBeenCalledWith("작성 중인 내용이 사라집니다. 페이지를 나가시겠습니까?"));
        expect(router.state.location.pathname).toBe("/posts/new");
        expect(screen.getByDisplayValue("작성 중인 글")).toBeInTheDocument();
    });

    it("작성 내용 이탈을 확인하면 요청한 화면으로 이동한다", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(true);
        vi.mocked(boardApi).mockResolvedValue(emptyPage);
        const router = renderBoard("/posts/new");

        await userEvent.type(screen.getByLabelText(/^제목/), "버릴 글");
        await router.navigate("/posts");

        await waitFor(() => expect(router.state.location.pathname).toBe("/posts"));
        expect(await screen.findByRole("heading", { name: "자유 게시판" })).toBeInTheDocument();
    });
});
