import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { showToast } from "../lib/toast";
import ToastViewport from "./ToastViewport";

describe("ToastViewport", () => {
    it("전역 알림을 표시하고 사용자가 닫을 수 있다", () => {
        render(<ToastViewport />);

        act(() => showToast("작업을 저장했습니다."));

        expect(screen.getByRole("status")).toHaveTextContent("작업을 저장했습니다.");
        fireEvent.click(screen.getByRole("button", { name: "알림 닫기" }));
        expect(screen.queryByText("작업을 저장했습니다.")).not.toBeInTheDocument();
    });
});
