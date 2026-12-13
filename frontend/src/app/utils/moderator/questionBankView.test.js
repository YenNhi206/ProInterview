import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  coverageLevel,
  difficultyNeeds,
  formatAgo,
  groupBySkill,
  listParamsForTab,
  overviewSummary,
  stageCoverage,
  stagesWithQuestions,
  tabById,
} from "./questionBankView.js";

const slot = (difficulty) => ({ difficulty, questionType: null });
const technical = {
  stage: "technical",
  order: 3,
  questionCount: { free: 2, pro: 3 },
  difficultyRule: {
    basic: { free: [slot("basic"), slot("basic")], proExtra: [slot("standard")] },
    standard: { free: [slot("basic"), slot("standard")], proExtra: [slot("advanced")] },
    advanced: { free: [slot("standard"), slot("advanced")], proExtra: [slot("advanced")] },
  },
};
const q = (extra) => ({ status: "approved", servable: true, skillKeys: [], ...extra });

describe("tab ngân hàng câu", () => {
  it("tab lạ về tab theo kịch bản", () => {
    assert.equal(tabById("khong-co").id, "script");
    assert.equal(tabById("used").id, "used");
  });

  it("tab cố định trạng thái bỏ lọc trạng thái và sắp xếp người dùng chọn, thêm khoảng thời gian", () => {
    const p = listParamsForTab("approved", { status: "deprecated", sort: "flagCount", roleCategory: "frontend" }, "30");
    assert.deepEqual(p, { roleCategory: "frontend", status: "approved", sort: "approvedAt", approvedWithinDays: 30 });
    assert.deepEqual(listParamsForTab("used", {}, "7"), { used: true, sort: "lastUsedAt", usedWithinDays: 7 });
    assert.deepEqual(listParamsForTab("pending", {}, "7"), { status: "pending_review", sort: "createdAt" });
  });

  it("tab Tất cả giữ trạng thái và sắp xếp người dùng chọn", () => {
    assert.deepEqual(listParamsForTab("all", { status: "approved", sort: "usageCount", q: "react" }), { q: "react", status: "approved", sort: "usageCount" });
  });
});

describe("formatAgo", () => {
  const now = Date.parse("2026-12-13T10:00:00Z");
  it("đổi ngày thành chữ", () => {
    assert.equal(formatAgo(null, now), "Chưa có");
    assert.equal(formatAgo("2026-12-13T01:00:00Z", now), "hôm nay");
    assert.equal(formatAgo("2026-12-12T09:00:00Z", now), "hôm qua");
    assert.equal(formatAgo("2026-12-03T10:00:00Z", now), "10 ngày trước");
    assert.equal(formatAgo("2026-09-01T10:00:00Z", now), "3 tháng trước");
  });
});

describe("độ phủ câu theo phần", () => {
  it("số câu cần mỗi độ khó là lớn nhất qua các khoảng lương", () => {
    assert.deepEqual(difficultyNeeds(technical), { basic: 2, standard: 1, advanced: 2 });
  });

  it("mức đủ câu", () => {
    assert.equal(coverageLevel(1, 2), "missing");
    assert.equal(coverageLevel(3, 2), "thin");
    assert.equal(coverageLevel(4, 2), "ok");
    assert.equal(coverageLevel(5, 0), "none");
  });

  it("phần có luật độ khó: mức chung là mức tệ nhất, chỉ đếm câu dùng được", () => {
    const qs = [
      ...Array.from({ length: 4 }, () => q({ difficulty: "basic" })),
      q({ difficulty: "standard" }),
      q({ difficulty: "standard" }),
      q({ difficulty: "advanced" }),
      q({ difficulty: "advanced", status: "pending_review", servable: false }),
    ];
    const c = stageCoverage(technical, qs);
    assert.equal(c.byDifficulty.basic.level, "ok");
    assert.equal(c.byDifficulty.standard.level, "ok");
    assert.equal(c.byDifficulty.advanced.level, "missing");
    assert.equal(c.level, "missing");
    assert.equal(c.pending, 1);
    assert.equal(c.available, 7);
  });

  it("phần không có luật độ khó so với số câu Pro; phần doanh nghiệp không xét", () => {
    const opening = { stage: "opening", questionCount: { free: 1, pro: 1 } };
    assert.equal(stageCoverage(opening, [q({}), q({})]).level, "ok");
    assert.equal(stageCoverage(opening, [q({ servable: false, status: "deprecated" })]).level, "missing");
    assert.equal(stageCoverage({ stage: "company", questionCount: { free: 2, pro: 2 } }, []).level, "none");
  });
});

describe("gom câu theo kỹ năng", () => {
  it("giữ thứ tự hồ sơ, câu nhiều kỹ năng ở mọi nhóm, câu không kỹ năng vào nhóm riêng", () => {
    const skills = [{ skillKey: "react" }, { skillKey: "git" }, { skillKey: "css" }];
    const groups = groupBySkill(
      [
        q({ skillKeys: ["git", "react"], difficulty: "basic" }),
        q({ skillKeys: ["react"], difficulty: "advanced", servable: false, status: "pending_review" }),
        q({ skillKeys: [], difficulty: "basic" }),
      ],
      skills,
    );
    assert.deepEqual(groups.map((g) => g.skill?.skillKey ?? null), ["react", "git", "css", null]);
    assert.equal(groups[0].questions.length, 2);
    assert.deepEqual(groups[0].available, { basic: 1, standard: 0, advanced: 0 });
    assert.equal(groups[0].pending, 1);
    assert.equal(groups[2].questions.length, 0);
  });
});

describe("câu xếp theo phần của kịch bản", () => {
  const overview = {
    stageOrder: ["opening", "cv_experience", "technical", "behavioral", "company", "closing"],
    script: { stages: [{ stage: "opening", order: 1, questionCount: { free: 1, pro: 1 } }, technical] },
    questions: [
      q({ stage: "opening" }),
      q({ stage: "technical", difficulty: "basic", usageCount: 3 }),
      q({ stage: "technical", difficulty: "basic", status: "deprecated", servable: false }),
      q({ stage: "behavioral", difficulty: "standard", status: "pending_review", servable: false }),
    ],
  };

  it("phần kịch bản theo thứ tự, rồi phần ngoài kịch bản có câu; lọc trạng thái không đổi độ phủ", () => {
    const rows = stagesWithQuestions(overview, ["approved", "pending_review"]);
    assert.deepEqual(rows.map((r) => [r.stage, r.inScript]), [["opening", true], ["technical", true], ["behavioral", false]]);
    const tech = rows[1];
    assert.equal(tech.questions.length, 1);
    assert.equal(tech.coverage.available, 1);
    assert.equal(rows[2].coverage, null);
  });

  it("số liệu đầu trang", () => {
    assert.deepEqual(overviewSummary(overview), { servable: 2, pending: 1, used: 1, deprecated: 1 });
  });
});

describe("groupStageQuestions — mọi phần dùng chung kiểu bảng nhóm", async () => {
  const { groupStageQuestions, groupColumnLabel } = await import("./questionBankView.js");
  const q = (id, extra) => ({ _id: id, status: "approved", servable: true, ...extra });

  it("kỹ thuật: theo kỹ năng của hồ sơ, đếm theo độ khó trên toàn bộ câu", () => {
    const skills = [{ skillKey: "sql", name: "SQL", isCore: true }];
    const all = [q("1", { skillKeys: ["sql"], difficulty: "advanced" }), q("2", { skillKeys: ["sql"], difficulty: "basic", status: "pending_review", servable: false })];
    const groups = groupStageQuestions("technical", [all[1]], { skills, allQuestions: all });
    assert.equal(groups[0].label, "SQL");
    assert.equal(groups[0].isCore, true);
    assert.equal(groups[0].available.advanced, 1);
    assert.equal(groups[0].pending, 1);
    assert.equal(groups[0].questions.length, 1);
  });

  it("hành vi: theo kỹ năng của câu, không có thì năng lực, rồi loại câu; câu xếp theo độ khó", () => {
    const all = [
      q("a", { skillKeys: ["teamwork"], difficulty: "advanced" }),
      q("b", { skillKeys: ["teamwork"], difficulty: "basic", usageCount: 2 }),
      q("c", { competencyId: "communication", difficulty: "standard" }),
      q("d", { questionType: "situational" }),
    ];
    const groups = groupStageQuestions("behavioral", all, {
      skillName: (k) => `Kỹ năng ${k}`,
      competencyName: (k) => `NL ${k}`,
      typeName: (k) => `Loại ${k}`,
    });
    assert.deepEqual(groups.map((g) => g.label), ["Kỹ năng teamwork", "Loại situational", "NL communication"]);
    assert.deepEqual(groups[0].questions.map((x) => x._id), ["b", "a"]);
    assert.equal(groups[0].used, 1);
    assert.equal(groupColumnLabel("behavioral", groups), "Nhóm");
    assert.equal(groupColumnLabel("opening", [{ kind: "type" }]), "Loại câu");
  });
});
