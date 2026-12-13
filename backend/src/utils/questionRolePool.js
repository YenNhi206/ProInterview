/**
 * Câu của ngân hàng chung thuộc pool của một vai trò hay không (IV-07): đúng vai trò hoặc câu dùng chung
 * (`roleCategory: ""`), và mọi kỹ năng của câu nằm trong hồ sơ kỹ năng của vai trò (câu Git dùng chung
 * không vào buổi Tester). Không xét `status`: plan builder chỉ lấy câu `approved`, trang ngân hàng câu
 * theo kịch bản hiện cả câu chờ duyệt.
 * @param {{ roleCategory?: string, skillKeys?: string[] }} q
 * @param {string} roleCategory
 * @param {{ has(key: string): boolean }} profileSkillKeys Set hoặc Map key kỹ năng của hồ sơ vai trò
 */
export function questionFitsRole(q, roleCategory, profileSkillKeys) {
  return (q.roleCategory === roleCategory || !q.roleCategory) && (q.skillKeys ?? []).every((k) => profileSkillKeys.has(k));
}
