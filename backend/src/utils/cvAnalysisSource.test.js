import { it } from "node:test";
import assert from "node:assert/strict";
import { cvAnalysisSource } from "./cvAnalysisSource.js";

const file = { fileUrl: "/uploads/cv.pdf" };

it("đã sửa đủ trên web thì phân tích bản trên web, mới điền vài dòng thì dùng tệp gốc", () => {
  assert.equal(cvAnalysisSource({ ...file, content: { experiences: [{ position: "Dev" }], skills: ["React"] } }), "web");
  assert.equal(cvAnalysisSource({ ...file, content: { educations: [{ institution: "FPT" }], summary: "Sinh viên" } }), "web");
  assert.equal(cvAnalysisSource({ ...file, content: { summary: "Dev", skills: ["React"] } }), "file");
  assert.equal(cvAnalysisSource({ ...file, content: { experiences: [{ position: " ", bullets: [] }], skills: ["React"] } }), "file");
  assert.equal(cvAnalysisSource({ ...file, content: { experiences: [{ position: "Dev" }] } }), "file");
  assert.equal(cvAnalysisSource(file), "file");
  assert.equal(cvAnalysisSource({ content: {} }), "web");
});
