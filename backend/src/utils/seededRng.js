/**
 * Bộ sinh số ngẫu nhiên có seed (mulberry32), trả số trong [0, 1). Dùng cho plan builder (IV-07): cùng seed ra
 * cùng kế hoạch, nên test lặp lại được và buổi lưu `plan.seed` để dựng lại kế hoạch khi cần tra cứu.
 * @param {number} seed số nguyên 32 bit
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed ngẫu nhiên mới (số nguyên 32 bit không âm). */
export function newSeed() {
  return Math.floor(Math.random() * 2 ** 32) >>> 0;
}

/** Xáo trộn Fisher–Yates theo `rng`, không đổi mảng gốc. */
export function shuffleWith(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
