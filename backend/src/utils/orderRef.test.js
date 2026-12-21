import test from "node:test";
import assert from "node:assert/strict";
import { parsePiOrderFromText, orderRefsMatch, normalizePiOrderRef } from "./orderRef.js";

test("parsePiOrderFromText extracts PI code from transfer content", () => {
  assert.equal(
    parsePiOrderFromText("Chuyen tien PI441870 ProInterview", "ignored"),
    "PI441870",
  );
});

test("orderRefsMatch compares normalized PI refs", () => {
  assert.equal(orderRefsMatch("pi441870", "PI441870"), true);
  assert.equal(orderRefsMatch("PI441870|extra", "PI441870"), true);
  assert.equal(orderRefsMatch("PI111111", "PI222222"), false);
});

test("normalizePiOrderRef uppercases", () => {
  assert.equal(normalizePiOrderRef("pi123456"), "PI123456");
});

test("parsePiOrderFromText reads PI glued after bank digits, before truncated SePay code", () => {
  // Giao dịch thật TPBank qua SePay: nội dung có số giao dịch dính liền trước mã; `code` SePay bị cắt còn 10 số.
  assert.equal(
    parsePiOrderFromText("163159778084PI697336245158 FT26355", "PI6973362451"),
    "PI697336245158",
  );
  assert.equal(parsePiOrderFromText("PI697336245158FT26355"), "PI697336245158");
});

test("parsePiOrderFromText ignores PI inside words and over-long digit runs", () => {
  assert.equal(parsePiOrderFromText("API123456 test"), "");
  assert.equal(parsePiOrderFromText("PI1234567890123"), "");
});
