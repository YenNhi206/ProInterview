/**
 * Khớp chữ trong CV/JD với alias của skill, trong phạm vi một vai trò (IV-01; IV-06 dựng tiếp phần xếp ưu tiên
 * A/B/C và bằng chứng). Hàm thuần, không gọi DB hay LLM.
 *
 * Vì sao theo vai trò: cùng một alias thuộc nhiều skill ở các vai trò khác nhau (`api` → `web_http_api` của
 * Frontend và `be_rest_api` của Backend; `sql` → `be_database` và `qa_sql`). Trong một vai trò, một alias vẫn có
 * thể trỏ tới 2 skill (`express` → `be_rest_api` và `be_framework`): CV ghi Express là bằng chứng cho cả hai.
 *
 * Ranh giới từ: alias chỉ khớp khi ký tự liền trước và liền sau không phải chữ hoặc số (Unicode), nên `sql` không
 * khớp trong `mysql`, `java` không khớp trong `javascript`, `git` không khớp trong `github`. Alias có ký tự đặc biệt
 * (`c#`, `.net`, `node.js`) vẫn theo luật này. Ký tự liền trước cũng không được là dấu chấm (IV-06): `js` không
 * khớp trong `Node.js`, `Next.js`, vì đó là tên công cụ, không phải bằng chứng JavaScript cốt lõi.
 */

/** Chữ thường, NFC, gom khoảng trắng. Giữ dấu tiếng Việt (alias tiếng Việt viết có dấu). */
export function normalizeSkillText(text) {
  return String(text ?? "")
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .replace(/\s+/g, " ");
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Dựng bảng alias → skill cho một vai trò.
 * @param {{ skills: { skillKey: string }[] }} profile  RoleSkillProfile (chỉ cần `skills[].skillKey`).
 * @param {{ key: string, aliases?: string[], extraAliases?: string[], status?: string }[]} skills
 * @returns {{ alias: string, skillKeys: string[], re: RegExp }[]} alias dài trước (ưu tiên cụm dài khi báo cáo).
 */
export function buildRoleAliasIndex(profile, skills) {
  const roleKeys = new Set((profile?.skills ?? []).map((s) => s.skillKey));
  const byAlias = new Map();
  for (const skill of skills ?? []) {
    if (!roleKeys.has(skill.key) || skill.status === "archived") continue;
    for (const raw of [...(skill.aliases ?? []), ...(skill.extraAliases ?? [])]) {
      const alias = normalizeSkillText(raw).trim();
      if (!alias) continue;
      if (!byAlias.has(alias)) byAlias.set(alias, new Set());
      byAlias.get(alias).add(skill.key);
    }
  }
  return [...byAlias.entries()]
    .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .map(([alias, keys]) => ({
      alias,
      skillKeys: [...keys].sort(),
      re: new RegExp(`(?<![\\p{L}\\p{N}.])${escapeRegExp(alias)}(?![\\p{L}\\p{N}])`, "gu"),
      // IV-06: chạy trên văn bản gốc (không hạ chữ, không gom khoảng trắng) để lấy đúng vị trí cắt bằng chứng.
      originalRe: new RegExp(
        `(?<![\\p{L}\\p{N}.])${alias.split(" ").map(escapeRegExp).join("\\s+")}(?![\\p{L}\\p{N}])`,
        "giu",
      ),
    }));
}

/**
 * Tìm skill của vai trò xuất hiện trong văn bản.
 * @returns {{ skillKey: string, aliases: string[], firstIndex: number, matchCount: number }[]}
 *   sắp theo vị trí xuất hiện đầu tiên; `firstIndex` tính trên văn bản đã chuẩn hóa.
 */
export function matchSkillsInText(text, aliasIndex) {
  const normalized = normalizeSkillText(text);
  const found = new Map();
  for (const { alias, skillKeys, re } of aliasIndex ?? []) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(normalized)) !== null) {
      for (const skillKey of skillKeys) {
        const hit = found.get(skillKey) ?? { skillKey, aliases: new Set(), firstIndex: m.index, matchCount: 0 };
        hit.aliases.add(alias);
        hit.firstIndex = Math.min(hit.firstIndex, m.index);
        hit.matchCount += 1;
        found.set(skillKey, hit);
      }
    }
  }
  return [...found.values()]
    .map((h) => ({ ...h, aliases: [...h.aliases].sort() }))
    .sort((a, b) => a.firstIndex - b.firstIndex || a.skillKey.localeCompare(b.skillKey));
}

/**
 * Đo độ phủ trên bộ CV mẫu có nhãn (điều kiện "Xong khi" của IV-01).
 * @param {{ id: string, roleCategory: string, text: string, expectedSkills: string[] }[]} samples
 * @returns {{ perSample: object[], expected: number, matchedExpected: number, recall: number,
 *            matched: number, extra: number, precision: number }}
 */
export function measureAliasCoverage(samples, profiles, skills) {
  const profileByRole = new Map((profiles ?? []).map((p) => [p.roleCategory, p]));
  const indexByRole = new Map();
  const perSample = [];
  let expected = 0;
  let matchedExpected = 0;
  let matched = 0;
  for (const sample of samples) {
    const profile = profileByRole.get(sample.roleCategory);
    if (!profile) throw new Error(`CV mẫu ${sample.id}: không có hồ sơ vai trò "${sample.roleCategory}"`);
    if (!indexByRole.has(sample.roleCategory)) indexByRole.set(sample.roleCategory, buildRoleAliasIndex(profile, skills));
    const hits = matchSkillsInText(sample.text, indexByRole.get(sample.roleCategory));
    const got = new Set(hits.map((h) => h.skillKey));
    const want = new Set(sample.expectedSkills);
    const missed = [...want].filter((k) => !got.has(k));
    const extra = [...got].filter((k) => !want.has(k));
    expected += want.size;
    matchedExpected += want.size - missed.length;
    matched += got.size;
    perSample.push({ id: sample.id, roleCategory: sample.roleCategory, expected: want.size, found: want.size - missed.length, missed, extra });
  }
  const extra = matched - matchedExpected;
  return {
    perSample,
    expected,
    matchedExpected,
    recall: expected ? matchedExpected / expected : 0,
    matched,
    extra,
    precision: matched ? matchedExpected / matched : 0,
  };
}

const EVIDENCE_MAX_CHARS = 160;
const EVIDENCE_WINDOW = 70;

/**
 * Đoạn bằng chứng quanh vị trí khớp: cả dòng chứa chữ khớp nếu dòng ngắn, không thì cửa sổ quanh chữ khớp
 * cắt ở ranh giới từ. Luôn là chuỗi con của `text` (không thêm "…"), để kiểm được là đoạn có thật.
 */
export function evidenceSnippet(text, index, length) {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  const nl = text.indexOf("\n", index + length);
  const lineEnd = nl === -1 ? text.length : nl;
  let start = lineStart;
  let end = lineEnd;
  if (end - start > EVIDENCE_MAX_CHARS) {
    start = Math.max(lineStart, index - EVIDENCE_WINDOW);
    end = Math.min(lineEnd, index + length + EVIDENCE_WINDOW);
    if (start > lineStart) {
      const space = text.indexOf(" ", start);
      if (space !== -1 && space < index) start = space + 1;
    }
    if (end < lineEnd) {
      const space = text.lastIndexOf(" ", end);
      if (space > index + length) end = space;
    }
  }
  return text.slice(start, end).trim();
}

/**
 * Khớp alias trên văn bản gốc (đã NFC), trả vị trí thật và đoạn bằng chứng (IV-06).
 * @returns {Map<string, { alias: string, matched: string, index: number, snippet: string }[]>} skillKey → các lần
 *   khớp, mỗi đoạn bằng chứng một lần, theo thứ tự xuất hiện.
 */
export function findSkillEvidence(text, aliasIndex) {
  const source = String(text ?? "").normalize("NFC");
  const bySkill = new Map();
  for (const { alias, skillKeys, originalRe } of aliasIndex ?? []) {
    originalRe.lastIndex = 0;
    let m;
    while ((m = originalRe.exec(source)) !== null) {
      const snippet = evidenceSnippet(source, m.index, m[0].length);
      for (const skillKey of skillKeys) {
        const list = bySkill.get(skillKey) ?? [];
        if (!list.some((x) => x.snippet === snippet)) list.push({ alias, matched: m[0], index: m.index, snippet });
        bySkill.set(skillKey, list);
      }
    }
  }
  for (const list of bySkill.values()) list.sort((a, b) => a.index - b.index);
  return bySkill;
}
