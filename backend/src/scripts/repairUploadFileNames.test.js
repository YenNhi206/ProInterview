/**
 * Sửa tên tệp có dấu bị multer đọc nhầm latin1: chỉ đổi tên vỡ, dry-run không ghi, chạy lại không đổi gì thêm.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";
import { CVDocument } from "../models/CVDocument.js";
import { Application } from "../models/Application.js";
import { MentorshipRequest } from "../models/MentorshipRequest.js";
import { repairUploadFileNames } from "./repairUploadFileNames.js";

applyTestEnv();

const GOOD = "SE191147_Lê Phương Anh.pdf";
const BROKEN = Buffer.from(GOOD.normalize("NFD"), "utf8").toString("latin1");
let harness;

before(async () => {
  harness = await startMongoHarness();
  // Ghi thẳng collection: bản ghi chỉ cần trường tên tệp.
  await CVDocument.collection.insertMany([{ fileName: BROKEN }, { fileName: "CV_Backend_mau.pdf" }, { fileName: "Lê.pdf" }]);
  await Application.collection.insertMany([
    { jobPostId: 1, candidateId: 1, snapshot: { cv: { fileName: BROKEN } } },
    { jobPostId: 2, candidateId: 1, snapshot: null },
  ]);
  await MentorshipRequest.collection.insertOne({ cvName: BROKEN, jdName: "JD.pdf" });
});

after(async () => {
  await stopMongoHarness(harness);
});

describe("repairUploadFileNames", () => {
  it("dry-run đếm đúng, không ghi DB", async () => {
    const report = await repairUploadFileNames({ dryRun: true });
    assert.deepEqual(report.map((r) => [r.found, r.updated]), [[1, 0], [1, 0], [1, 0]]);
    assert.equal(await CVDocument.countDocuments({ fileName: BROKEN }), 1);
  });

  it("chạy thật sửa tên vỡ, giữ tên đúng; chạy lại không còn gì", async () => {
    const report = await repairUploadFileNames();
    assert.deepEqual(report.map((r) => r.updated), [1, 1, 1]);
    const names = (await CVDocument.find().lean()).map((d) => d.fileName).sort();
    assert.deepEqual(names, ["CV_Backend_mau.pdf", "Lê.pdf", GOOD].sort());
    assert.equal((await Application.findOne({ snapshot: { $ne: null } }).lean()).snapshot.cv.fileName, GOOD);
    const req = await MentorshipRequest.findOne().lean();
    assert.equal(req.cvName, GOOD);
    assert.equal(req.jdName, "JD.pdf");
    assert.deepEqual((await repairUploadFileNames()).map((r) => r.found), [0, 0, 0]);
  });
});
