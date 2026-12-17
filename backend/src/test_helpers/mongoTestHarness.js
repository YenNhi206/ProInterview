import jwt from "jsonwebtoken";

const TEST_JWT_SECRET = "prointerview-cv-integration-test-secret";

export function applyTestEnv() {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.CV_ANALYZER_URL = process.env.CV_ANALYZER_URL || "http://127.0.0.1:8000";
  // `emailService.js` gọi `dotenv.config()` khi import: máy dev có MAIL_USER trong .env thì test gửi mail thật và
  // bật chặn email chưa xác minh (N-01). Đặt rỗng trước để dotenv không ghi đè; test cần mail tự đặt lại.
  for (const key of ["MAIL_USER", "MAIL_PASS", "EMAIL_USER", "EMAIL_PASS"]) {
    if (process.env[key] === undefined) process.env[key] = "";
  }
  // Cùng lý do: .env có Upstash thì test đọc / ghi cache Redis thật, dùng chung giữa các lần chạy và với môi
  // trường thật (vd. Quality Dashboard trả số cache của lần chạy trước). Test luôn dùng cache in-memory.
  process.env.UPSTASH_REDIS_REST_URL = "";
  process.env.UPSTASH_REDIS_REST_TOKEN = "";
}

export async function startMongoHarness() {
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const mongoose = (await import("mongoose")).default;
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  return { mongod, mongoose };
}

export async function stopMongoHarness({ mongod, mongoose }) {
  await mongoose.disconnect();
  await mongod.stop();
}

export function mintAccessToken(userId) {
  return jwt.sign({ sub: userId.toString(), tv: 0 }, TEST_JWT_SECRET, { expiresIn: "1h" });
}

export function startHttpServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

export async function stopHttpServer(server) {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

/**
 * Tắt `console.log` / `console.info` trong lúc chạy script seed trong test; trả hàm khôi phục. Seed in nhiều dòng
 * (có emoji) ra stdout của tiến trình test con; trên CI có lúc làm bộ chạy `node --test` đọc hỏng kết quả của file
 * ("Unable to deserialize cloned data", file fail dù mọi test pass).
 */
export function muteConsoleOutput() {
  const saved = { log: console.log, info: console.info };
  console.log = () => {};
  console.info = () => {};
  return () => Object.assign(console, saved);
}
