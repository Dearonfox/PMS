import { expect, it } from "vitest";
import { buildReportCsv } from "./reportCsv";

it("한글 헤더, CSV 인용부호, 수식처럼 보이는 제목을 처리한다", () => {
    const csv = buildReportCsv([{
        id: 1, projectId: 2, title: '= "제목", 줄\n바꿈', status: "Todo", creatorId: 1,
    }], [{ id: 2, spaceId: 1, name: "개발" }]);

    expect(csv).toMatch(/^\uFEFF"작업 ID"/);
    expect(csv).toContain(`"1","'= ""제목"", 줄\n바꿈","개발","할 일","보통"`);
});
