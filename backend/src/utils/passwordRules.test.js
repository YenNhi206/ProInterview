import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passwordLengthError, MAX_PASSWORD_BYTES } from "./passwordRules.js";

describe("passwordLengthError", () => {
  it("chấp nhận 6 ký tự và đúng 72 byte", () => {
    assert.equal(passwordLengthError("abc123"), null);
    assert.equal(passwordLengthError("a".repeat(MAX_PASSWORD_BYTES)), null);
  });

  it("từ chối dưới 6 ký tự, không phải chuỗi", () => {
    assert.equal(passwordLengthError("abc12"), "Mật khẩu cần ít nhất 6 ký tự.");
    assert.equal(passwordLengthError(null), "Mật khẩu cần ít nhất 6 ký tự.");
    assert.equal(passwordLengthError(12345678), "Mật khẩu cần ít nhất 6 ký tự.");
  });

  it("từ chối quá 72 byte, tính theo UTF-8", () => {
    assert.match(passwordLengthError("a".repeat(73)), /^Mật khẩu dài tối đa 72 byte/);
    assert.match(passwordLengthError("ệ".repeat(25)), /dài tối đa/); // 75 byte
    assert.equal(passwordLengthError("ệ".repeat(24)), null); // 72 byte
  });

  it("dùng nhãn riêng cho mật khẩu mới", () => {
    assert.equal(passwordLengthError("abc", "Mật khẩu mới"), "Mật khẩu mới cần ít nhất 6 ký tự.");
  });
});
