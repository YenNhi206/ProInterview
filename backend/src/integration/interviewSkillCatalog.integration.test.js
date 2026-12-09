/**
 * Integration IV-01: model Skill, RoleSkillProfile và script đồng bộ dữ liệu fresher.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let Skill;
let RoleSkillProfile;
let syncFresherSkills;
const quiet = () => {};

before(async () => {
  harness = await startMongoHarness();
  ({ Skill } = await import("../models/Skill.js"));
  ({ RoleSkillProfile } = await import("../models/RoleSkillProfile.js"));
  ({ syncFresherSkills } = await import("../services/interviewSkillCatalogService.js"));
  await Promise.all([Skill.init(), RoleSkillProfile.init()]);
});

after(async () => {
  await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Promise.all([Skill.deleteMany({}), RoleSkillProfile.deleteMany({})]);
});

describe("Đồng bộ Skill và RoleSkillProfile fresher (IV-01)", () => {
  it("dry run không ghi DB", async () => {
    const s = await syncFresherSkills({ dryRun: true, log: quiet });
    assert.equal(s.profilesCreated.length, 3);
    assert.equal(await Skill.countDocuments(), 0);
    assert.equal(await RoleSkillProfile.countDocuments(), 0);
  });

  it("chạy lại không tạo bản trùng", async () => {
    const first = await syncFresherSkills({ log: quiet });
    const skillCount = await Skill.countDocuments();
    assert.equal(first.skillsCreated.length, skillCount);
    assert.equal(await RoleSkillProfile.countDocuments(), 3);

    const second = await syncFresherSkills({ log: quiet });
    assert.equal(second.skillsCreated.length, 0);
    assert.equal(second.skillsUpdated.length, skillCount);
    assert.equal(second.profilesCreated.length, 0);
    assert.equal(await Skill.countDocuments(), skillCount);
    assert.equal(await RoleSkillProfile.countDocuments(), 3);
  });

  it("mỗi vai trò có ≥ 6 skill kỹ thuật và ≥ 3 năng lực đều có bản ghi Skill", async () => {
    await syncFresherSkills({ log: quiet });
    for (const profile of await RoleSkillProfile.find().lean()) {
      const technical = await Skill.countDocuments({
        key: { $in: profile.skills.map((s) => s.skillKey) }, type: "technical", roleCategories: profile.roleCategory,
      });
      assert.ok(technical >= 6, profile.roleCategory);
      const competencies = await Skill.countDocuments({
        key: { $in: profile.priorityCompetencies }, type: "competency", roleCategories: profile.roleCategory,
      });
      assert.ok(competencies >= 3, profile.roleCategory);
    }
  });

  it("sửa tay trong DB bị file dữ liệu ghi đè ở lần đồng bộ sau; skill ngoài file được giữ", async () => {
    await syncFresherSkills({ log: quiet });
    await RoleSkillProfile.updateOne({ roleCategory: "backend" }, { $set: { "salaryBands.basicMax": 1 } });
    await Skill.create({ key: "docker", name: "Docker", type: "technical", aliases: ["docker"], roleCategories: ["backend"] });
    const s = await syncFresherSkills({ log: quiet });
    const be = await RoleSkillProfile.findOne({ roleCategory: "backend" }).lean();
    assert.equal(be.salaryBands.basicMax, 12);
    assert.deepEqual(s.untracked, ["docker"]);
    assert.ok(await Skill.exists({ key: "docker" }));
  });
});

describe("Ràng buộc model (IV-01)", () => {
  const bands = { basicMax: 10, standardMax: 12, advancedMax: 18 };

  it("Skill: key unique; năng lực phải có trong LP-01; nhóm vị trí phải hợp lệ", async () => {
    await Skill.create({ key: "sql_basic", name: "SQL", type: "technical", aliases: ["SQL", "sql"] });
    await assert.rejects(Skill.create({ key: "sql_basic", name: "SQL 2", type: "technical" }), /duplicate key/);
    const saved = await Skill.findOne({ key: "sql_basic" }).lean();
    assert.deepEqual(saved.aliases, ["sql"]);
    await assert.rejects(Skill.create({ key: "khong_co", name: "x", type: "competency" }), /LP-01/);
    await assert.rejects(
      Skill.create({ key: "abc", name: "x", type: "technical", roleCategories: ["khong_co_vai_tro"] }),
      /Nhóm vị trí/,
    );
  });

  it("RoleSkillProfile: unique {roleCategory, level}; mốc lương tăng dần; năng lực trong LP-01; skill không trùng", async () => {
    await RoleSkillProfile.create({ roleCategory: "qa_tester", salaryBands: bands, priorityCompetencies: ["communication"] });
    await assert.rejects(
      RoleSkillProfile.create({ roleCategory: "qa_tester", level: "fresher", salaryBands: bands }),
      /duplicate key/,
    );
    await assert.rejects(
      RoleSkillProfile.create({ roleCategory: "frontend", salaryBands: { basicMax: 10, standardMax: 10, advancedMax: 18 } }),
      /tăng dần/,
    );
    await assert.rejects(
      RoleSkillProfile.create({ roleCategory: "backend", salaryBands: bands, priorityCompetencies: ["ownership"] }),
      /LP-01/,
    );
    await assert.rejects(
      RoleSkillProfile.create({
        roleCategory: "backend", salaryBands: bands,
        skills: [{ skillKey: "git", weight: 0.5 }, { skillKey: "git", weight: 0.5 }],
      }),
      /một lần/,
    );
    await assert.rejects(RoleSkillProfile.create({ roleCategory: "backend", level: "senior", salaryBands: bands }), /level/);
  });
});
