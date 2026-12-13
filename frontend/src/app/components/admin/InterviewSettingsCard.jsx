import React, { useEffect, useState } from "react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";

/**
 * IV-18: khối "Phỏng vấn AI" ở `/admin/settings` — ngưỡng xử lý im lặng trong phòng phỏng vấn
 * (`GET/PATCH /api/admin/settings`). Đổi ngưỡng chỉ áp dụng cho buổi tạo sau đó.
 */
export function InterviewSettingsCard() {
  const [schema, setSchema] = useState([]);
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);

  const apply = (res) => {
    setSchema(res.schema?.interview ?? []);
    setSaved(res.settings?.interview ?? null);
    setDraft(Object.fromEntries(Object.entries(res.settings?.interview ?? {}).map(([k, v]) => [k, String(v)])));
  };

  useEffect(() => {
    void (async () => {
      const res = await tryApi(() => adminApi.getSettings(), { fallback: "Không tải được cấu hình phỏng vấn AI." });
      if (res.success) apply(res);
    })();
  }, []);

  if (!saved) return null;

  const invalid = schema.filter((d) => {
    const n = Number(draft[d.name]);
    return draft[d.name] === "" || !Number.isInteger(n) || n < d.min || n > d.max;
  });
  const changed = schema.filter((d) => Number(draft[d.name]) !== saved[d.name]);

  const save = async () => {
    setBusy(true);
    const patch = { interview: Object.fromEntries(changed.map((d) => [d.name, Number(draft[d.name])])) };
    const res = await tryApi(() => adminApi.updateSettings(patch), { successMessage: "Đã lưu. Buổi phỏng vấn tạo từ bây giờ dùng ngưỡng mới." });
    setBusy(false);
    if (res.success) apply(res);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="font-bold text-slate-900">Phỏng vấn AI: xử lý khi ứng viên im lặng</p>
      <p className="mt-1 text-xs text-slate-500">Ngưỡng được ghi vào buổi lúc tạo. Buổi đang diễn ra giữ ngưỡng cũ.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {schema.map((d) => {
          const bad = invalid.includes(d);
          return (
            <label key={d.name} className="block text-xs font-bold text-slate-600">
              {d.label}
              <input
                type="number"
                min={d.min}
                max={d.max}
                step={1}
                value={draft[d.name] ?? ""}
                onChange={(e) => setDraft({ ...draft, [d.name]: e.target.value })}
                className={`mt-1 w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none ${bad ? "border-red-300" : "border-slate-200 focus:border-[#6E35E8]"}`}
              />
              <span className={`mt-1 block font-normal ${bad ? "text-red-600" : "text-slate-400"}`}>
                Từ {d.min} đến {d.max} · mặc định {d.default}
              </span>
            </label>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy || invalid.length > 0 || changed.length === 0}
          onClick={save}
          className="inline-flex items-center rounded-xl bg-[#6E35E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#5b2bc4] disabled:opacity-50"
        >
          Lưu ngưỡng
        </button>
        {changed.length > 0 ? (
          <button
            type="button"
            onClick={() => setDraft(Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, String(v)])))}
            className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Hoàn tác
          </button>
        ) : null}
      </div>
    </div>
  );
}
