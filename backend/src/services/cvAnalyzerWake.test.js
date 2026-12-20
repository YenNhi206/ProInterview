import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { analyzerUnavailable, ensureAnalyzerAwake, markAnalyzerDown } from "./cvAnalyzerWake.js";
import { formatApiError } from "../utils/apiErrors.js";

const realFetch = globalThis.fetch;
const realUrl = process.env.CV_ANALYZER_URL;
const realEnv = process.env.NODE_ENV;
const json = (body) => new Response(JSON.stringify(body), { status: 200 });
const html502 = () => new Response("<!DOCTYPE html>", { status: 502 });
let calls;

describe("đánh thức dịch vụ phân tích CV", () => {
  beforeEach(() => {
    calls = [];
    markAnalyzerDown();
    process.env.CV_ANALYZER_URL = "https://cv-test.onrender.com";
  });
  after(() => {
    globalThis.fetch = realFetch;
    if (realUrl === undefined) delete process.env.CV_ANALYZER_URL;
    else process.env.CV_ANALYZER_URL = realUrl;
    process.env.NODE_ENV = realEnv;
  });

  it("đang ngủ: thử lại tới khi /health trả ok, các request cùng lúc dùng chung, xong thì không gọi lại", async () => {
    const replies = [html502(), html502(), json({ ok: true })];
    globalThis.fetch = async (url) => { calls.push(String(url)); return replies.shift(); };
    const opts = { budgetMs: 2_000, retryDelayMs: 5 };
    assert.deepEqual(await Promise.all([ensureAnalyzerAwake(opts), ensureAnalyzerAwake(opts)]), [true, true]);
    assert.deepEqual(calls, Array(3).fill("https://cv-test.onrender.com/health"));
    assert.equal(await ensureAnalyzerAwake(opts), true);
    assert.equal(calls.length, 3);
  });

  it("hết thời gian chờ → false, không treo", async () => {
    globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
    assert.equal(await ensureAnalyzerAwake({ budgetMs: 40, retryDelayMs: 5 }), false);
  });

  it("máy dev / host khác: không gọi /health", async () => {
    globalThis.fetch = async (url) => { calls.push(url); return json({ ok: true }); };
    process.env.CV_ANALYZER_URL = "http://localhost:8000";
    assert.equal(await ensureAnalyzerAwake(), true);
    assert.equal(calls.length, 0);
  });

  it("production vẫn giữ thông báo lỗi cho người dùng", () => {
    process.env.NODE_ENV = "production";
    assert.deepEqual(formatApiError(analyzerUnavailable("Dịch vụ đang khởi động.")), { status: 503, error: "Dịch vụ đang khởi động." });
    process.env.NODE_ENV = realEnv;
  });
});
