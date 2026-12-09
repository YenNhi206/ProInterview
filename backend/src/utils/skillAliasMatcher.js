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
 * (`c#`, `.net`, `node.js`) vẫn theo luật này.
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
      re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(alias)}(?![\\p{L}\\p{N}])`, "gu"),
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
