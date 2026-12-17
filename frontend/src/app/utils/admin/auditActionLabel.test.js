import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { auditActionLabel, AUDIT_ACTION_PATTERNS } from "./auditActionLabel.js";

describe("auditActionLabel", () => {
  it("khớp đường dẫn thật có id", () => {
    assert.equal(auditActionLabel("PATCH", "/api/moderator/queue/6b1fe67f9092383bc76fa3cb/claim"), "Nhận mục kiểm định");
    assert.equal(auditActionLabel("POST", "/api/moderator/rubrics/6b09264c1445e7be1550cb84/ai-review"), "Nhờ AI rà soát rubric");
    assert.equal(auditActionLabel("POST", "/api/admin/finance/release-earnings"), "Giải ngân thu nhập đã qua thời gian giữ");
    assert.equal(
      auditActionLabel("PATCH", "/api/company/practices/a1/rounds/b2/outcome"),
      "Ghi kết quả vòng luyện",
    );
  });

  it("đoạn cố định thắng đoạn :id (bulk, generate không bị hiểu là sửa câu)", () => {
    assert.equal(auditActionLabel("POST", "/api/moderator/questions/bulk"), "Thêm nhiều câu hỏi vào ngân hàng");
    assert.equal(auditActionLabel("POST", "/api/moderator/questions/generate"), "Sinh câu hỏi nháp bằng AI");
    assert.equal(auditActionLabel("PATCH", "/api/moderator/questions/abc"), "Sửa câu hỏi ngân hàng");
    assert.equal(auditActionLabel("POST", "/api/company/questions/batch-approve"), "Duyệt hàng loạt câu hỏi công ty");
  });

  it("phân biệt method; không khớp thì trả chuỗi rỗng", () => {
    assert.equal(auditActionLabel("POST", "/api/moderator/questions"), "Thêm câu hỏi vào ngân hàng");
    assert.equal(auditActionLabel("DELETE", "/api/moderator/questions"), "");
    assert.equal(auditActionLabel("PATCH", "/api/admin/khong-co"), "");
    assert.equal(auditActionLabel("", ""), "");
    assert.equal(auditActionLabel("post", "/api/mentor/payout"), "Gửi yêu cầu rút tiền");
  });

  it("không mẫu nào trùng method + đường dẫn", () => {
    const keys = AUDIT_ACTION_PATTERNS.map(([m, p]) => `${m} ${p}`);
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("auditActionLabel đủ cho route backend", () => {
  it("mọi route ghi của admin, moderator, company đều có tên tiếng Việt", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const routesDir = new URL("../../../../../backend/src/routes/", import.meta.url);
    const missing = [];
    let checked = 0;
    for (const [file, prefix] of [["admin.js", "/api/admin"], ["moderator.js", "/api/moderator"], ["company.js", "/api/company"]]) {
      const src = readFileSync(fileURLToPath(new URL(file, routesDir)), "utf8");
      for (const m of src.matchAll(/\w+Router\.(post|patch|put|delete)\(\s*"([^"]+)"/g)) {
        checked += 1;
        const method = m[1].toUpperCase();
        const path = `${prefix}${m[2].replace(/:[A-Za-z]+/g, "x1")}`;
        if (!auditActionLabel(method, path)) missing.push(`${method} ${prefix}${m[2]}`);
      }
    }
    assert.ok(checked > 50, `chỉ đọc được ${checked} route`);
    assert.deepEqual(missing, []);
  });
});

describe("auditResultText", () => {
  it("thành công kèm kết quả; thất bại kèm lý do hoặc câu theo mã HTTP", async () => {
    const { auditResultText } = await import("./auditActionLabel.js");
    assert.equal(auditResultText({ success: true, statusCode: 200 }), "Thành công");
    assert.equal(auditResultText({ success: true, summary: "Đã giải ngân 2 khoản." }), "Thành công · Đã giải ngân 2 khoản.");
    assert.equal(auditResultText({ success: false, statusCode: 409, error: "Yêu cầu đã được xử lý." }), "Thất bại: Yêu cầu đã được xử lý.");
    assert.equal(auditResultText({ success: false, statusCode: 404 }), "Thất bại: không tìm thấy dữ liệu");
    assert.equal(auditResultText({ success: false, statusCode: 500 }), "Thất bại: lỗi hệ thống");
    assert.equal(auditResultText({ success: false, statusCode: 400 }), "Thất bại: dữ liệu gửi lên không hợp lệ");
  });
});
