/**
 * CP-02: model Company Interview Practice.
 * - Index partial unique chặn 2 gói `pending_payment` / `active` của cùng ứng viên + job (Q14);
 *   gói `completed` / `cancelled` thì mua lại được.
 * - Vòng: unique {practiceId, order}; một khung giờ của job chỉ có 1 vòng `scheduled`.
 * - JobPost.practiceProgram chỉ kiểm cấu trúc (thứ tự vòng, số nguyên, giới hạn); Company có default mới.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let models;

const oid = () => new mongoose.Types.ObjectId();
const DUP = { code: 11000 };

function practiceDoc(overrides = {}) {
  return {
    candidateId: oid(),
    companyId: oid(),
    jobPostId: oid(),
    cvId: oid(),
    consent: { given: true, at: new Date() },
    roundsSnapshot: [
      { order: 1, name: "HR", durationMinutes: 30 },
      { order: 2, name: "Kỹ thuật", durationMinutes: 60 },
    ],
    totalAmount: 600000,
    ...overrides,
  };
}

function roundDoc(overrides = {}) {
  return {
    practiceId: oid(),
    candidateId: oid(),
    companyId: oid(),
    jobPostId: oid(),
    order: 1,
    name: "HR",
    durationMinutes: 30,
    ...overrides,
  };
}

function jobDoc(practiceProgram) {
  return {
    companyId: oid(),
    title: "Backend Developer",
    roleCategory: "backend",
    level: "junior",
    ...(practiceProgram ? { practiceProgram } : {}),
  };
}

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  await Promise.all([models.CompanyPractice.init(), models.CompanyPracticeRound.init(), models.JobPost.init()]);
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Promise.all([
    models.CompanyPractice.deleteMany({}),
    models.CompanyPracticeRound.deleteMany({}),
    models.JobPost.deleteMany({}),
    models.Company.deleteMany({}),
  ]);
});

describe("CompanyPractice: 1 gói đang chạy mỗi ứng viên mỗi job (CP-02, Q14)", () => {
  it("export ở models/index.js", () => {
    assert.equal(typeof models.CompanyPractice, "function");
    assert.equal(typeof models.CompanyPracticeRound, "function");
  });

  it("có index partial unique đúng tên và điều kiện", async () => {
    const { CANDIDATE_JOB_OPEN_UNIQUE_INDEX } = await import("../models/CompanyPractice.js");
    const indexes = await models.CompanyPractice.collection.indexes();
    const idx = indexes.find((i) => i.name === CANDIDATE_JOB_OPEN_UNIQUE_INDEX);
    assert.ok(idx, "thiếu index candidate_job_open_unique");
    assert.deepEqual(idx.key, { candidateId: 1, jobPostId: 1 });
    assert.equal(idx.unique, true);
    assert.deepEqual(idx.partialFilterExpression, { status: { $in: ["pending_payment", "active"] } });
  });

  for (const [first, second] of [
    ["pending_payment", "pending_payment"],
    ["pending_payment", "active"],
    ["active", "pending_payment"],
    ["active", "active"],
  ]) {
    it(`chặn gói ${second} khi đã có gói ${first} cùng ứng viên + job`, async () => {
      const base = practiceDoc({ status: first });
      await models.CompanyPractice.create(base);
      await assert.rejects(
        models.CompanyPractice.create(
          practiceDoc({ candidateId: base.candidateId, jobPostId: base.jobPostId, status: second }),
        ),
        DUP,
      );
    });
  }

  for (const closed of ["completed", "cancelled"]) {
    it(`gói cũ ${closed} thì mua lại được`, async () => {
      const base = practiceDoc({ status: closed });
      await models.CompanyPractice.create(base);
      await models.CompanyPractice.create(practiceDoc({ candidateId: base.candidateId, jobPostId: base.jobPostId }));
      assert.equal(await models.CompanyPractice.countDocuments({ candidateId: base.candidateId }), 2);
    });
  }

  it("cùng ứng viên mua gói của job khác, hoặc ứng viên khác mua cùng job: không bị chặn", async () => {
    const base = practiceDoc();
    await models.CompanyPractice.create(base);
    await models.CompanyPractice.create(practiceDoc({ candidateId: base.candidateId }));
    await models.CompanyPractice.create(practiceDoc({ jobPostId: base.jobPostId }));
    assert.equal(await models.CompanyPractice.countDocuments(), 3);
  });

  it("bắt buộc cvId và consent (Q11); default pending_payment, phí 30%", async () => {
    const { cvId, consent, ...rest } = practiceDoc();
    await assert.rejects(models.CompanyPractice.create(rest), /cvId|consent/);
    const row = await models.CompanyPractice.create(practiceDoc());
    assert.equal(row.status, "pending_payment");
    assert.equal(row.platformFeeRate, 0.3);
    assert.deepEqual(row.consent.scope, ["name", "email", "cv", "round_results"]);
  });

  it("roundsSnapshot phải có ≥ 1 vòng, đánh số liên tục từ 1", async () => {
    await assert.rejects(models.CompanyPractice.create(practiceDoc({ roundsSnapshot: [] })), /ít nhất 1 vòng/);
    await assert.rejects(
      models.CompanyPractice.create(
        practiceDoc({ roundsSnapshot: [{ order: 1, name: "A", durationMinutes: 30 }, { order: 3, name: "B", durationMinutes: 30 }] }),
      ),
      /liên tục/,
    );
  });

  it("totalAmount phải là số nguyên ≥ 0", async () => {
    await assert.rejects(models.CompanyPractice.create(practiceDoc({ totalAmount: 1000.5 })), /số nguyên/);
    await assert.rejects(models.CompanyPractice.create(practiceDoc({ totalAmount: -1 })));
  });
});

describe("CompanyPracticeRound: thứ tự vòng và khung giờ (CP-02)", () => {
  it("mỗi gói chỉ có 1 bản ghi cho mỗi order", async () => {
    const practiceId = oid();
    await models.CompanyPracticeRound.create(roundDoc({ practiceId, order: 1 }));
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ practiceId, order: 1 })), DUP);
    await models.CompanyPracticeRound.create(roundDoc({ practiceId, order: 2 }));
  });

  it("một khung giờ của job chỉ có 1 vòng scheduled", async () => {
    const jobPostId = oid();
    const slot = { jobPostId, date: "05/12/2026", timeSlot: "19:00" };
    await models.CompanyPracticeRound.create(roundDoc({ ...slot, status: "scheduled" }));
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ ...slot, status: "scheduled" })), DUP);
  });

  it("khung giờ đã có vòng done / open / cancelled vẫn đặt được; job khác cùng giờ không bị chặn", async () => {
    const jobPostId = oid();
    const slot = { jobPostId, date: "05/12/2026", timeSlot: "19:00" };
    await models.CompanyPracticeRound.create(roundDoc({ ...slot, status: "done", outcome: "passed" }));
    await models.CompanyPracticeRound.create(roundDoc({ ...slot, status: "cancelled" }));
    await models.CompanyPracticeRound.create(roundDoc({ ...slot, status: "scheduled" }));
    await models.CompanyPracticeRound.create(roundDoc({ ...slot, jobPostId: oid(), status: "scheduled" }));
    assert.equal(await models.CompanyPracticeRound.countDocuments({ status: "scheduled" }), 2);
  });

  it("default locked, chưa có kết quả; không cho outcome lạ", async () => {
    const row = await models.CompanyPracticeRound.create(roundDoc());
    assert.equal(row.status, "locked");
    assert.equal(row.outcome, null);
    assert.equal(row.guestLink.tokenHash, "");
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ outcome: "maybe" })));
  });

  it("nhiều vòng chưa có link khách không đụng index unique tokenHash", async () => {
    await models.CompanyPracticeRound.create(roundDoc());
    await models.CompanyPracticeRound.create(roundDoc());
    const hash = "a".repeat(64);
    await models.CompanyPracticeRound.create(roundDoc({ guestLink: { tokenHash: hash } }));
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ guestLink: { tokenHash: hash } })), DUP);
  });

  it("durationMinutes 15–240 phút, số nguyên", async () => {
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ durationMinutes: 10 })));
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ durationMinutes: 300 })));
    await assert.rejects(models.CompanyPracticeRound.create(roundDoc({ durationMinutes: 45.5 })), /số nguyên/);
  });

  it("rubricScores: điểm 0–5", async () => {
    await assert.rejects(
      models.CompanyPracticeRound.create(roundDoc({ rubricScores: [{ criterionKey: "c1", score: 6 }] })),
    );
  });
});

describe("JobPost.practiceProgram: chỉ kiểm cấu trúc (CP-02)", () => {
  it("job cũ không khai báo gì: quy trình tắt, giá 0, không vòng", async () => {
    const job = await models.JobPost.create(jobDoc());
    assert.equal(job.practiceProgram.enabled, false);
    assert.equal(job.practiceProgram.price, 0);
    assert.deepEqual(job.practiceProgram.rounds.toObject(), []);
  });

  it("lưu được quy trình 3 vòng kèm lịch cùng dạng Mentor", async () => {
    const job = await models.JobPost.create(
      jobDoc({
        enabled: true,
        price: 900000,
        rounds: [
          { order: 2, name: "Kỹ thuật", durationMinutes: 60 },
          { order: 1, name: "HR", durationMinutes: 30, description: "Giới thiệu bản thân" },
          { order: 3, name: "Quản lý trực tiếp" },
        ],
        availableSlots: { "05/12/2026": ["19:00", "20:00"] },
        blockedDates: ["24/12/2026"],
        recurringSchedule: [{ dayOfWeek: 6, slots: ["09:00"] }],
      }),
    );
    assert.equal(job.practiceProgram.rounds.length, 3);
    assert.equal(job.practiceProgram.rounds.find((r) => r.order === 3).durationMinutes, 60);
    assert.deepEqual(job.practiceProgram.availableSlots.get("05/12/2026"), ["19:00", "20:00"]);
  });

  it("schema không kiểm điều kiện bật bán (để API CP-04): enabled mà chưa có vòng vẫn lưu được", async () => {
    const job = await models.JobPost.create(jobDoc({ enabled: true }));
    assert.equal(job.practiceProgram.enabled, true);
  });

  it("từ chối vòng trùng order, nhảy số, quá 10 vòng", async () => {
    const r = (order) => ({ order, name: `Vòng ${order}`, durationMinutes: 30 });
    await assert.rejects(models.JobPost.create(jobDoc({ rounds: [r(1), r(1)] })), /liên tục/);
    await assert.rejects(models.JobPost.create(jobDoc({ rounds: [r(1), r(3)] })), /liên tục/);
    await assert.rejects(
      models.JobPost.create(jobDoc({ rounds: Array.from({ length: 11 }, (_, i) => r(i + 1)) })),
      /tối đa 10/,
    );
    await models.JobPost.create(jobDoc({ rounds: Array.from({ length: 10 }, (_, i) => r(i + 1)) }));
  });

  it("giá là số nguyên ≥ 0; thời lượng vòng 15–240", async () => {
    await assert.rejects(models.JobPost.create(jobDoc({ price: 99.5 })), /số nguyên/);
    await assert.rejects(models.JobPost.create(jobDoc({ price: -1 })));
    await assert.rejects(models.JobPost.create(jobDoc({ rounds: [{ order: 1, name: "A", durationMinutes: 241 }] })));
  });
});

describe("Company: phí và số dư cho gói luyện (CP-02)", () => {
  it("default phí 30%, số dư 0, tài khoản nhận rỗng", async () => {
    const company = await models.Company.create({ name: "Công ty A", slug: `cong-ty-a-${Date.now()}` });
    assert.equal(company.practiceFeeRate, 0.3);
    assert.deepEqual(
      { ...company.finance.toObject() },
      { availableBalance: 0, clearingBalance: 0, pendingBalance: 0, totalEarned: 0 },
    );
    assert.equal(company.payoutAccount.accountNumber, "");
  });

  it("practiceFeeRate trong khoảng 0–1", async () => {
    await assert.rejects(models.Company.create({ name: "B", slug: `b-${Date.now()}`, practiceFeeRate: 1.5 }));
  });
});
