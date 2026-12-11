/**
 * Unit IV-06: khớp CV/JD → kỹ năng của vai trò, ưu tiên A/B/C kèm bằng chứng.
 * Dữ liệu: 5 cặp CV/JD có nhãn bằng tay ở `data/interview/fresher/cv_jd_pairs/pairs.json`.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cvDocumentSources,
  jobPostSources,
  matchCvJdSkills,
  PRIORITY_REASONS,
} from "./interviewSkillMatchingService.js";
import { loadFresherSkillData, toSkillDocs } from "./interviewSkillCatalogService.js";

const DIR = new URL("../data/interview/fresher/", import.meta.url);
const read = (path) => readFileSync(new URL(path, DIR), "utf8").normalize("NFC");
const data = loadFresherSkillData();
const skills = toSkillDocs(data.skills);
const profileOf = (role) => data.roles.find((r) => r.roleCategory === role);
const { pairs } = JSON.parse(read("cv_jd_pairs/pairs.json"));

function sourcesOf(pair) {
  const sources = [{ source: "cv", field: "text", text: read(`cv_samples/${pair.cv}`) }];
  if (pair.jd) sources.push({ source: "jd", field: "text", text: read(`cv_jd_pairs/${pair.jd}`) });
  if (pair.job) sources.push(...jobPostSources(pair.job));
  return sources;
}

const grouped = (matched) => {
  const g = { A: [], B: [], C: [] };
  for (const m of matched) g[m.priority].push(m.skillKey);
  for (const k of Object.keys(g)) g[k].sort();
  return g;
};

describe("5 cặp CV/JD mẫu (IV-06)", () => {
  for (const pair of pairs) {
    it(`${pair.id} (${pair.roleCategory}): đúng nhóm A/B/C theo nhãn`, () => {
      const { matchedSkills, hasJd } = matchCvJdSkills({ profile: profileOf(pair.roleCategory), skills, sources: sourcesOf(pair) });
      assert.equal(hasJd, true);
      assert.deepEqual(grouped(matchedSkills), pair.expected);
    });

    it(`${pair.id}: mỗi kỹ năng có bằng chứng là đoạn có thật trong CV hoặc JD`, () => {
      const sources = sourcesOf(pair);
      const { matchedSkills } = matchCvJdSkills({ profile: profileOf(pair.roleCategory), skills, sources });
      for (const m of matchedSkills) {
        assert.ok(m.evidence.length > 0, m.skillKey);
        assert.equal(m.reason, PRIORITY_REASONS[m.priority]);
        for (const e of m.evidence) {
          const src = sources.find((s) => s.source === e.source && s.field === e.field);
          assert.ok(src, `${m.skillKey}: nguồn ${e.source}/${e.field}`);
          assert.ok(src.text.includes(e.text), `${m.skillKey}: "${e.text}" không có trong ${e.source}`);
          assert.ok(e.text.toLocaleLowerCase("vi").includes(e.matched.toLocaleLowerCase("vi")));
        }
        const sides = new Set(m.evidence.map((e) => (e.source === "cv" ? "cv" : "jd")));
        if (m.priority === "A") assert.deepEqual([...sides].sort(), ["cv", "jd"]);
        if (m.priority === "B") assert.deepEqual([...sides], ["jd"]);
        if (m.priority === "C") assert.deepEqual([...sides], ["cv"]);
      }
    });
  }
});

describe("Alias trùng giữa vai trò ra đúng kỹ năng của vai trò đã chọn (IV-06)", () => {
  const sources = [{ source: "jd", field: "text", text: "Yêu cầu: Express, REST API, SQL." }];
  const keysFor = (role) => matchCvJdSkills({ profile: profileOf(role), skills, sources }).matchedSkills.map((m) => m.skillKey).sort();

  it("backend: express, rest, sql → kỹ năng backend", () => {
    assert.deepEqual(keysFor("backend"), ["be_database", "be_framework", "be_rest_api"]);
  });
  it("qa_tester: rest, sql → kiểm thử API, SQL cho kiểm thử", () => {
    assert.deepEqual(keysFor("qa_tester"), ["qa_api_testing", "qa_sql"]);
  });
  it("frontend: chỉ HTTP và gọi API; express, sql không phải kỹ năng frontend", () => {
    assert.deepEqual(keysFor("frontend"), ["web_http_api"]);
  });
  it("mọi kỹ năng trả về đều thuộc hồ sơ vai trò", () => {
    for (const role of ["frontend", "backend", "qa_tester"]) {
      const allowed = new Set(profileOf(role).skills.map((s) => s.skillKey));
      for (const pair of pairs) {
        const { matchedSkills } = matchCvJdSkills({ profile: profileOf(role), skills, sources: sourcesOf(pair) });
        for (const m of matchedSkills) assert.ok(allowed.has(m.skillKey), `${role}: ${m.skillKey}`);
      }
    }
  });
  it("`js` không khớp trong Node.js / Next.js", () => {
    const r = matchCvJdSkills({ profile: profileOf("frontend"), skills, sources: [{ source: "cv", field: "text", text: "Biết Node.js và Next.js" }] });
    assert.deepEqual(r.matchedSkills.map((m) => m.skillKey), ["fe_react"]);
  });
});

describe("Không có JD, thứ tự, hiệu năng (IV-06)", () => {
  it("không có JD: mọi kỹ năng nhóm C, hasJd = false", () => {
    const { matchedSkills, hasJd } = matchCvJdSkills({
      profile: profileOf("backend"),
      skills,
      sources: [{ source: "cv", field: "text", text: read("cv_samples/cv06.txt") }],
    });
    assert.equal(hasJd, false);
    assert.ok(matchedSkills.length >= 5);
    assert.ok(matchedSkills.every((m) => m.priority === "C"));
  });

  it("trong cùng nhóm, kỹ năng trọng số cao đứng trước", () => {
    const { matchedSkills } = matchCvJdSkills({ profile: profileOf("qa_tester"), skills, sources: sourcesOf(pairs[3]) });
    for (let i = 1; i < matchedSkills.length; i++) {
      const [a, b] = [matchedSkills[i - 1], matchedSkills[i]];
      if (a.priority === b.priority) assert.ok(a.weight >= b.weight, `${a.skillKey} trước ${b.skillKey}`);
    }
  });

  it("CV + JD dài (~50 nghìn ký tự) chạy dưới 1 giây cho cả 3 vai trò (NFR-01)", () => {
    const big = read("cv_samples/cv06.txt").repeat(60);
    const jd = read("cv_jd_pairs/jd02.txt").repeat(60);
    const t0 = performance.now();
    for (const role of ["frontend", "backend", "qa_tester"]) {
      matchCvJdSkills({ profile: profileOf(role), skills, sources: [{ source: "cv", field: "text", text: big }, { source: "jd", field: "text", text: jd }] });
    }
    assert.ok(performance.now() - t0 < 1000);
  });

  it("CVDocument: lấy kỹ năng, công nghệ dự án, mô tả kinh nghiệm làm nguồn có tên field", () => {
    const sources = cvDocumentSources({
      skills: ["React"],
      content: {
        skills: ["React", "Git"],
        summary: "Fresher frontend",
        projects: [{ name: "Shop", description: "Gọi REST API bằng axios", technologies: ["Next.js", "Tailwind"] }],
        experiences: [{ position: "Intern", description: "", bullets: ["Viết component bằng TypeScript"] }],
      },
    });
    assert.deepEqual(sources.map((s) => s.field), ["skills", "projects[0]", "projects[0].technologies", "experiences[0]", "summary"]);
    assert.equal(sources[0].text, "React, Git");
    const { matchedSkills } = matchCvJdSkills({ profile: profileOf("frontend"), skills, sources });
    const byKey = Object.fromEntries(matchedSkills.map((m) => [m.skillKey, m]));
    assert.equal(byKey.web_http_api.evidence[0].field, "projects[0]");
    assert.equal(byKey.js_core.evidence[0].field, "experiences[0]");
    assert.equal(byKey.fe_html_css.evidence[0].field, "projects[0].technologies");
  });
});
