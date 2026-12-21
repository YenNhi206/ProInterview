import test from "node:test";
import assert from "node:assert/strict";
import { generatePiOrderRef } from "./orderRef.js";

test("generatePiOrderRef: PI + 12 chữ số, chữ số đầu khác 0", () => {
  for (let i = 0; i < 200; i += 1) assert.match(generatePiOrderRef(), /^PI[1-9]\d{11}$/);
});

test("generatePiOrderRef: không lặp trong 1000 lần sinh", () => {
  const refs = new Set(Array.from({ length: 1000 }, generatePiOrderRef));
  assert.equal(refs.size, 1000);
});
