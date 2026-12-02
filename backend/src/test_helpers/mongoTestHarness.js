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
