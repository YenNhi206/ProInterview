import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { initialsOf } from "./initials.js";

describe("initialsOf", () => {
  it("bỏ phần trong ngoặc và ký tự lạ", () => {
    assert.equal(initialsOf("Võ Thanh Tâm (mẫu)"), "VT");
    assert.equal(initialsOf("Đỗ Thu Trang (mẫu)"), "ĐT");
    assert.equal(initialsOf("Admin Dev"), "AD");
    assert.equal(initialsOf("minh"), "MI");
    assert.equal(initialsOf("  (mẫu) "), "U");
    assert.equal(initialsOf(""), "U");
  });
});
