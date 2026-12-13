import test from "node:test";
import assert from "node:assert/strict";
import { shouldRequestProbe } from "./probeFlow.js";

const probes = { enabled: true, stages: ["cv_experience", "technical", "behavioral"] };
const question = { question: "Kể về dự án gần nhất", stage: "technical", scored: true };
const transcript = "Em làm backend cho dự án quản lý kho bằng Node và MongoDB trong ba tháng";

test("hỏi câu đào sâu khi câu chính đã trả lời đủ dài, đúng giai đoạn", () => {
  assert.equal(shouldRequestProbe({ probes, question, responseStatus: "answered", transcript }), true);
});

test("không hỏi khi tắt, trial, đã hỏi, sai giai đoạn, không chấm, chưa trả lời hoặc quá ngắn", () => {
  const base = { probes, question, responseStatus: "answered", transcript };
  assert.equal(shouldRequestProbe({ ...base, probes: { ...probes, enabled: false } }), false);
  assert.equal(shouldRequestProbe({ ...base, trialMode: true }), false);
  assert.equal(shouldRequestProbe({ ...base, alreadyProbed: true }), false);
  assert.equal(shouldRequestProbe({ ...base, question: { ...question, stage: "closing" } }), false);
  assert.equal(shouldRequestProbe({ ...base, question: { ...question, scored: false } }), false);
  assert.equal(shouldRequestProbe({ ...base, question: "chuỗi câu baseline" }), false);
  assert.equal(shouldRequestProbe({ ...base, responseStatus: "skipped" }), false);
  assert.equal(shouldRequestProbe({ ...base, transcript: "dạ em làm backend" }), false);
});
