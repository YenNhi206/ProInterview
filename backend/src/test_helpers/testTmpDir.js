/**
 * Nạp trước mọi file test (`node --test --import`, xem `test:node`): đặt thư mục tạm của test vào `backend/.tmp-test`,
 * cùng ổ đĩa với repo. MongoDB trong bộ nhớ (`mongodb-memory-server`) tạo dữ liệu ở `os.tmpdir()` và đòi ổ đó còn
 * ≥ 500 MB; máy dev có ổ hệ thống gần đầy thì test hỏng ngẫu nhiên. Đặt `TEST_TMP_DIR` để dùng thư mục khác.
 * Node truyền cờ `--import` cho từng tiến trình test con nên mọi file đều nhận.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = path.resolve(process.env.TEST_TMP_DIR || path.join(backendRoot, ".tmp-test"));
fs.mkdirSync(dir, { recursive: true });
// `os.tmpdir()` đọc TEMP/TMP (Windows) hoặc TMPDIR (macOS/Linux) mỗi lần gọi.
process.env.TMPDIR = dir;
process.env.TMP = dir;
process.env.TEMP = dir;
