import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import jwt from "jsonwebtoken";
import {
  assertPaidMeetingReady,
  buildJaasMeetingLaunch,
  proInterviewJaasRoomSlug,
  resetJaasPrivateKeyCache,
  signJaasMeetingJwt,
} from "./jaasService.js";

const ENV_KEYS = [
  "JAAS_APP_ID",
  "JAAS_API_KEY_ID",
  "JAAS_PRIVATE_KEY",
  "JAAS_PRIVATE_KEY_BASE64",
  "JAAS_PRIVATE_KEY_PATH",
];

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

/** Mô phỏng kiểm tra phòng của Prosody/JaaS: `room` phải là "*" hoặc trùng tên phòng (không phân biệt hoa thường). */
function tokenAllowsRoom(token, roomSlug) {
  const payload = jwt.verify(token, publicKey, { algorithms: ["RS256"], audience: "jitsi" });
  if (payload.room === "*") return true;
  return String(payload.room).toLowerCase() === String(roomSlug).toLowerCase();
}

describe("jaasService — JWT chỉ vào đúng phòng của buổi (SEC-01)", () => {
  const saved = {};
  const bookingA = "6650a1b2c3d4e5f601234567";
  const bookingB = "6650a1b2c3d4e5f601234568";
  const user = { id: "u1", name: "Ứng viên", email: "u1@test.local" };

  before(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
  });
  beforeEach(() => {
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.JAAS_APP_ID = "vpaas-magic-cookie-test";
    process.env.JAAS_API_KEY_ID = "vpaas-magic-cookie-test/abc123";
    process.env.JAAS_PRIVATE_KEY = privateKey;
    resetJaasPrivateKeyCache();
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetJaasPrivateKeyCache();
  });

  it("ký claim room = roomSlug của buổi, không phải \"*\"", () => {
    const launch = buildJaasMeetingLaunch({ bookingId: bookingA, user });
    const payload = jwt.decode(launch.jwt);
    assert.equal(payload.room, proInterviewJaasRoomSlug(bookingA));
    assert.equal(launch.roomName, payload.room);
    assert.notEqual(payload.room, "*");
  });

  it("JWT của buổi A vào được phòng A, không vào được phòng B", () => {
    const launchA = buildJaasMeetingLaunch({ bookingId: bookingA, user });
    const launchB = buildJaasMeetingLaunch({ bookingId: bookingB, user, asMentor: true });
    assert.equal(tokenAllowsRoom(launchA.jwt, launchA.roomName), true);
    assert.equal(tokenAllowsRoom(launchA.jwt, launchB.roomName), false);
    assert.equal(tokenAllowsRoom(launchB.jwt, launchA.roomName), false);
  });

  it("từ chối ký khi thiếu tên phòng hoặc tên phòng là wildcard", () => {
    const base = { appId: "app", apiKeyId: "app/kid", userId: "u1", name: "A" };
    assert.throws(() => signJaasMeetingJwt({ ...base, roomSlug: "" }), /tên phòng/);
    assert.throws(() => signJaasMeetingJwt({ ...base, roomSlug: "*" }), /tên phòng/);
  });
});

describe("assertPaidMeetingReady — không thu tiền buổi có phòng họp khi production thiếu JaaS", () => {
  const saved = {};
  before(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
  });
  beforeEach(() => {
    for (const k of ENV_KEYS) delete process.env[k];
    resetJaasPrivateKeyCache();
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetJaasPrivateKeyCache();
  });

  it("production thiếu JaaS → 503 kèm câu báo (giữ nguyên qua formatApiError)", async () => {
    const { formatApiError } = await import("../utils/apiErrors.js");
    let thrown;
    try {
      assertPaidMeetingReady({ NODE_ENV: "production" });
    } catch (err) {
      thrown = err;
    }
    assert.ok(thrown, "phải ném lỗi");
    assert.equal(thrown.status, 503);
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      assert.match(formatApiError(thrown).error, /phòng họp đang bảo trì/);
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
    }
  });

  it("production đủ JaaS, hoặc không phải production → cho qua", () => {
    assert.doesNotThrow(() => assertPaidMeetingReady({ NODE_ENV: "test" }));
    process.env.JAAS_APP_ID = "vpaas-magic-cookie-test";
    process.env.JAAS_API_KEY_ID = "vpaas-magic-cookie-test/abc123";
    process.env.JAAS_PRIVATE_KEY = privateKey;
    resetJaasPrivateKeyCache();
    assert.doesNotThrow(() => assertPaidMeetingReady({ NODE_ENV: "production" }));
  });
});
