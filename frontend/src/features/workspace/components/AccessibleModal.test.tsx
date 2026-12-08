import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import AccessibleModal from "./AccessibleModal";

function ModalFixture({ onClose = () => undefined }: { onClose?: () => void }) {
    return (
        <AccessibleModal className="testModal" labelledBy="test-title" describedBy="test-description" onClose={onClose}>
            <h2 id="test-title">테스트 모달</h2>
            <p id="test-description">접근성 동작 확인</p>
            <button type="button">첫 버튼</button>
            <input aria-label="입력" data-autofocus />
            <button type="button">마지막 버튼</button>
        </AccessibleModal>
    );
}

describe("AccessibleModal", () => {
    it("dialog 이름과 설명을 연결하고 지정된 요소로 초기 포커스를 이동한다", () => {
        render(<ModalFixture />);

        const dialog = screen.getByRole("dialog", { name: "테스트 모달", description: "접근성 동작 확인" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(screen.getByRole("textbox", { name: "입력" })).toHaveFocus();
    });

    it("Tab과 Shift+Tab 포커스를 모달 내부에서 순환시킨다", async () => {
        const user = userEvent.setup();
        render(<ModalFixture />);
        const first = screen.getByRole("button", { name: "첫 버튼" });
        const last = screen.getByRole("button", { name: "마지막 버튼" });

        last.focus();
        await user.tab();
        expect(first).toHaveFocus();

        await user.tab({ shift: true });
        expect(last).toHaveFocus();
    });

    it("Escape로 닫고 모달이 제거되면 이전 요소로 포커스를 복귀시킨다", async () => {
        const closeSpy = vi.fn();
        function Fixture() {
            const [open, setOpen] = useState(false);
            return <><button type="button" onClick={() => setOpen(true)}>열기</button>{open ? <ModalFixture onClose={() => { closeSpy(); setOpen(false); }} /> : null}</>;
        }
        const user = userEvent.setup();
        render(<Fixture />);
        const trigger = screen.getByRole("button", { name: "열기" });

        await user.click(trigger);
        await user.keyboard("{Escape}");

        expect(closeSpy).toHaveBeenCalledOnce();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("배경을 누르면 닫지만 모달 내부 클릭은 닫지 않는다", async () => {
        const onClose = vi.fn();
        const user = userEvent.setup();
        render(<ModalFixture onClose={onClose} />);

        await user.click(screen.getByRole("heading", { name: "테스트 모달" }));
        expect(onClose).not.toHaveBeenCalled();

        await user.click(screen.getByRole("dialog").parentElement!);
        expect(onClose).toHaveBeenCalledOnce();
    });
});
