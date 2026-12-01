// Sinh docs/SYSTEM_REFERENCE.md trực tiếp từ code — nguồn dữ liệu cho mọi diagram.
//
//   node docs/tools/generate_system_reference.mjs
//
// - Từ điển dữ liệu: import từng model Mongoose và đọc schema lúc chạy (không kết nối DB).
// - API, route FE, env, job, host ngoài: đọc tĩnh mã nguồn (không import router/service, nên không
//   khởi động Redis/LLM/cron).
// Chạy lại mỗi khi sửa model/route; không sửa tay file sinh ra.

import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BE = join(ROOT, "backend", "src");
const FE = join(ROOT, "frontend", "src");
const OUT = join(ROOT, "docs", "SYSTEM_REFERENCE.md");

const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const read = (p) => readFileSync(p, "utf8");
const cell = (v) => String(v ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
const lineAt = (src, idx) => src.slice(0, idx).split("\n").length;

function walkFiles(dir, exts, skip = /node_modules|__archived__|\.test\.|\.spec\./) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (skip.test(p)) continue;
    if (statSync(p).isDirectory()) out.push(...walkFiles(p, exts, skip));
    else if (exts.some((e) => p.endsWith(e))) out.push(p);
  }
  return out;
}

// Thay comment bằng khoảng trắng (giữ nguyên vị trí/dòng) để parse tĩnh.
function stripComments(src) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") { out += n ?? ""; i += 2; continue; }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { quote = c; out += c; i++; continue; }
    if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") { out += " "; i++; }
      continue;
    }
    if (c === "/" && n === "*") {
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) { out += src[i] === "\n" ? "\n" : " "; i++; }
      out += "  ";
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// Từ vị trí ngay sau "(", trả về các đối số cấp cao nhất và vị trí ")" tương ứng.
function readArgs(src, start) {
  const args = [];
  let depth = 0;
  let quote = null;
  let cur = "";
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      cur += c;
      if (c === "\\") { cur += src[++i]; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { quote = c; cur += c; continue; }
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) {
      if (depth === 0) { if (cur.trim()) args.push(cur.trim()); return { args, end: i }; }
      depth--;
    }
    if (c === "," && depth === 0) { args.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  return { args, end: src.length };
}

const unquote = (s) => (/^["'`].*["'`]$/s.test(s) ? s.slice(1, -1) : null);
const shortArg = (a) => {
  const s = a.replace(/\s+/g, " ").trim();
  const wrapped = s.match(/^asyncHandler\((.+)\)$/);
  if (wrapped) return shortArg(wrapped[1]);
  if (/^(async\s*)?(\([^)]*\)|\w+)\s*=>/.test(s) || /^(async\s+)?function\b/.test(s)) return "(inline)";
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

// ─────────────────────────────────────────────────────────────
// 1. Từ điển dữ liệu
// ─────────────────────────────────────────────────────────────

function fmtDefault(d) {
  if (d === undefined) return "";
  if (typeof d === "function") {
    if (d === Date.now || d.name === "now") return "Date.now";
    const s = d.toString().replace(/\s+/g, " ");
    return s.length > 40 ? "fn()" : s;
  }
  const s = JSON.stringify(d);
  return s && s.length > 50 ? `${s.slice(0, 47)}…` : s;
}

function constraints(st, opts) {
  const out = [];
  const enumValues = st.enumValues?.length ? st.enumValues : opts.enum;
  if (Array.isArray(enumValues) && enumValues.length) out.push(`enum: ${enumValues.map((v) => (v === null ? "null" : v === "" ? '""' : v)).join(" | ")}`);
  if (opts.ref) out.push(`ref → ${opts.ref}`);
  if (opts.unique) out.push(opts.sparse ? "unique (sparse)" : "unique");
  else if (opts.sparse) out.push("sparse");
  if (opts.index) out.push("index");
  if (opts.min !== undefined) out.push(`min ${opts.min}`);
  if (opts.max !== undefined) out.push(`max ${opts.max}`);
  if (opts.minlength !== undefined) out.push(`minlength ${opts.minlength}`);
  if (opts.maxlength !== undefined) out.push(`maxlength ${opts.maxlength}`);
  if (opts.lowercase) out.push("lowercase");
  if (opts.uppercase) out.push("uppercase");
  if (opts.trim) out.push("trim");
  if (opts.select === false) out.push("select: false");
  if (opts.alias) out.push(`alias: ${opts.alias}`);
  if (opts.of) out.push(`Map of ${opts.of?.name ?? (Array.isArray(opts.of) ? "Array" : typeof opts.of)}`);
  return out.join("; ");
}

function fmtRequired(r) {
  if (typeof r === "function") return "có điều kiện";
  if (Array.isArray(r)) return r[0] ? "✔" : "";
  return r ? "✔" : "";
}

function schemaRows(schema, prefix = "") {
  const rows = [];
  schema.eachPath((path, st) => {
    if (path === "__v") return;
    const name = prefix + path;
    const opts = st.options ?? {};
    if (st.$isMongooseDocumentArray) {
      rows.push({ name, type: "Array<Subdocument>", required: fmtRequired(opts.required), def: fmtDefault(opts.default), cons: "" });
      rows.push(...schemaRows(st.schema, `${name}[].`));
      return;
    }
    if (st.$isSingleNested) {
      rows.push({ name, type: "Subdocument", required: fmtRequired(opts.required), def: fmtDefault(opts.default), cons: "" });
      rows.push(...schemaRows(st.schema, `${name}.`));
      return;
    }
    if (st.instance === "Array") {
      const el = st.embeddedSchemaType ?? st.caster;
      const elOpts = el?.options ?? {};
      rows.push({
        name,
        type: `Array<${el?.instance ?? "Mixed"}>`,
        required: fmtRequired(opts.required),
        def: fmtDefault(opts.default),
        cons: [constraints(el ?? {}, elOpts), constraints({}, { ...opts, enum: undefined, ref: undefined })].filter(Boolean).join("; "),
      });
      return;
    }
    rows.push({
      name,
      type: st.instance === "ObjectID" ? "ObjectId" : st.instance,
      required: fmtRequired(opts.required),
      def: fmtDefault(opts.default),
      cons: constraints(st, opts),
    });
  });
  return rows;
}

async function loadModels() {
  const dir = join(BE, "models");
  const models = new Map();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "index.js" && !f.includes(".test."))) {
    const mod = await import(pathToFileURL(join(dir, f)).href);
    for (const v of Object.values(mod)) {
      if (v?.schema && v?.modelName && !models.has(v.modelName)) models.set(v.modelName, { model: v, file: `backend/src/models/${f}` });
    }
  }
  return [...models.values()].sort((a, b) => a.model.modelName.localeCompare(b.model.modelName));
}

// Hook pre/post do model tự khai báo (bỏ hook nội bộ của Mongoose).
const BUILTIN_HOOK = /^(saveSubdocs|timestamps|_setTimestamps|shardingPlugin|trackTransaction)/;
function customHooks(schema) {
  const out = [];
  for (const [kind, map] of [["pre", schema.s.hooks._pres], ["post", schema.s.hooks._posts]]) {
    for (const [event, list] of map.entries()) {
      for (const h of list) {
        const name = h.fn?.name ?? "";
        if (BUILTIN_HOOK.test(name)) continue;
        out.push(`${kind}("${event}")${name ? ` ${name}` : ""}`);
      }
    }
  }
  return out;
}

function fmtIndex([fields, opts]) {
  const keys = Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join(", ");
  const o = [];
  if (opts.unique) o.push("unique");
  if (opts.sparse) o.push("sparse");
  if (opts.partialFilterExpression) o.push(`partial ${JSON.stringify(opts.partialFilterExpression)}`);
  if (opts.expireAfterSeconds !== undefined) o.push(`TTL ${opts.expireAfterSeconds}s`);
  return `\`{ ${keys} }\`${o.length ? ` — ${o.join(", ")}` : ""}`;
}

function dataDictionary(models) {
  const lines = ["## 1. Từ điển dữ liệu (data dictionary)", ""];
  lines.push(`${models.length} model. Mỗi bảng liệt kê **mọi** path của schema, kể cả sub-document lồng (\`a[].b\` = trường \`b\` của từng phần tử mảng \`a\`).`, "");
  lines.push("| Model | Collection | Số trường | Số index | File |", "|:--|:--|--:|--:|:--|");
  for (const { model, file } of models) {
    lines.push(`| [${model.modelName}](#${model.modelName.toLowerCase()}) | \`${model.collection.collectionName}\` | ${schemaRows(model.schema).length} | ${model.schema.indexes().length} | \`${file}\` |`);
  }
  lines.push("");
  for (const { model, file } of models) {
    const s = model.schema;
    lines.push(`### ${model.modelName}`, "");
    lines.push(`Collection \`${model.collection.collectionName}\` · \`${file}\` · timestamps: ${s.options.timestamps ? "có" : "không"}`, "");
    lines.push("| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |", "|:--|:--|:-:|:--|:--|");
    for (const r of schemaRows(s)) lines.push(`| \`${cell(r.name)}\` | ${cell(r.type)} | ${r.required} | ${cell(r.def)} | ${cell(r.cons)} |`);
    lines.push("");
    const idx = s.indexes();
    if (idx.length) {
      lines.push("**Index**", "");
      for (const i of idx) lines.push(`- ${fmtIndex(i)}`);
      lines.push("");
    }
    const virtuals = Object.keys(s.virtuals).filter((v) => v !== "id");
    const statics = Object.keys(s.statics);
    const methods = Object.keys(s.methods).filter((m) => m !== "initializeTimestamps");
    const hooks = customHooks(s);
    const extra = [
      hooks.length && `hook: ${hooks.map((v) => `\`${v}\``).join(", ")}`,
      virtuals.length && `virtual: ${virtuals.map((v) => `\`${v}\``).join(", ")}`,
      statics.length && `static: ${statics.map((v) => `\`${v}\``).join(", ")}`,
      methods.length && `method: ${methods.map((v) => `\`${v}\``).join(", ")}`,
    ].filter(Boolean);
    if (extra.length) lines.push(`${extra.join(" · ")}`, "");
  }
  return lines;
}

// ─────────────────────────────────────────────────────────────
// 2. API backend
// ─────────────────────────────────────────────────────────────

const ROLE_RULES = [
  [/^requireAdmin$/, "admin"],
  [/^requireMentor$/, "mentor"],
  [/^requireModerator$/, "moderator"],
  [/^requireEnterprise$/, "enterprise"],
  [/^requireRole\((.+)\)$/, (m) => m[1].replace(/["'\s]/g, "").replaceAll(",", "/")],
  [/^authJwt$/, "đăng nhập"],
  [/^optionalAuth$/, "tùy chọn"],
];

function accessOf(chain) {
  let access = "public";
  for (const mw of chain) {
    for (const [re, label] of ROLE_RULES) {
      const m = mw.match(re);
      if (!m) continue;
      const l = typeof label === "function" ? label(m) : label;
      if (access === "public" || access === "tùy chọn" || access === "đăng nhập") access = l;
    }
  }
  return access;
}

function parseRouterFile(file) {
  const raw = read(file);
  const src = stripComments(raw);
  const idents = [...src.matchAll(/(?:export\s+)?const\s+(\w+)\s*=\s*(?:express\.)?Router\(/g)].map((m) => m[1]);
  const routes = [];
  const routerUse = [];
  const re = new RegExp(`\\b(${idents.join("|") || "__none__"})\\.(get|post|put|patch|delete|all|use)\\(`, "g");
  for (const m of src.matchAll(re)) {
    const { args } = readArgs(src, m.index + m[0].length);
    const method = m[2];
    const pathArg = args.length ? unquote(args[0]) : null;
    const rest = pathArg !== null ? args.slice(1) : args;
    if (method === "use") {
      if (pathArg === null) routerUse.push(...rest.map(shortArg));
      continue;
    }
    routes.push({
      method: method.toUpperCase(),
      path: pathArg ?? "?",
      middleware: [...routerUse, ...rest.slice(0, -1).map(shortArg)],
      handler: shortArg(rest.at(-1) ?? ""),
      line: lineAt(raw, m.index),
    });
  }
  return routes;
}

function apiInventory() {
  const appFile = join(BE, "app.js");
  const app = stripComments(read(appFile));
  const importMap = Object.fromEntries([...app.matchAll(/import\s*\{\s*(\w+)\s*\}\s*from\s*"\.\/routes\/([\w.]+)"/g)].map((m) => [m[1], m[2]]));
  const mounts = [...app.matchAll(/app\.use\(\s*"([^"]+)"\s*,\s*(\w+Router)\s*\)/g)].map((m) => ({ prefix: m[1], ident: m[2], file: importMap[m[2]], devOnly: /if\s*\(\s*!isProd\s*\)\s*$/.test(app.slice(Math.max(0, m.index - 40), m.index)) }));
  const appRoutes = [...app.matchAll(/app\.(get|post)\(\s*"([^"]+)"/g)].map((m) => ({ method: m[1].toUpperCase(), path: m[2], line: lineAt(read(appFile), m.index) }));

  const lines = ["## 2. API backend (Express)", ""];
  const all = [];
  for (const mnt of mounts) {
    const file = join(BE, "routes", mnt.file);
    for (const r of parseRouterFile(file)) all.push({ ...r, full: (mnt.prefix + (r.path === "/" ? "" : r.path)) || "/", file: `backend/src/routes/${mnt.file}`, devOnly: mnt.devOnly });
  }
  const byAccess = all.reduce((acc, r) => ((acc[accessOf(r.middleware)] = (acc[accessOf(r.middleware)] ?? 0) + 1), acc), {});
  lines.push(`Tổng **${all.length} endpoint** trong ${mounts.length} mount (+ ${appRoutes.length} route khai báo thẳng trong \`app.js\`).`, "");
  lines.push(`Phân bố quyền: ${Object.entries(byAccess).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ")}.`, "");
  lines.push("Cột **Quyền** suy ra từ middleware: `requireAdmin/Mentor/Moderator/Enterprise/requireRole` > `authJwt` (đăng nhập) > `optionalAuth` (tùy chọn) > không có (public). Middleware gắn bằng `router.use(...)` được tính cho các route khai báo sau nó.", "");
  lines.push("**Route trong `app.js`:** " + appRoutes.map((r) => `\`${r.method} ${r.path}\``).join(", "), "");
  for (const mnt of mounts) {
    const rows = all.filter((r) => r.file === `backend/src/routes/${mnt.file}`);
    lines.push(`### \`${mnt.prefix}\` — \`backend/src/routes/${mnt.file}\`${mnt.devOnly ? " (chỉ khi NODE_ENV ≠ production)" : ""}`, "");
    lines.push("| Method | Path | Quyền | Middleware | Handler | Dòng |", "|:--|:--|:--|:--|:--|--:|");
    for (const r of rows) lines.push(`| ${r.method} | \`${cell(r.full)}\` | ${accessOf(r.middleware)} | ${cell(r.middleware.join(" → "))} | ${cell(r.handler)} | ${r.line} |`);
    lines.push("");
  }
  return lines;
}

// ─────────────────────────────────────────────────────────────
// 3. Route frontend
// ─────────────────────────────────────────────────────────────

function feRoutes() {
  const file = join(FE, "app", "routes.js");
  const raw = read(file);
  const src = stripComments(raw);
  const routerKind = src.match(/create(\w+)Router\(/)?.[1] ?? "?";
  const out = [];
  const stack = [];
  let quote = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const top = stack.at(-1);
    if (quote) {
      if (top) top.own += c;
      if (c === "\\") { if (top) top.own += src[i + 1]; i++; continue; }
      if (c === quote) {
        quote = null;
        // path của frame phải biết trước khi gặp children → ghi nhận ngay khi đóng chuỗi
        const m = top?.own.match(/(?:^|[\s,{])path:\s*"([^"]*)"$/);
        if (m && top.pathKnown === undefined) top.pathKnown = m[1];
      }
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { quote = c; if (top) top.own += c; continue; }
    if (c === "{") { stack.push({ start: i, own: "" }); continue; }
    if (c === "}") {
      const frame = stack.pop();
      if (!frame) continue;
      const text = frame.own;
      const path = text.match(/(?:^|[\s,])path:\s*"([^"]*)"/)?.[1];
      const index = /(?:^|[\s,])index:\s*true/.test(text);
      const layoutOnly = path === undefined && !index && /(?:^|[\s,{])(Component|children|element|loader):/.test(text);
      // Object không phải route (vd. thân hàm loader) → trả text cho route cha để bắt redirect()
      if (path === undefined && !index && !layoutOnly) { if (stack.length) stack.at(-1).own += ` ${text} `; continue; }
      frame.path = path ?? "";
      const parents = stack.map((f) => f.pathKnown).filter((p) => p !== undefined);
      const full = `/${[...parents, frame.path].filter(Boolean).join("/")}`.replace(/\/+/g, "/");
      out.push({
        path: index ? `${full} (index)` : layoutOnly ? `${full} (layout, không path)` : full,
        component: text.match(/Component:\s*(\w+)/)?.[1] ?? text.match(/element:\s*<(\w+)/)?.[1] ?? "",
        loader: text.match(/loader:\s*(\w+)/)?.[1] ?? (/loader:\s*\(/.test(text) ? "(inline)" : ""),
        inherited: [...new Set(stack.map((f) => f.loaderKnown).filter(Boolean))].join(" → "),
        redirect: [...text.matchAll(/redirect\(\s*["`]([^"`]+)["`]/g)].map((m) => m[1]).join(", "),
        line: lineAt(raw, frame.start),
        depth: stack.length,
      });
      if (stack.length) stack.at(-1).own += " ";
      continue;
    }
    if (top) {
      top.own += c;
      const lm = top.loaderKnown === undefined && top.own.match(/(?:^|[\s,{])loader:\s*(\w+)\s*[,}\n]$/);
      if (lm) top.loaderKnown = lm[1];
    }
  }
  out.sort((a, b) => a.line - b.line);
  const lines = ["## 3. Route frontend", ""];
  lines.push(`Nguồn \`frontend/src/app/routes.js\` · router: \`create${routerKind}Router\` · ${out.length} route.`, "");
  lines.push("**Loader riêng** chạy cho chính route; **guard kế thừa** là loader của các route cha (chạy trước, chặn cả nhánh con). Redirect = các `redirect(...)` trong loader của route đó.", "");
  lines.push("| Path | Component | Loader riêng | Guard kế thừa | Redirect | Dòng |", "|:--|:--|:--|:--|:--|--:|");
  for (const r of out) lines.push(`| \`${cell(r.path)}\` | ${r.component} | ${r.loader} | ${r.inherited} | ${cell(r.redirect)} | ${r.line} |`);
  lines.push("");
  return lines;
}

// ─────────────────────────────────────────────────────────────
// 4. Biến môi trường · 5. Job nền · 6. Host dịch vụ ngoài
// ─────────────────────────────────────────────────────────────

function collect(files, re) {
  const map = new Map();
  for (const f of files) {
    for (const m of stripComments(read(f)).matchAll(re)) {
      if (!map.has(m[1])) map.set(m[1], new Set());
      map.get(m[1]).add(rel(f));
    }
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function envVars() {
  const lines = ["## 4. Biến môi trường", ""];
  const groups = [
    ["Backend (`process.env`)", walkFiles(BE, [".js"]), /process\.env\.([A-Z][A-Z0-9_]+)/g],
    ["Frontend (`import.meta.env`)", walkFiles(FE, [".js", ".jsx", ".ts", ".tsx"]), /import\.meta\.env\.([A-Z][A-Z0-9_]+)/g],
    ["CV/JD Matcher (Python)", walkFiles(join(ROOT, "cv_jd_matching"), [".py"], /node_modules|venv|__pycache__|\.venv/), /(?:os\.getenv|os\.environ\.get|environ\[)\(?\s*["']([A-Z][A-Z0-9_]+)["']/g],
  ];
  for (const [title, files, re] of groups) {
    const vars = collect(files, re);
    lines.push(`### ${title} — ${vars.length} biến`, "", "| Biến | Dùng ở |", "|:--|:--|");
    for (const [v, fs] of vars) {
      const list = [...fs];
      lines.push(`| \`${v}\` | ${list.slice(0, 3).map((f) => `\`${f}\``).join(", ")}${list.length > 3 ? ` +${list.length - 3}` : ""} |`);
    }
    lines.push("");
  }
  return lines;
}

function jobs() {
  const lines = ["## 5. Job nền (`backend/src/jobs`)", ""];
  const server = read(join(BE, "server.js"));
  lines.push("| Job | Hàm khởi động | Gọi trong `server.js` | Lịch / chu kỳ (trích nguyên văn) |", "|:--|:--|:-:|:--|");
  for (const f of walkFiles(join(BE, "jobs"), [".js"])) {
    const src = stripComments(read(f));
    const starters = [...src.matchAll(/export\s+(?:async\s+)?function\s+(start\w+)/g)].map((m) => m[1]);
    const timing = src.split("\n").map((l) => l.trim()).filter((l) => /setInterval|setTimeout|cron|_MS\s*=|INTERVAL|\*\s*60\s*\*\s*1000/.test(l)).slice(0, 4);
    lines.push(`| \`${rel(f)}\` | ${starters.map((s) => `\`${s}\``).join(", ")} | ${starters.some((s) => server.includes(s)) ? "✔" : ""} | ${cell(timing.map((t) => `\`${t.slice(0, 90)}\``).join("<br/>"))} |`);
  }
  lines.push("");
  return lines;
}

function externalHosts() {
  const lines = ["## 6. Host dịch vụ ngoài được gọi trong code", ""];
  const noise = /localhost|127\.0\.0\.1|example\.com|w3\.org|schema\.org|your-|\.(jpg|png|dev)$|\.local$/;
  const pyFiles = walkFiles(join(ROOT, "cv_jd_matching"), [".py"], /node_modules|venv|__pycache__|\.venv/);
  const groups = [
    ["6a. Tích hợp lúc chạy (backend + Python, trừ seed script)", [...walkFiles(BE, [".js"], /node_modules|\.test\.|[\\/]scripts[\\/]/), ...pyFiles],
      "Đây là các hệ thống ngoài mà server gọi tới bằng URL viết cứng — dùng cho Context / Deployment diagram. **Không có trong bảng vì URL lấy từ env** (xem mục 4): Upstash Redis, SMTP, LLM endpoint (`LLM_BASE_URL`), Python CV analyzer (`CV_ANALYZER_URL`), JaaS. **SePay** là chiều ngược lại — gọi vào `POST /api/payments/webhook/sepay`."],
    ["6b. Frontend (SDK, asset, link mạng xã hội)", walkFiles(FE, [".js", ".jsx", ".ts", ".tsx"]),
      "Trình duyệt tải trực tiếp; phần lớn là ảnh/link, chỉ Google Identity, Cloudinary upload, VietQR, MediaPipe (jsdelivr/storage.googleapis) là tích hợp chức năng."],
  ];
  for (const [title, files, note] of groups) {
    const hosts = collect(files, /https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi).filter(([h]) => !noise.test(h));
    lines.push(`### ${title}`, "", note, "", "| Host | Dùng ở |", "|:--|:--|");
    for (const [h, fs] of hosts) {
      const list = [...fs];
      lines.push(`| \`${h}\` | ${list.slice(0, 3).map((f) => `\`${f}\``).join(", ")}${list.length > 3 ? ` +${list.length - 3}` : ""} |`);
    }
    lines.push("");
  }
  return lines;
}

// ─────────────────────────────────────────────────────────────

const models = await loadModels();
const sections = [dataDictionary(models), apiInventory(), feRoutes(), envVars(), jobs(), externalHosts()];
const header = [
  "# System Reference — ProInterview",
  "",
  `> **File sinh tự động** bởi \`docs/tools/generate_system_reference.mjs\` — không sửa tay. Sinh lúc ${new Date().toISOString().slice(0, 10)}.`,
  "> Chạy lại: `node docs/tools/generate_system_reference.mjs` (từ thư mục gốc repo).",
  ">",
  "> Tài liệu diễn giải đi kèm: [SYSTEM_OVERVIEW](SYSTEM_OVERVIEW.md) · [LOGICAL_ERD](LOGICAL_ERD.md) · [STATE_MACHINES](STATE_MACHINES.md) · [ACTIVITY_DIAGRAMS](ACTIVITY_DIAGRAMS.md).",
  "",
  "**Mục lục:** [1. Từ điển dữ liệu](#1-từ-điển-dữ-liệu-data-dictionary) · [2. API backend](#2-api-backend-express) · [3. Route frontend](#3-route-frontend) · [4. Biến môi trường](#4-biến-môi-trường) · [5. Job nền](#5-job-nền-backendsrcjobs) · [6. Host ngoài](#6-host-dịch-vụ-ngoài-được-gọi-trong-code)",
  "",
];
writeFileSync(OUT, [...header, ...sections.flat()].join("\n"), "utf8");
console.log(`Đã ghi ${rel(OUT)} — ${models.length} model`);
process.exit(0);
