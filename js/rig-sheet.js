/* Tiện ích sheet của Ghép rối (thuần dữ liệu — không DOM):
   - Nâng cấp bố cục sheet cũ (OLD_LAYOUTS, oldLayout, upgradeLayer)
   - Dựng khối mẫu (BLOCK_COLORS, blockoutSheet)
   - Đổ bóng gợi ý tĩnh theo OKLCH (shadeRamp, shadeCell), chép chi xa (copyNearToFar), soi lỗi sheet (lintSheet). */
import { rgba, hexToInt, intToHex } from './color.js';
import { buildMaterialRamp, indexPalette, intToOKLab } from './color-engine.js';
import { FAR_SHADE, PART_VI, SHEET_VI, isFarCell, nearOf, isDrawn, cellAt } from './rig-math.js';

const solid = v => (v >>> 24) > 0;
const lum = v => 0.299 * (v & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * ((v >> 16) & 255);
export const darken = (v, k) => rgba(Math.round((v & 255) * k), Math.round(((v >> 8) & 255) * k), Math.round(((v >> 16) & 255) * k), v >>> 24);
export const OUTLINE_HEX = '#251c24';

/* ---------------- bố cục sheet cũ ---------------- */
export const OLD_LAYOUTS = [
  { kind: 'body', from: [76, 103], to: [94, 121], move: [
    [[4, 1, 14, 17], 11, 3, [2, 1, 30, 29]],
    [[4, 18, 13, 33], 11, 15, [2, 30, 30, 56]],
    [[4, 34, 14, 44], -1, 47, [2, 80, 14, 92]],
    [[16, 1, 27, 18], -12, 57, [3, 57, 16, 79]],
    [[16, 19, 26, 35], 2, 39, [17, 57, 29, 78]],
    [[15, 36, 28, 44], 1, 45, [15, 80, 30, 90]],
    [[34, 1, 43, 15], 5, 1, [38, 1, 49, 18]],
    [[29, 16, 47, 61], 6, 5, [31, 18, 57, 70]],
    [[32, 62, 45, 79], 5, 10, [36, 71, 51, 90]],
    [[49, 1, 60, 18], 24, 57, [72, 57, 85, 79]],
    [[50, 19, 60, 35], 10, 39, [59, 57, 71, 78]],
    [[48, 36, 61, 44], 11, 45, [58, 80, 73, 90]],
    [[62, 1, 72, 17], 0, 3, [58, 1, 86, 29]],
    [[62, 18, 71, 33], 0, 15, [58, 30, 86, 56]],
    [[62, 34, 72, 44], 13, 47, [74, 80, 86, 92]],
    [[1, 80, 25, 102], 14, 14, [1, 94, 33, 120]],
    [[26, 80, 50, 102], 9, 14, [34, 94, 60, 120]],
    [[51, 80, 75, 102], 4, 14, [64, 94, 93, 120]],
  ] },
  { kind: 'body', from: [82, 109], to: [94, 121], move: [
    [[2, 1, 14, 19], 12, 2, [2, 1, 30, 29]],
    [[2, 20, 13, 37], 12, 12, [2, 30, 30, 56]],
    [[2, 38, 14, 50], 0, 42, [2, 80, 14, 92]],
    [[16, 1, 29, 20], -13, 56, [3, 57, 16, 79]],
    [[16, 21, 28, 39], 1, 36, [17, 57, 29, 78]],
    [[15, 40, 30, 50], 0, 40, [15, 80, 30, 90]],
    [[36, 1, 47, 17], 2, 0, [38, 1, 49, 18]],
    [[31, 18, 51, 65], 3, 2, [31, 18, 57, 70]],
    [[34, 66, 49, 85], 2, 5, [36, 71, 51, 90]],
    [[53, 1, 66, 20], 19, 56, [72, 57, 85, 79]],
    [[54, 21, 66, 39], 5, 36, [59, 57, 71, 78]],
    [[52, 40, 67, 50], 6, 40, [58, 80, 73, 90]],
    [[68, 1, 80, 19], -7, 2, [58, 1, 86, 29]],
    [[68, 20, 79, 37], -7, 12, [58, 30, 86, 56]],
    [[68, 38, 80, 50], 6, 42, [74, 80, 86, 92]],
    [[1, 86, 27, 108], 9, 8, [1, 94, 33, 120]],
    [[28, 86, 54, 108], 6, 8, [34, 94, 60, 120]],
    [[55, 86, 81, 108], 3, 8, [64, 94, 93, 120]],
  ] },
  { kind: 'body', from: [88, 109], to: [94, 121], move: [
    [[2, 1, 14, 19], 12, 2, [2, 1, 30, 29]],
    [[2, 20, 13, 37], 12, 12, [2, 30, 30, 56]],
    [[2, 38, 14, 50], 0, 42, [2, 80, 14, 92]],
    [[16, 1, 29, 20], -13, 56, [3, 57, 16, 79]],
    [[16, 21, 28, 39], 1, 36, [17, 57, 29, 78]],
    [[15, 40, 30, 50], 0, 40, [15, 80, 30, 90]],
    [[36, 1, 47, 17], 2, 0, [38, 1, 49, 18]],
    [[31, 18, 51, 65], 3, 2, [31, 18, 57, 70]],
    [[34, 66, 49, 85], 2, 5, [36, 71, 51, 90]],
    [[53, 1, 66, 20], 19, 56, [72, 57, 85, 79]],
    [[54, 21, 66, 39], 5, 36, [59, 57, 71, 78]],
    [[52, 40, 67, 50], 6, 40, [58, 80, 73, 90]],
    [[68, 1, 80, 19], -7, 2, [58, 1, 86, 29]],
    [[68, 20, 79, 37], -7, 12, [58, 30, 86, 56]],
    [[68, 38, 80, 50], 6, 42, [74, 80, 86, 92]],
    [[1, 86, 30, 108], 9, 8, [1, 94, 33, 120]],
    [[31, 86, 57, 108], 3, 8, [34, 94, 60, 120]],
    [[58, 86, 87, 108], -3, 8, [64, 94, 93, 120]],
  ] },
  { kind: 'body', from: [88, 113], to: [94, 121], move: [
    [[6, 1, 25, 29], 5, 0, [2, 1, 30, 29]],
    [[7, 30, 24, 56], 4, 0, [2, 30, 30, 56]],
    [[2, 77, 14, 89], 0, 3, [2, 80, 14, 92]],
    [[3, 57, 16, 76], 0, 0, [3, 57, 16, 79]],
    [[17, 57, 29, 75], 0, 0, [17, 57, 29, 78]],
    [[15, 77, 30, 87], 0, 3, [15, 80, 30, 90]],
    [[38, 1, 49, 17], 0, 0, [38, 1, 49, 18]],
    [[31, 18, 57, 69], 0, 0, [31, 18, 57, 70]],
    [[36, 70, 51, 89], 0, 1, [36, 71, 51, 90]],
    [[72, 57, 85, 76], 0, 0, [72, 57, 85, 79]],
    [[59, 57, 71, 75], 0, 0, [59, 57, 71, 78]],
    [[58, 77, 73, 87], 0, 3, [58, 80, 73, 90]],
    [[62, 1, 81, 29], -4, 0, [58, 1, 86, 29]],
    [[63, 30, 80, 56], -5, 0, [58, 30, 86, 56]],
    [[74, 77, 86, 89], 0, 3, [74, 80, 86, 92]],
    [[1, 90, 30, 112], 0, 4, [1, 94, 33, 120]],
    [[31, 90, 57, 112], 3, 4, [34, 94, 60, 120]],
    [[58, 90, 87, 112], 6, 4, [64, 94, 93, 120]],
  ] },
  { kind: 'body', from: [88, 114], to: [94, 121], move: [
    [[2, 1, 30, 29], 0, 0, [2, 1, 30, 29]],
    [[2, 30, 30, 56], 0, 0, [2, 30, 30, 56]],
    [[2, 77, 14, 89], 0, 3, [2, 80, 14, 92]],
    [[3, 57, 16, 76], 0, 0, [3, 57, 16, 79]],
    [[17, 57, 29, 75], 0, 0, [17, 57, 29, 78]],
    [[15, 77, 30, 87], 0, 3, [15, 80, 30, 90]],
    [[38, 1, 49, 17], 0, 0, [38, 1, 49, 18]],
    [[31, 18, 57, 70], 0, 0, [31, 18, 57, 70]],
    [[36, 71, 51, 90], 0, 0, [36, 71, 51, 90]],
    [[72, 57, 85, 76], 0, 0, [72, 57, 85, 79]],
    [[59, 57, 71, 75], 0, 0, [59, 57, 71, 78]],
    [[58, 77, 73, 87], 0, 3, [58, 80, 73, 90]],
    [[58, 1, 86, 29], 0, 0, [58, 1, 86, 29]],
    [[58, 30, 86, 56], 0, 0, [58, 30, 86, 56]],
    [[74, 77, 86, 89], 0, 3, [74, 80, 86, 92]],
    [[1, 91, 30, 113], 0, 3, [1, 94, 33, 120]],
    [[31, 91, 57, 113], 3, 3, [34, 94, 60, 120]],
    [[58, 91, 87, 113], 6, 3, [64, 94, 93, 120]],
  ] },
  { kind: 'body', from: [88, 121], to: [94, 121], move: [
    [[2, 1, 30, 29], 0, 0, [2, 1, 30, 29]],
    [[2, 30, 30, 56], 0, 0, [2, 30, 30, 56]],
    [[2, 80, 14, 92], 0, 0, [2, 80, 14, 92]],
    [[3, 57, 16, 79], 0, 0, [3, 57, 16, 79]],
    [[17, 57, 29, 78], 0, 0, [17, 57, 29, 78]],
    [[15, 80, 30, 90], 0, 0, [15, 80, 30, 90]],
    [[38, 1, 49, 17], 0, 0, [38, 1, 49, 18]],
    [[31, 18, 57, 70], 0, 0, [31, 18, 57, 70]],
    [[36, 71, 51, 90], 0, 0, [36, 71, 51, 90]],
    [[72, 57, 85, 79], 0, 0, [72, 57, 85, 79]],
    [[59, 57, 71, 78], 0, 0, [59, 57, 71, 78]],
    [[58, 80, 73, 90], 0, 0, [58, 80, 73, 90]],
    [[58, 1, 86, 29], 0, 0, [58, 1, 86, 29]],
    [[58, 30, 86, 56], 0, 0, [58, 30, 86, 56]],
    [[74, 80, 86, 92], 0, 0, [74, 80, 86, 92]],
    [[1, 94, 30, 120], 0, 0, [1, 94, 33, 120]],
    [[31, 94, 57, 120], 3, 0, [34, 94, 60, 120]],
    [[58, 94, 87, 120], 6, 0, [64, 94, 93, 120]],
  ] },
];

export const oldLayout = (kind, w, h) => OLD_LAYOUTS.find(l => l.kind === kind && l.from[0] === w && l.from[1] === h) || null;

export function upgradeLayer(L, px) {
  const [w, h] = L.from, [W, H] = L.to, out = new Uint32Array(W * H);
  const moved = (x, y) => L.move.some(([r]) => x >= r[0] && y >= r[1] && x < r[2] && y < r[3]);
  for (let y = 0; y < Math.min(h, H); y++) for (let x = 0; x < Math.min(w, W); x++) if (!moved(x, y)) out[y * W + x] = px[y * w + x];
  for (const [r, dx, dy, to = [0, 0, W, H]] of L.move) for (let y = r[1]; y < r[3]; y++) for (let x = r[0]; x < r[2]; x++) {
    const v = px[y * w + x], X = x + dx, Y = y + dy;
    if (v && X >= to[0] && Y >= to[1] && X < to[2] && Y < to[3]) out[Y * W + X] = v;
  }
  return out;
}

/* ---------------- khối mẫu (blockout) ---------------- */
export const BLOCK_COLORS = { skin: hexToInt('#f3bfa2'), cloth: hexToInt('#806f95') };

export function blockoutSheet(P, kind, { far = false } = {}) {
  const S = P.sheets[kind], [w, h] = S.size, px = new Uint32Array(w * h);
  for (const [part, c] of Object.entries(S.parts)) {
    const isFar = isFarCell(P, part);
    if (isFar && !far) continue;
    const caps = P.shapes[part]?.length ? P.shapes[part] : [];
    for (const [ax, ay, bx, by, ra, rb, mat] of caps) {
      const Ax = c.joint[0] + ax, Ay = c.joint[1] + ay, Bx = c.joint[0] + bx, By = c.joint[1] + by;
      const vx = Bx - Ax, vy = By - Ay, L2 = vx * vx + vy * vy || 1;
      for (let y = c.rect[1]; y < c.rect[3]; y++) for (let x = c.rect[0]; x < c.rect[2]; x++) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - Ax) * vx + (y + 0.5 - Ay) * vy) / L2));
        const d = Math.hypot(x + 0.5 - Ax - vx * t, y + 0.5 - Ay - vy * t);
        if (d <= ra + (rb - ra) * t) { const v = BLOCK_COLORS[mat] || BLOCK_COLORS.cloth; px[y * w + x] = isFar ? darken(v, FAR_SHADE) : v; }
      }
    }
  }
  return { w, h, px };
}

/* ---------------- đổ bóng gợi ý tĩnh ---------------- */
export const LIGHTS = { '↖': [-1, -1], '↑': [0, -1], '↗': [1, -1], '←': [-1, 0], '→': [1, 0], '↙': [-1, 1], '↓': [0, 1], '↘': [1, 1] };

export function baseColour(px, w, rect) {
  const n = new Map();
  for (let y = rect[1]; y < rect[3]; y++) for (let x = rect[0]; x < rect[2]; x++) { const v = px[y * w + x]; if (solid(v)) n.set(v, (n.get(v) || 0) + 1); }
  let best = 0, bn = 0; n.forEach((c, v) => { if (c > bn) { bn = c; best = v; } });
  return best;
}

/* Dải 3 bậc cho một màu nền dựa trên chỉ mục OKLCH thống nhất:
   - Nếu màu thuộc một dải trong bảng (kể cả màu dùng chung / màu lẻ Genesis v4) → lấy bậc tối kề và bậc sáng kề (ghìm trần vật liệu mờ ở Bậc 4, không bao giờ lọt lên #ffffff).
   - Nếu màu ngoài bảng → sinh bằng OKLCH có trần vật liệu rồi bắt cảm nhận OKLab gần nhất. */
export function shadeRamp(base, palette, tokens = {}, mat = 'Vải') {
  const hex = intToHex(base).toLowerCase(), a = base >>> 24;
  const atlas = indexPalette(palette, tokens);
  const entry = atlas.byHex.get(hex);

  if (entry) {
    const shIdx = Math.max(0, entry.idx - 1);
    const liIdx = entry.idx > entry.maxAutoStep ? entry.idx : Math.min(entry.maxAutoStep, entry.idx + 1);
    return {
      shadow: hexToInt(entry.ramp[shIdx], a),
      base,
      light: hexToInt(entry.ramp[liIdx], a),
    };
  }

  const gen = buildMaterialRamp(hex, 5, 10, mat || 'Vải', { capDiffuse: true });
  const [bL] = intToOKLab(base);
  const snap = (h, wantDarker) => {
    const raw = hexToInt(h, a);
    const [rL, ra, rb] = intToOKLab(raw);
    let best = raw, bd = Infinity;
    for (const p of palette) {
      const v = hexToInt(p, a);
      const [vL, va, vb] = intToOKLab(v);
      if (v === base) continue;
      if (!wantDarker && vL > 0.965 && bL <= 0.965) continue;
      if (wantDarker ? lum(v) >= lum(base) : lum(v) <= lum(base)) continue;
      const d = (vL - rL) ** 2 * 1.4 + (va - ra) ** 2 * 2 + (vb - rb) ** 2 * 2;
      if (d < bd) { bd = d; best = v; }
    }
    return bd < 0.035 ? best : raw;
  };
  return {
    shadow: snap(gen[1], true),
    base,
    light: bL >= 0.88 ? base : snap(gen[3], false),
  };
}

export function shadeCell(px, w, rect, light, ramp) {
  const [x0, y0, x1, y1] = rect, [lx, ly] = light, out = px.slice();
  const on = (x, y) => x >= x0 && y >= y0 && x < x1 && y < y1 && solid(px[y * w + x]);
  const run = (x, y, dx, dy) => { let n = 0; do { x += dx; y += dy; n++; } while (on(x, y)); return n; };
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (px[y * w + x] !== ramp.base) continue;
    const away = run(x, y, -lx, -ly), toward = run(x, y, lx, ly), T = away + toward - 1;
    if (away <= Math.max(1, Math.round(T * 0.34))) { if (ramp.shadow !== ramp.base) { out[y * w + x] = ramp.shadow; n++; } }
    else if (toward === 1 && T >= 4) { if (ramp.light !== ramp.base) { out[y * w + x] = ramp.light; n++; } }
  }
  return { px: out, changed: n };
}

/* ---------------- soi miếng ---------------- */
const JOINT_CHECK = ['chest', 'pelvis', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];
export function lintSheet(P, kind, px, palette) {
  const S = P.sheets[kind], [w, h] = S.size, rows = [], ok = t => rows.push(['ok', t]), warn = t => rows.push(['warn', t]);
  let outside = 0, total = 0;
  const used = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x]; if (!solid(v)) continue;
    total++; used.add(v & 0xffffff);
    if (!cellAt(P, kind, x, y)) outside++;
  }
  if (!total) { rows.push(['ok', 'Sheet ' + SHEET_VI[kind] + ' còn trống — chọn một miếng rồi vẽ vào ô của nó.']); return rows; }
  if (outside) warn('<b>' + outside + ' pixel</b> nằm ngoài mọi ô — rối không dùng tới, xoá đi cho gọn.');
  else ok('Mọi pixel đều nằm trong ô của một miếng.');
  const gaps = [], dark = [], many = [];
  for (const [part, c] of Object.entries(S.parts)) {
    const [x0, y0, x1, y1] = c.rect, cols = new Set();
    let has = false, edgeDark = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = px[y * w + x]; if (!solid(v)) continue;
      has = true; cols.add(v & 0xffffff);
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X < x0 || Y < y0 || X >= x1 || Y >= y1 || !solid(px[Y * w + X]); });
      if (edge && lum(v) < 48) edgeDark++;
    }
    if (!has) continue;
    if (cols.size > 6) many.push(PART_VI[part] + ' (' + cols.size + ')');
    if (edgeDark >= 3) dark.push(PART_VI[part]);
    if (JOINT_CHECK.includes(nearOf(P, part)) && isDrawn(P, part)) {
      const [jx, jy] = c.joint;
      let near = false;
      for (let y = Math.floor(jy - 1.5); y <= Math.ceil(jy + 1.5) && !near; y++) for (let x = Math.floor(jx - 1.5); x <= Math.ceil(jx + 1.5); x++)
        if (x >= x0 && y >= y0 && x < x1 && y < y1 && Math.hypot(x + 0.5 - jx, y + 0.5 - jy) <= 2 && solid(px[y * w + x])) { near = true; break; }
      if (!near) gaps.push(PART_VI[part]);
    }
  }
  if (gaps.length) warn('<b>Khớp trống</b> ở ' + gaps.join(', ') + ' — chỗ chấm đỏ chưa có màu, gập khớp sẽ hở một khe.');
  else ok('Khớp của mọi miếng đã vẽ đều có màu.');
  if (used.size > 16) warn('Cả sheet dùng <b>' + used.size + ' màu</b> — miếng phẳng chỉ cần 2–4 màu mỗi miếng.');
  if (many.length) warn('Miếng nhiều màu: ' + many.join(', ') + '. Vẽ phẳng, để bóng cho bước Đổ bóng.');
  if (used.size <= 16 && !many.length) ok('Số màu gọn: ' + used.size + ' màu.');
  const pal = new Set(palette.map(h => h.toLowerCase()));
  const off = [...used].filter(v => !pal.has(intToHex(v)));
  if (off.length) warn('<b>' + off.length + ' màu</b> nằm ngoài bảng màu đang chọn: ' + off.slice(0, 6).map(v =>
    '<i style="display:inline-block;width:11px;height:11px;border:1px solid var(--line);background:' + intToHex(v) + '"></i>').join(' ') + (off.length > 6 ? ' …' : ''));
  else ok('Mọi màu đều nằm trong bảng màu đang chọn.');
  if (dark.length) warn('Có vẻ đã <b>vẽ viền tay</b> ở ' + dark.join(', ') + ' — không cần: máy tự thêm viền 1 px ' + OUTLINE_HEX + ' sau khi ghép.');
  return rows;
}

/* ---------------- chép phía gần sang ô xa ---------------- */
export function copyNearToFar(P, src, dst, w, far, palette, tokens = {}) {
  const S = P.sheets.body.parts, a = S[nearOf(P, far)], b = S[far], out = dst.slice();
  const dx = Math.round(b.joint[0] - a.joint[0]), dy = Math.round(b.joint[1] - a.joint[1]);
  const atlas = indexPalette(palette, tokens), memo = new Map();
  const darker = v => {
    if (memo.has(v)) return memo.get(v);
    const hex = intToHex(v).toLowerCase(), entry = atlas.byHex.get(hex);
    const r = entry && entry.idx > 0 ? hexToInt(entry.ramp[entry.idx - 1], v >>> 24) : darken(v, FAR_SHADE);
    memo.set(v, r); return r;
  };
  for (let y = b.rect[1]; y < b.rect[3]; y++) for (let x = b.rect[0]; x < b.rect[2]; x++) out[y * w + x] = 0;
  let n = 0;
  for (let y = a.rect[1]; y < a.rect[3]; y++) for (let x = a.rect[0]; x < a.rect[2]; x++) {
    const v = src[y * w + x]; if (!solid(v)) continue;
    const X = x + dx, Y = y + dy;
    if (X < b.rect[0] || Y < b.rect[1] || X >= b.rect[2] || Y >= b.rect[3]) continue;
    out[Y * w + X] = darker(v); n++;
  }
  return { px: out, n };
}
