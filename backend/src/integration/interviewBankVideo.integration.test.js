/**
 * Integration IV-19: warmup video câu ngân hàng fresher + lời dẫn.
 * - Danh sách chữ cần render: câu chung `approved` có `stage` (bỏ câu nháp, câu doanh nghiệp) + lời dẫn được phát.
 * - Mọi câu một buổi theo kịch bản có thể chọn đều nằm trong danh sách (sau warmup không câu nào phải render lúc vào phòng).
 * - `:dry` đếm video chưa có cache và chi phí ước tính; warmup ghi `videoScope: interview_bank`.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness, QuestionBank, hashQuestionText, svc, companyVideo, INTERVIEW_PROMPT_LINES, buildInterviewPlan;

before(async () => {
  harness = await startMongoHarness();
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  svc = await import("../services/interviewBankVideoService.js");
  companyVideo = await import("../services/companyQuestionVideoService.js");
  ({ INTERVIEW_PROMPT_LINES } = await import("../config/interviewPromptLines.js"));
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  await QuestionBank.init();
  await syncFresherQuestions({ log: () => {} });
});

after(async () => {
  companyVideo.__setCompanyVideoPregenForTest(null);
  if (harness) await stopMongoHarness(harness);
});

describe("IV-19 warmup video ngân hàng fresher", () => {
  it("danh sách gồm câu chung đã duyệt có stage và lời dẫn được phát; bỏ câu nháp, câu doanh nghiệp, mic_issue", async () => {
    const draft = "Câu nháp chưa duyệt IV-19";
    const company = "Câu doanh nghiệp IV-19";
    await QuestionBank.create({ text: draft, textHash: hashQuestionText(draft), source: "ai_generated", status: "pending_review", stage: "technical", roleCategory: "frontend" });
    const { Types } = await import("mongoose");
    await QuestionBank.create({ text: company, textHash: hashQuestionText(company), source: "org_template", orgId: new Types.ObjectId(), status: "approved", stage: "technical", roleCategory: "frontend" });
    const { questions, lines } = await svc.listInterviewBankVideoTexts();
    const approved = await QuestionBank.find({ status: "approved", orgId: null, stage: { $ne: null } }).lean();
    assert.ok(questions.length > 0);
    assert.equal(questions.length, new Set(approved.map((q) => q.text.trim())).size);
    assert.ok(!questions.includes(draft));
    assert.ok(!questions.includes(company));
    assert.ok(lines.includes(INTERVIEW_PROMPT_LINES.greeting));
    assert.ok(lines.includes(INTERVIEW_PROMPT_LINES.silence_check));
    assert.ok(!lines.includes(INTERVIEW_PROMPT_LINES.mic_issue));
    // IV-15: câu đào sâu đã duyệt cũng được render để cả buổi một giọng.
    const { PROBE_LINES } = await import("../config/interviewProbes.js");
    for (const p of Object.values(PROBE_LINES)) assert.ok(lines.includes(p.text));
  });

  it("dry: đếm video chưa cache × 2 giới tính và chi phí ước tính; giá ElevenLabs chưa cấu hình thì báo", async () => {
    const texts = ["Câu A", "Câu B", "Câu C"];
    const hasCached = async (text, { gender }) => text === "Câu A" && gender === "male";
    const did = await svc.planInterviewBankWarmup(texts, { hasCached, provider: "did" });
    assert.equal(did.total, 6);
    assert.equal(did.cached, 1);
    assert.equal(did.toRender, 5);
    assert.ok(did.estimatedUsd > 0);
    assert.equal(did.priceUnconfigured, false);
    delete process.env.ELEVENLABS_VIDEO_CREDITS_PER_SECOND;
    const el = await svc.planInterviewBankWarmup(texts, { hasCached, provider: "elevenlabs" });
    assert.equal(el.toRender, 5);
    assert.equal(el.priceUnconfigured, true);
  });

  it("warmup gọi render với persistVideo và videoScope interview_bank, cả 2 giới tính", async () => {
    const calls = [];
    companyVideo.__setCompanyVideoPregenForTest(async (questions, opts) => {
      calls.push({ questions, ...opts });
      return { errors: [], cacheHits: 0 };
    });
    const s = await svc.warmInterviewBankTexts(["Câu A", "Câu B"]);
    assert.equal(s.renders, 4);
    assert.deepEqual([...new Set(calls.map((c) => c.gender))].sort(), ["female", "male"]);
    assert.ok(calls.every((c) => c.persistVideo === true && c.videoScope === "interview_bank"));
  });

  it("ước tính thời lượng video theo số từ", () => {
    assert.equal(svc.estimateVideoSeconds("một hai ba bốn năm"), 3);
    assert.equal(svc.estimateVideoSeconds(Array(50).fill("từ").join(" ")), 20);
  });
});
