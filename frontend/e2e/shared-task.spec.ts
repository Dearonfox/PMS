import { expect, test } from "@playwright/test";

test("공유 작업 로그인 복원, 목록 상태 변경, 새로고침", async ({ page }) => {
    const user = { id: 1, display_name: "테스트 사용자", email: "owner@example.com", is_active: true };
    const task = {
        id: 7, title: "공유 작업", project_id: 20, creator_id: 1,
        status: "Todo", priority: "normal", created_at: "2026-12-22T00:00:00",
    };
    await page.route("**/api/v1/**", async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const path = url.pathname.replace("/api/v1", "");
        const spaceId = Number(url.searchParams.get("space_id"));
        if (path === "/tasks/7" && request.method() === "PATCH") {
            const payload = request.postDataJSON();
            expect(payload).toEqual({ status: "Done" });
            task.status = payload.status;
            return route.fulfill({ json: task });
        }
        if (path === "/notifications/stream") {
            return route.fulfill({ contentType: "text/event-stream", body: ": heartbeat\n\n" });
        }
        const responses: Record<string, unknown> = {
            "/auth/login": { access_token: "browser-test-token", user },
            "/auth/me": user,
            "/spaces": [{ id: 1, name: "첫 스페이스", creator_id: 1 }, { id: 2, name: "공유 스페이스", creator_id: 1 }],
            "/projects": spaceId === 2 ? [{ id: 20, space_id: 2, name: "공유 프로젝트" }] : [],
            "/tasks": spaceId === 2 ? [task] : [],
            "/tasks/7/timeline": { comments: [], activities: [] },
            "/notifications": { items: [], unread_count: 0 },
        };
        return route.fulfill({ json: responses[path] ?? [] });
    });

    await page.goto("/?space=2&task=7");
    await page.getByRole("link", { name: "로그인" }).click();
    await page.getByPlaceholder("you@example.com").fill(user.email);
    await page.getByPlaceholder("비밀번호").fill("test-password");
    await page.getByRole("button", { name: "이메일로 로그인" }).click();
    const detail = page.getByRole("complementary", { name: "작업 상세" });
    await expect(detail.getByRole("heading", { name: task.title })).toBeVisible();
    const favorite = page.getByRole("button", { name: "공유 프로젝트 즐겨찾기" });
    await favorite.click();
    await expect(favorite).toHaveAttribute("aria-pressed", "true");
    await detail.getByRole("button", { name: "닫기" }).click();
    await page.getByRole("button", { name: "목록", exact: true }).click();

    const status = page.getByRole("combobox", { name: "공유 작업 상태" });
    const saved = page.waitForResponse((response) =>
        response.url().endsWith("/tasks/7") && response.request().method() === "PATCH");
    await status.selectOption("Done");
    expect((await saved).ok()).toBe(true);
    await page.reload();
    await expect(page.getByRole("button", { name: "목록", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(status).toHaveValue("Done");
    await expect(favorite).toHaveAttribute("aria-pressed", "true");
    await favorite.click();
    await expect(favorite).toHaveAttribute("aria-pressed", "false");
});
