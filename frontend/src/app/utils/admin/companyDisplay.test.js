import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { companyLockConsequences, formatCompanySize, websiteHref, websiteLabel } from "./companyDisplay.js";

describe("formatCompanySize", () => {
  it("dùng nhãn có sẵn, không gắn 'nhân sự' hai lần", () => {
    assert.equal(formatCompanySize("51-200"), "51 – 200 nhân sự");
    assert.equal(formatCompanySize("1000+"), "Trên 1.000 nhân sự");
    assert.equal(formatCompanySize("50–200 nhân sự"), "50–200 nhân sự");
    assert.equal(formatCompanySize("50-200"), "50 – 200 nhân sự");
    assert.equal(formatCompanySize(""), "");
  });
});

describe("website", () => {
  it("link thiếu giao thức vẫn mở ra ngoài", () => {
    assert.equal(websiteHref("vng.com.vn"), "https://vng.com.vn");
    assert.equal(websiteHref("http://a.vn"), "http://a.vn");
    assert.equal(websiteLabel("https://fptsoftware.com/"), "fptsoftware.com");
  });
});

describe("companyLockConsequences", () => {
  it("nêu HR, số tin và số gói luyện bị hủy", () => {
    const lines = companyLockConsequences({ moderator: { email: "hr@a.vn" }, openJobs: 2, runningPractices: 1 });
    assert.equal(lines.length, 3);
    assert.match(lines[0], /hr@a\.vn/);
    assert.match(lines[1], /^2 tin/);
    assert.match(lines[2], /^1 gói luyện/);
  });
  it("không có gói luyện thì không nhắc hoàn tiền", () => {
    assert.equal(companyLockConsequences({ openJobs: 0 }).length, 2);
  });
});
