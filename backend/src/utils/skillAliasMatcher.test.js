import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildRoleAliasIndex, matchSkillsInText, measureAliasCoverage, normalizeSkillText } from "./skillAliasMatcher.js";
import { loadCvSamples, loadFresherSkillData, toProfileDocs } from "../services/interviewSkillCatalogService.js";

const data = loadFresherSkillData();
const profiles = toProfileDocs(data.roles, data.competencyMap);
const indexFor = (role) => buildRoleAliasIndex(profiles.find((p) => p.roleCategory === role), data.skills);
const keysIn = (text, role) => matchSkillsInText(text, indexFor(role)).map((h) => h.skillKey).sort();

describe("skillAliasMatcher (IV-01)", () => {
  it("chỉ khớp trọn từ: sql không khớp trong mysql, java không khớp trong javascript, git không khớp trong github", () => {
    const fe = indexFor("frontend");
    const be = indexFor("backend");
    assert.deepEqual(keysIn("Kinh nghiệm JavaScript", "backend"), []);
    assert.deepEqual(keysIn("Kinh nghiệm Java", "backend"), ["be_oop"]);
    const hits = matchSkillsInText("Dùng MySQL", be);
    assert.deepEqual(hits.map((h) => h.aliases), [["mysql"]]);
    assert.deepEqual(matchSkillsInText("github.com/abc", fe).find((h) => h.skillKey === "git").aliases, ["github"]);
  });

  it("khớp alias có ký tự đặc biệt: c#, .net, node.js, asp.net core", () => {
    assert.deepEqual(keysIn("C# và .NET 8", "backend"), ["be_oop"]);
    assert.deepEqual(keysIn("Backend Node.js", "backend"), ["be_framework"]);
    assert.deepEqual(keysIn("ASP.NET Core Web API", "backend"), ["be_framework", "be_rest_api"]);
  });

  it("cùng alias ra skill theo vai trò đã chọn", () => {
    assert.deepEqual(keysIn("Gọi REST API", "frontend"), ["web_http_api"]);
    assert.deepEqual(keysIn("Gọi REST API", "backend"), ["be_rest_api"]);
    assert.deepEqual(keysIn("Gọi REST API", "qa_tester"), ["qa_api_testing"]);
    assert.deepEqual(keysIn("Viết câu SQL", "backend"), ["be_database"]);
    assert.deepEqual(keysIn("Viết câu SQL", "qa_tester"), ["qa_sql"]);
    assert.deepEqual(keysIn("Viết câu SQL", "frontend"), []);
  });

  it("một alias của vai trò có thể là bằng chứng cho hai skill (express)", () => {
    assert.deepEqual(keysIn("Express", "backend"), ["be_framework", "be_rest_api"]);
  });

  it("khớp alias tiếng Việt có dấu kể cả khi văn bản ở dạng NFD", () => {
    const nfd = "Làm chức năng phân quyền".normalize("NFD");
    assert.notEqual(nfd, normalizeSkillText(nfd));
    assert.deepEqual(keysIn(nfd, "backend"), ["be_auth_security"]);
  });

  it("trả vị trí xuất hiện đầu tiên và số lần khớp", () => {
    const [hit] = matchSkillsInText("React, rồi lại React hooks", indexFor("frontend"));
    assert.equal(hit.skillKey, "fe_react");
    assert.equal(hit.firstIndex, 0);
    assert.ok(hit.matchCount >= 3);
  });

  it("bỏ qua skill đã archived", () => {
    const skills = data.skills.map((s) => (s.key === "fe_react" ? { ...s, status: "archived" } : s));
    const index = buildRoleAliasIndex(profiles.find((p) => p.roleCategory === "frontend"), skills);
    assert.deepEqual(matchSkillsInText("ReactJS", index), []);
  });

  it("Xong khi IV-01: khớp được ≥ 80% skill có nhãn trong 10 CV mẫu", () => {
    const samples = loadCvSamples();
    assert.equal(samples.length, 10);
    const r = measureAliasCoverage(samples, profiles, data.skills);
    assert.ok(r.recall >= 0.8, `recall ${r.matchedExpected}/${r.expected}`);
  });
});
