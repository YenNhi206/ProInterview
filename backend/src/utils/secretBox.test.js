import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openSecret, sealSecret } from "./secretBox.js";

describe("secretBox", () => {
  it("mã hoá rồi giải được; mỗi lần mã hoá ra bản khác; sai khoá / hỏng → rỗng", () => {
    const prev = process.env.GUEST_LINK_SECRET;
    process.env.GUEST_LINK_SECRET = "khoa-a";
    const a = sealSecret("token-123");
    assert.notEqual(a, sealSecret("token-123"));
    assert.ok(!a.includes("token-123"));
    assert.equal(openSecret(a), "token-123");
    assert.equal(openSecret(`${a.slice(0, -2)}xx`), "");
    assert.equal(openSecret(""), "");
    process.env.GUEST_LINK_SECRET = "khoa-b";
    assert.equal(openSecret(a), "");
    if (prev === undefined) delete process.env.GUEST_LINK_SECRET;
    else process.env.GUEST_LINK_SECRET = prev;
  });
});
