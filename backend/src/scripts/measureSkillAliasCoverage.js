/**
 * IV-01: đo độ phủ alias trên 10 CV mẫu có nhãn (`data/interview/fresher/cv_samples/`). Không cần DB.
 * Chạy: npm run interview:skill-coverage
 *
 * recall = số skill có nhãn được khớp / tổng skill có nhãn (điều kiện "Xong khi": ≥ 80%).
 * precision = số skill khớp đúng nhãn / tổng skill khớp (skill khớp mà người gán nhãn không thấy trong CV).
 */
import { pathToFileURL } from "node:url";
import { loadCvSamples, loadFresherSkillData, toProfileDocs } from "../services/interviewSkillCatalogService.js";
import { measureAliasCoverage } from "../utils/skillAliasMatcher.js";

export function runCoverage() {
  const data = loadFresherSkillData();
  return measureAliasCoverage(loadCvSamples(), toProfileDocs(data.roles, data.competencyMap), data.skills);
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = runCoverage();
  console.log("| CV | Vai trò | Khớp / nhãn | Bỏ sót | Khớp thừa |");
  console.log("| --- | --- | --- | --- | --- |");
  for (const s of r.perSample) {
    console.log(`| ${s.id} | ${s.roleCategory} | ${s.found}/${s.expected} | ${s.missed.join(", ") || "—"} | ${s.extra.join(", ") || "—"} |`);
  }
  console.log(`\nRecall: ${r.matchedExpected}/${r.expected} = ${pct(r.recall)} · Precision: ${r.matchedExpected}/${r.matched} = ${pct(r.precision)}`);
}
