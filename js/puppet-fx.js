/* Các thuật toán nâng cấp cho Ghép rối (thuần tính toán, không DOM):
   1. Xoay kiểu RotSprite (Scale2x/EPX ×8 bảo toàn bảng màu) + khâu khớp phân cấp & cầu bù khớp tròn (Joint Fillet).
   2. Nội suy đường cong Monotone Hermite + unwrap góc ngắn nhất + vật lý quán tính trễ pha cho tóc/phụ kiện + vệt chém.
   3. Đổ bóng động theo tư thế (Pose-Space Lighting), bóng tiếp xúc (Contact AO) & viền chọn lọc theo dải màu (Sel-Out). */
import { rgba, hexToInt, intToHex, buildRamp } from './color.js';
import { groupColors } from './palgroups.js';

const RAD = Math.PI / 180;
const solid = v => (v >>> 24) > 0;

/* ================ 1. ROTSPRITE (EPX / SCALE2X ×8) & CẦU BÙ KHỚP ================ */

/* Một lượt EPX (Eric's Pixel Expansion / Scale2x): phóng mảng w×h lên (2w)×(2h),
   chỉ dùng đúng các mã màu có sẵn trong nguồn — không bao giờ pha màu trung gian mờ nhoè. */
export function scale2xPass(src, w, h) {
  const W = w * 2, H = h * 2, out = new Uint32Array(W * H);
  for (let y = 0; y < h; y++) {
    const yUp = y > 0 ? (y - 1) * w : y * w;
    const yCur = y * w;
    const yDn = y < h - 1 ? (y + 1) * w : y * w;
    const r0 = (y * 2) * W, r1 = r0 + W;
    for (let x = 0; x < w; x++) {
      const P = src[yCur + x];
      const A = src[yUp + x];
      const C = src[yDn + x];
      const D = x > 0 ? src[yCur + x - 1] : P;
      const B = x < w - 1 ? src[yCur + x + 1] : P;
      const x2 = x * 2;
      if (D !== B && A !== C) {
        out[r0 + x2]     = D === A ? A : P;
        out[r0 + x2 + 1] = A === B ? B : P;
        out[r1 + x2]     = D === C ? C : P;
        out[r1 + x2 + 1] = C === B ? B : P;
      } else {
        out[r0 + x2] = out[r0 + x2 + 1] = out[r1 + x2] = out[r1 + x2 + 1] = P;
      }
    }
  }
  return { px: out, w: W, h: H };
}

/* Băm nhanh FNV-1a trên vùng ô để nhớ kết quả phóng ×8 qua các khung hoạt ảnh (tránh tính lại mỗi khung). */
function hashCell(px, sw, x0, y0, x1, y1) {
  let h = 0x811c9dc5;
  for (let y = y0; y < y1; y++) {
    const row = y * sw;
    for (let x = x0; x < x1; x++) {
      h ^= px[row + x];
      h = Math.imul(h, 0x01000193);
    }
  }
  return h >>> 0;
}

const rotCache = new Map();
const ROT_SCALE = 8; // 3 lượt Scale2x: 1× → 2× → 4× → 8× (chuẩn RotSprite)

/* Cắt riêng ô [x0, y0, x1, y1] kèm vành trong suốt 1 px (không cho màu ô cạnh bên lem sang),
   rồi phóng 3 lượt Scale2x lên 8×. Vành 1 px biến thành vành 8 px ở không gian 8×. */
export function upscaledCell(sh, rect) {
  const [x0, y0, x1, y1] = rect;
  const cw = x1 - x0, ch = y1 - y0;
  const sig = hashCell(sh.px, sh.w, x0, y0, x1, y1);
  const key = `${x0},${y0},${x1},${y1}:${sig}`;
  const hit = rotCache.get(key);
  if (hit) return hit;
  if (rotCache.size > 160) rotCache.clear();

  const pw = cw + 2, ph = ch + 2;
  const pad = new Uint32Array(pw * ph);
  for (let y = 0; y < ch; y++) {
    const sr = (y0 + y) * sh.w + x0, dr = (y + 1) * pw + 1;
    for (let x = 0; x < cw; x++) pad[dr + x] = sh.px[sr + x];
  }
  let cur = { px: pad, w: pw, h: ph };
  cur = scale2xPass(cur.px, cur.w, cur.h);
  cur = scale2xPass(cur.px, cur.w, cur.h);
  cur = scale2xPass(cur.px, cur.w, cur.h);
  const res = { px: cur.px, w: cur.w, h: cur.h, pad: ROT_SCALE, scale: ROT_SCALE, x0, y0, x1, y1 };
  rotCache.set(key, res);
  return res;
}

/* Lấy mẫu kiểu RotSprite tại toạ độ liên tục (ux, uy) trên sheet:
   ánh xạ sang lưới EPX 8× với cụm 5 điểm chữ thập hẹp (±0.18 px gốc) để vừa giữ nét mảnh 1 px,
   vừa ổn định độ dày của các chi 3–5 px khi xoay nghiêng mà tuyệt đối không sinh màu lạ. */
export function sampleRotSprite(up, ux, uy) {
  const { px, w, h, pad, scale, x0, y0, x1, y1 } = up;
  if (ux < x0 || uy < y0 || ux >= x1 || uy >= y1) return 0;
  const fx = (ux - x0) * scale + pad;
  const fy = (uy - y0) * scale + pad;
  const cx = Math.floor(fx), cy = Math.floor(fy);
  if (cx < 0 || cy < 0 || cx >= w || cy >= h) return 0;

  const c0 = px[cy * w + cx];
  const d = 1; // ±1/8 px gốc quanh tâm
  const c1 = cx > d ? px[cy * w + cx - d] : c0;
  const c2 = cx + d < w ? px[cy * w + cx + d] : c0;
  const c3 = cy > d ? px[(cy - d) * w + cx] : c0;
  const c4 = cy + d < h ? px[(cy + d) * w + cx] : c0;

  // Nếu cả 5 điểm trùng nhau (phần lớn diện tích bên trong hoặc nền trống) → trả ngay không cần đếm
  if (c0 === c1 && c0 === c2 && c0 === c3 && c0 === c4) return c0;

  // Đếm đa số trên 5 điểm (tâm c0 được ưu tiên khi hoà để giữ chi tiết mảnh 1 px)
  let solidVotes = (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) + (c4 ? 1 : 0);
  if (solidVotes < 3) return 0;
  if (c0 && ((c0 === c1) + (c0 === c2) + (c0 === c3) + (c0 === c4) >= 1)) return c0;
  // Tâm vừa rơi sượt mép nhưng ≥ 3 điểm xung quanh đặc: lấy màu chiếm đa số quanh tâm
  const cand = [c1, c2, c3, c4].filter(Boolean);
  for (let i = 0; i < cand.length; i++) {
    let n = 1;
    for (let j = i + 1; j < cand.length; j++) if (cand[j] === cand[i]) n++;
    if (n >= 2) return cand[i];
  }
  return c0 || cand[0] || 0;
}

/* Đo bán kính nét vẽ thực tế vuông góc với hướng xương quanh điểm khớp/mút (px, py) trong ô.
   dir = +1 cho đầu khớp xương con (quét lùi vào thân xương con), -1 cho mút xương cha (quét lùi về thân xương cha).
   Nếu vùng quanh khớp hoàn toàn trống (2 px quanh khớp không có pixel nào) thì trả r = 0. */
export function paintedJointRadius(sh, rect, px, py, angleDeg, dir = 1) {
  if (!sh) return { r: 0, color: 0 };
  const [x0, y0, x1, y1] = rect;
  const at = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    return (ix >= x0 && iy >= y0 && ix < x1 && iy < y1) ? sh.px[iy * sh.w + ix] : 0;
  };
  const rad = angleDeg * RAD;
  const bx = Math.cos(rad) * dir, by = Math.sin(rad) * dir;
  const nx = -Math.sin(rad), ny = Math.cos(rad);

  let centerCol = 0, bestR = 0;
  for (const along of [0, 0.8, 1.6]) {
    const cx = px + bx * along, cy = py + by * along;
    let col = at(cx, cy);
    if (!solid(col)) {
      for (const s of [-0.6, 0.6]) {
        const v = at(cx + nx * s, cy + ny * s);
        if (solid(v)) { col = v; break; }
      }
    }
    if (!solid(col)) continue;
    if (!centerCol) centerCol = col;
    let pos = 0, neg = 0;
    for (let s = 0.5; s <= 5.5; s += 0.5) {
      if (solid(at(cx + nx * s, cy + ny * s))) pos = s; else break;
    }
    for (let s = 0.5; s <= 5.5; s += 0.5) {
      if (solid(at(cx - nx * s, cy - ny * s))) neg = s; else break;
    }
    bestR = Math.max(bestR, Math.min(pos, neg) + 0.45);
  }
  return centerCol ? { r: bestR, color: centerCol } : { r: 0, color: 0 };
}

/* Lấp khe gãy chữ V ở khuỷu tay / đầu gối / cổ chân khi hai xương nối tiếp trong cùng một nhóm gập góc lớn:
   chỉ điền vào pixel đang trống (gpx[o] === 0) trong vòng tròn bán kính khớp thực tế, không bao giờ đè lên chi tiết đã vẽ. */
export function fillJointBridge(gpx, gwho, W, H, kx, ky, radius, color, id) {
  if (radius < 0.9 || !color) return false;
  const R = Math.min(radius, 4.2), R2 = R * R;
  let filled = false;
  const xMin = Math.max(0, Math.floor(kx - R)), xMax = Math.min(W - 1, Math.ceil(kx + R));
  const yMin = Math.max(0, Math.floor(ky - R)), yMax = Math.min(H - 1, Math.ceil(ky + R));
  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const o = y * W + x;
      if (gpx[o]) continue;
      const dx = x + 0.5 - kx, dy = y + 0.5 - ky;
      if (dx * dx + dy * dy <= R2) {
        gpx[o] = color;
        gwho[o] = id;
        filled = true;
      }
    }
  }
  return filled;
}

/* ================ 2. CHUYỂN ĐỘNG MƯỢT (HERMITE SPLINE + TÓC TRỄ PHA + VỆT ĐÒN) ================ */

/* Mở quấn góc về cung ngắn nhất ±180° quanh góc tham chiếu `ref`. */
export const unwrapAngle = (v, ref) => ref + ((((v - ref + 180) % 360) + 360) % 360) - 180;

/* Nội suy Cubic Hermite đơn điệu từng đoạn (Fritsch–Carlson):
   - Khớp chính xác 100% tại mọi khung khoá (u = 0).
   - Tự hãm vận tốc (ease-in / ease-out) ở hai đầu biên và khung giữ dáng (d0 * d1 <= 0).
   - Không bao giờ vọt lố (overshoot) ra ngoài khoảng [min(v1, v2), max(v1, v2)], giữ an toàn tuyệt đối cho frameBox. */
export function hermiteMonotone(v0, v1, v2, v3, u) {
  if (u <= 0) return v1;
  if (u >= 1) return v2;
  const d0 = v1 - v0, d1 = v2 - v1, d2 = v3 - v2;
  const m1 = d0 * d1 <= 0 ? 0 : Math.sign(d1) * Math.min(Math.abs((d0 + d1) * 0.5), 3 * Math.abs(d0), 3 * Math.abs(d1));
  const m2 = d1 * d2 <= 0 ? 0 : Math.sign(d1) * Math.min(Math.abs((d1 + d2) * 0.5), 3 * Math.abs(d1), 3 * Math.abs(d2));
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * v2 + (u3 - u2) * m2;
}

/* Nội suy khung tại thời điểm t theo đường cong mượt + unwrap góc cho các kênh xương. */
export function frameAtSmooth(clip, t) {
  const fr = clip.frames, n = fr.length;
  if (n <= 1) return { ...fr[0], _pos: { ...(fr[0]?._pos || {}) }, _scale: { ...(fr[0]?._scale || {}) } };
  const raw = t * clip.fps;
  const f = clip.loop ? (((raw % n) + n) % n) : Math.max(0, Math.min(n - 1, raw));
  const i1 = Math.min(Math.floor(f), n - 1), u = f - i1;
  const idx = k => clip.loop ? (((k % n) + n) % n) : Math.max(0, Math.min(n - 1, k));
  const p0 = fr[idx(i1 - 1)], p1 = fr[i1], p2 = fr[idx(i1 + 1)], p3 = fr[idx(i1 + 2)];

  const interpScalar = (a0, a1, a2, a3, isAngle) => {
    if (!isAngle) return hermiteMonotone(a0, a1, a2, a3, u);
    const u0 = unwrapAngle(a0, a1);
    const u2 = unwrapAngle(a2, a1);
    const u3 = unwrapAngle(a3, u2);
    return hermiteMonotone(u0, a1, u2, u3, u);
  };
  const interpVal = (a0, a1, a2, a3, isAngle) => Array.isArray(a1)
    ? a1.map((_, c) => interpScalar(a0?.[c] ?? a1[c], a1[c], a2?.[c] ?? a1[c], a3?.[c] ?? a2?.[c] ?? a1[c], false))
    : interpScalar(a0 ?? a1, a1, a2 ?? a1, a3 ?? a2 ?? a1, isAngle);

  const out = {};
  const keys = new Set([...Object.keys(p1), ...Object.keys(p2)]);
  for (const k of keys) {
    if (k === '_pos' || k === '_scale') continue;
    const v1 = p1[k] ?? (k === '_move' ? [0, 0] : 0);
    if (typeof v1 === 'number' || Array.isArray(v1)) {
      out[k] = interpVal(p0[k], v1, p2[k], p3[k], k !== '_move');
    }
  }
  for (const [key, rest] of [['_pos', [0, 0]], ['_scale', 1]]) {
    const A0 = p0[key] || {}, A1 = p1[key] || {}, A2 = p2[key] || {}, A3 = p3[key] || {}, o = {};
    for (const m of new Set([...Object.keys(A0), ...Object.keys(A1), ...Object.keys(A2), ...Object.keys(A3)])) {
      o[m] = interpVal(A0[m] ?? rest, A1[m] ?? rest, A2[m] ?? rest, A3[m] ?? rest, false);
    }
    out[key] = o;
  }
  return out;
}

/* Tính trường biến dạng sóng trễ pha cho các ô gắn trên đầu (hair_back, hair_front, accessory):
   dựa trên độ trễ quán tính của khớp đầu qua thời gian + kênh `ponytail` sẵn có trong clip.
   Phần chân tóc quanh hộp sọ được khoá chặt (weight = 0), càng xa về phía đuôi tóc / dải mũ càng uốn mềm. */
export function computeHairSway(P, jointsFn, frameFn, clip, t) {
  if (!clip) return null;
  const dur = clip.frames.length / clip.fps;
  const timeAt = dt => clip.loop ? ((((t - dt) % dur) + dur) % dur) : Math.max(0, t - dt);
  const f0 = frameFn(clip, t), f1 = frameFn(clip, timeAt(0.07)), f2 = frameFn(clip, timeAt(0.14));
  const j0 = jointsFn(P, f0).head, j1 = jointsFn(P, f1).head, j2 = jointsFn(P, f2).head;
  if (!j0 || !j1 || !j2) return null;

  // Vecto trễ trong hệ toạ độ thế giới (nơi đầu từng ở 70ms / 140ms trước so với hiện tại)
  const wdx1 = j1[0] - j0[0], wdy1 = j1[1] - j0[1];
  const wdx2 = j2[0] - j0[0], wdy2 = j2[1] - j0[1];
  const headAngle = Math.atan2(j0[3] - j0[1], j0[2] - j0[0]) / RAD;
  const headTurn = headAngle - (P.part_angle.head ?? -94.19);
  const co = Math.cos(headTurn * RAD), si = Math.sin(headTurn * RAD);

  // Đổi vecto trễ từ thế giới sang hệ trục của ô Đầu trên sheet
  const ldx1 = wdx1 * co + wdy1 * si, ldy1 = -wdx1 * si + wdy1 * co;
  const ldx2 = wdx2 * co + wdy2 * si, ldy2 = -wdx2 * si + wdy2 * co;

  // Góc đuôi tóc trong clip (run = -30..-40°, jump = -25..+35°): âm = bay về phía sau (x âm trên sheet)
  const pony0 = f0.ponytail || 0, pony1 = f1.ponytail || 0;
  const ponyRad = ((pony0 * 0.65 + pony1 * 0.35) * 0.085); // quy đổi sang pixel dời mềm ở ngọn tóc
  const rotLag = unwrapAngle(Math.atan2(j1[3] - j1[1], j1[2] - j1[0]) / RAD, headAngle) - headAngle;

  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  const midX = clamp(ldx1 * 0.85 + ponyRad * 0.55 - rotLag * 0.05, 2.4);
  const midY = clamp(ldy1 * 0.75 + Math.abs(ponyRad) * 0.18, 2.0);
  const tipX = clamp(ldx2 * 1.15 + ponyRad * 1.05 - rotLag * 0.09, 3.6);
  const tipY = clamp(ldy2 * 0.95 + Math.abs(ponyRad) * 0.32, 2.6);

  if (Math.hypot(midX, midY, tipX, tipY) < 0.08) return null;
  const sc = P.shapes?.head?.[0] || [-0.9, -12.28, -0.9, -12.28, 12.04];
  return { midX, midY, tipX, tipY, skull: [sc[0], sc[1]], skullR: sc[4] || 12 };
}

/* Cho toạ độ cục bộ (ux, uy) trên sheet Đầu của miếng `part`, trả về toạ độ nguồn đã trừ độ lệch bay của tóc/phụ kiện. */
export function sampleHairCoord(part, ux, uy, jx, jy, rect, hair) {
  if (!hair) return [ux, uy];
  const scx = jx + hair.skull[0], scy = jy + hair.skull[1];
  const rx = ux - scx, ry = uy - scy;
  const distSkull = Math.hypot(rx, ry);

  let u = 0, scale = 1;
  if (part === 'hair_back') {
    // Khoá chặt vùng sọ trên-trước; chỉ uốn phần đuôi tóc vươn ra sau (rx < -5) hoặc rủ xuống gáy/vai (ry > -2)
    if (distSkull < hair.skullR * 0.78 && ry < -1 && rx > -7) return [ux, uy];
    const back = Math.max(0, (-rx - 5) / 13);
    const down = Math.max(0, (ry + 1) / 14);
    u = Math.min(1.25, Math.hypot(back, down));
    scale = 1.0;
  } else if (part === 'hair_front') {
    // Tóc mái / tóc mai: khoá đỉnh đầu, chỉ đung đưa nhẹ phần lọn mai rủ xuống dưới tai (ry > 0)
    if (ry <= 0) return [ux, uy];
    u = Math.min(1, ry / 13);
    scale = 0.38;
  } else if (part === 'accessory') {
    // Phụ kiện (dải lụa, mũ rộng, lông vũ): khoá sát sọ, chỉ rung nhẹ phần vươn xa hộp sọ
    if (distSkull <= hair.skullR * 1.02) return [ux, uy];
    u = Math.min(1, (distSkull - hair.skullR * 1.02) / 10);
    scale = 0.45;
  } else {
    return [ux, uy];
  }
  if (u <= 0.01) return [ux, uy];

  // Giảm nhẹ sát mép ô 1.5 px để không bị cắt cụt đột ngột ở viền ô
  const [x0, y0, x1, y1] = rect;
  const edge = Math.min(ux - x0, x1 - ux, uy - y0, y1 - uy);
  const guard = edge < 1.5 ? Math.max(0, edge / 1.5) : 1;

  const s = Math.min(1, u);
  const w1 = s * s * (3 - 2 * s);
  const w2 = u > 0.5 ? ((u - 0.5) / 0.75) ** 2 : 0;
  const dx = (hair.midX * w1 * (1 - w2 * 0.5) + hair.tipX * w2) * scale * guard;
  const dy = (hair.midY * w1 * (1 - w2 * 0.5) + hair.tipY * w2) * scale * guard;
  return [ux - dx, uy - dy];
}

/* ================ 3. ĐỔ BÓNG ĐỘNG TƯ THẾ, BÓNG TIẾP XÚC (AO) & VIỀN CHỌN LỌC (SEL-OUT) ================ */

const lum = v => 0.299 * (v & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * ((v >> 16) & 255);
const distRgb = (a, b) => {
  const dr = (a & 255) - (b & 255), dg = ((a >> 8) & 255) - ((b >> 8) & 255), db = ((a >> 16) & 255) - ((b >> 16) & 255);
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
};
const mixRgba = (a, b, t) => rgba(
  Math.round((a & 255) * (1 - t) + (b & 255) * t),
  Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t),
  Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t),
  (a >>> 24) || 255
);

const SNAP_SAT = 0.3;       // màu trong bảng rực hơn màu cần tìm quá chừng này (độ bão hoà 0–1) thì không bám vào
const satOf = v => { const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, mx = Math.max(r, g, b); return mx ? (mx - Math.min(r, g, b)) / mx : 0; };
const stylistCache = new Map();
// màu tối hơn DARK_LUM (độ sáng 0–255) đổ bóng / bắt sáng một bậc nhỏ (darkStep); DARK_HUE: lệch màu tối đa (distRgb)
const DARK_LUM = 100, DARK_STEP = 18, DARK_HUE = 1500;

/* Tạo bộ tra cứu dải màu có nhớ đệm cho một bảng màu + token chất liệu:
   - darker(v, steps): lùi `steps` bậc về phía bóng mát trên dải màu (bám chặt bảng màu nếu có).
   - lighter(v, steps): tiến `steps` bậc về phía sáng ấm trên dải màu.
   - selOutline(v, litDot): chọn màu viền chọn lọc (Sel-Out) đậm màu chất liệu ở phía đón sáng, neo tối sâu ở phía khuất sáng. */
export function createPaletteStylist(palette = [], tokens = {}, outlineHex = '#251c24') {
  const cacheKey = palette.join(',') + '|' + outlineHex + '|' + JSON.stringify(tokens);     // nội dung token, không chỉ số lượng
  if (stylistCache.has(cacheKey)) return stylistCache.get(cacheKey);
  if (stylistCache.size > 24) stylistCache.clear();

  const outlineInt = hexToInt(outlineHex);
  const groups = groupColors(palette, tokens).filter(g => g.group !== 'Khác');
  const palInts = palette.map(h => hexToInt(h));
  const darkMemo = new Map(), lightMemo = new Map(), outMemo = new Map();

  /* Màu gần `target` nhất trong bảng, ưu tiên phía tối hơn (hoặc sáng hơn) `boundCol`. Có bảng màu thì kết quả luôn
     là một màu của bảng: màu trộn / màu sinh ra mà để nguyên thì hình xuất lọt màu ngoài bảng (đã đo: 12 tông gần đen,
     6% số pixel). Không có màu nào ở đúng phía thì lấy màu gần nhất của cả bảng. Không có bảng thì giữ màu sinh ra. */
  const snapPalette = (target, boundCol, wantDarker) => {
    if (!palInts.length) return target;
    const baseLum = lum(boundCol), a = target >>> 24, tSat = satOf(target);
    let best = 0, bd = Infinity, any = 0, ad = Infinity;
    for (const p of palInts) {
      const d = distRgb(p, target);
      if (d < ad) { ad = d; any = p; }
      if (wantDarker ? lum(p) >= baseLum - 1 : lum(p) <= baseLum + 1) continue;
      // không nhận màu rực hơn hẳn màu cần tìm: vải gần đen mà chỉ còn tím than, chàm ở phía tối hơn thì thà dùng màu viền
      if (satOf(p) > tSat + SNAP_SAT) continue;
      if (d < bd) { bd = d; best = p; }
    }
    const outlineOk = wantDarker && palInts.includes(outlineInt) && lum(outlineInt) < baseLum - 1;
    const hit = bd < Infinity ? best : outlineOk ? outlineInt : any;
    return ((hit & 0xffffff) | (a << 24)) >>> 0;
  };

  /* Màu tối (anh, 2026-12-03 "làm lại màu đổ bóng cho các màu tối"): theo nhóm bảng màu thì vải tối lùi một bậc là
     ra đúng màu viền (bóng lẫn vào viền), tiến một bậc thì nhảy vọt sang xám sáng. Màu tối đổi một bậc nhỏ, giữ sắc:
     bóng sáng hơn màu viền, sáng chỉ nhích DARK_STEP·1.8 độ sáng; trong bảng không có màu nào vừa thì để nguyên. */
  const outLum = lum(outlineInt);
  const darkStep = (v, dir) => {
    const L = lum(v), a = v >>> 24, D = Math.max(10, Math.min(DARK_STEP, L * 0.3));
    const ch = [v & 255, (v >> 8) & 255, (v >> 16) & 255], mx = Math.max(1, ...ch);
    const t = ch.map(c => Math.max(0, Math.min(255, Math.round(dir < 0 ? c * (1 - D / Math.max(L, 1)) : c + D * (0.5 + c / (2 * mx))))));
    const target = rgba(t[0], t[1], t[2], a || 255);
    if (!palInts.length) return target;
    const lo = dir < 0 ? Math.max(outLum + 3, L - D * 1.8) : L + 4, hi = dir < 0 ? L - 3 : L + D * 1.8;
    let best = v, bd = DARK_HUE;
    for (const p of palInts) {
      const pl = lum(p);
      if (p === outlineInt || pl < lo || pl > hi) continue;
      const d = distRgb(p, target);
      if (d < bd) { bd = d; best = ((p & 0xffffff) | (a << 24)) >>> 0; }
    }
    return best;
  };

  const findGroup = hex => {
    const g = groups.find(item => item.colors.includes(hex));
    return g ? { colors: g.colors, idx: g.colors.indexOf(hex) } : null;
  };

  const darker = (v, steps = 1) => {
    if (!solid(v)) return 0;
    const k = `${v}:${steps}`;
    if (darkMemo.has(k)) return darkMemo.get(k);
    const a = v >>> 24, hex = intToHex(v), g = findGroup(hex);
    let res;
    if (steps === 1 && lum(v) < DARK_LUM) res = darkStep(v, -1);
    else if (g && g.idx - steps >= 0) {
      res = hexToInt(g.colors[g.idx - steps], a);
    } else if (g && g.idx > 0 && steps > g.idx) {
      const darkest = hexToInt(g.colors[0], a);
      const raw = mixRgba(darkest, outlineInt, Math.min(0.65, 0.35 * (steps - g.idx)));
      res = snapPalette(raw, darkest, true);
    } else {
      const ramp = buildRamp(hex, 5, 22, 'Vải');
      const raw = hexToInt(ramp[steps >= 2 ? 0 : 1], a);
      res = snapPalette(raw, v, true);
    }
    darkMemo.set(k, res);
    return res;
  };

  const lighter = (v, steps = 1) => {
    if (!solid(v)) return 0;
    const k = `${v}:${steps}`;
    if (lightMemo.has(k)) return lightMemo.get(k);
    const a = v >>> 24, hex = intToHex(v), g = findGroup(hex);
    let res;
    if (steps === 1 && lum(v) < DARK_LUM) res = darkStep(v, 1);
    else if (g && g.idx + steps < g.colors.length) {
      res = hexToInt(g.colors[g.idx + steps], a);
    } else if (g && g.idx < g.colors.length - 1) {
      res = hexToInt(g.colors[g.colors.length - 1], a);
    } else {
      const ramp = buildRamp(hex, 5, 20, 'Vải');
      const raw = hexToInt(ramp[steps >= 2 ? 4 : 3], a);
      res = snapPalette(raw, v, false);
    }
    lightMemo.set(k, res);
    return res;
  };

  const selOutline = (v, litDot = 0) => {
    // litDot được lượng tử thành 3 mức: 1 (đón nắng), 0 (trung gian), -1 (khuất nắng / đáy chân)
    const band = litDot > 0.2 ? 1 : litDot < -0.2 ? -1 : 0;
    const k = `${v}:${band}`;
    if (outMemo.has(k)) return outMemo.get(k);
    if (band < 0) {
      // Cạnh khuất sáng / sát đất: neo về màu viền sâu hoặc pha 75% về viền sâu để giữ trọng lực nhân vật
      const d3 = darker(v, 3);
      const raw = lum(d3) <= lum(outlineInt) + 18 ? d3 : snapPalette(mixRgba(d3, outlineInt, 0.72), d3, true);
      const res = lum(raw) > 58 ? outlineInt : raw;
      outMemo.set(k, res);
      return res;
    }
    const d2 = darker(v, band > 0 ? 2 : 3);
    // Đảm bảo viền ở cạnh sáng vẫn đủ độ tương phản (lum <= 92) để nhân vật không chìm vào nền sáng
    let res = d2;
    if (lum(res) > 92) {
      const pulled = mixRgba(res, outlineInt, band > 0 ? 0.48 : 0.65);
      res = snapPalette(pulled, res, true);
      if (lum(res) > 98) res = snapPalette(mixRgba(res, outlineInt, 0.55), res, true);
    }
    outMemo.set(k, res);
    return res;
  };

  const api = { darker, lighter, selOutline, outlineInt, key: cacheKey };
  stylistCache.set(cacheKey, api);
  return api;
}

const flatCellCache = new Map();

/* Tìm tập các màu mảng phẳng đủ lớn trong từng ô của sheet để áp đổ bóng động sau khi xoay:
   - Giữ nguyên mắt, miệng, cúc áo, viền vàng mảnh (< 10 px hoặc < 18% diện tích ô).
   - Nếu một chất liệu trên ô đã được người vẽ chia sẵn đủ cả 3 bậc (shadow + base + light đều ≥ 10%),
     coi như ô đã tô khối tay thủ công và không ghi đè chồng lên. */
export function eligibleFlatColors(P, sh, kind, stylist) {
  if (!sh) return new Map();
  // Băm MỌI pixel: bỏ cách quãng thì hai phần ba số nét vừa vẽ không đổi khoá, bóng động cứ dùng tập màu cũ.
  // Khoá gồm cả bảng màu (stylist.key): tập màu tính bằng darker / lighter của đúng bảng đó.
  let totalSig = 0x811c9dc5;
  for (let i = 0; i < sh.px.length; i++) {
    totalSig ^= sh.px[i];
    totalSig = Math.imul(totalSig, 0x01000193);
  }
  const key = `${kind}:${sh.w}x${sh.h}:${totalSig >>> 0}:${stylist.key ?? ''}`;
  if (flatCellCache.has(key)) return flatCellCache.get(key);
  if (flatCellCache.size > 48) flatCellCache.clear();

  const perPart = new Map();
  const parts = P.sheets[kind]?.parts || {};
  for (const [part, c] of Object.entries(parts)) {
    const [x0, y0, x1, y1] = c.rect;
    const counts = new Map();
    let area = 0;
    for (let y = y0; y < y1; y++) {
      const row = y * sh.w;
      for (let x = x0; x < x1; x++) {
        const v = sh.px[row + x];
        if (!solid(v)) continue;
        area++;
        counts.set(v, (counts.get(v) || 0) + 1);
      }
    }
    const set = new Set();
    if (area >= 8) {
      for (const [col, cnt] of counts.entries()) {
        if (cnt < Math.max(6, area * 0.18)) continue;
        const shCol = stylist.darker(col, 1), liCol = stylist.lighter(col, 1);
        const hasManual3Tone = shCol !== col && liCol !== col &&
          (counts.get(shCol) || 0) >= area * 0.1 && (counts.get(liCol) || 0) >= area * 0.08;
        if (!hasManual3Tone) {
          set.add(col);
          set.add(stylist.darker(col, 1)); // hỗ trợ cả mảng chi phía xa đã hạ 1 bậc màu
        }
      }
    }
    perPart.set(part, set);
  }
  flatCellCache.set(key, perPart);
  return perPart;
}

/* Đổ bóng động ngay trong không gian tư thế (sau khi miếng đã quay theo xương):
   ánh sáng luôn chiếu nhất quán theo vector thế giới `light = [lx, ly]` dù tay chân giơ ngược lên trời.
   Chi phía xa (`isGroupFar`) chỉ nhận bóng khối chứ không bật viền sáng rim-light để tách lớp xa/gần rõ ràng. */
export function shadePoseGroup(gpx, gwho, gsrc, W, H, light, stylist, allowById, isGroupFar = false) {
  if (!light) return;
  const [lx, ly] = light;
  if (!lx && !ly) return;
  const copy = gpx.slice();
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && copy[y * W + x] !== 0;
  const run = (x, y, dx, dy) => {
    let n = 0;
    do { x += dx; y += dy; n++; } while (on(x, y));
    return n;
  };
  const DOT_OR_TIP = 1 | 2; // khớp với TIP=1, DOT=2 trong puppet.js: không đè lên chấm mắt / mũi nhọn

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, v = copy[i];
      if (!v || (gsrc[i] & DOT_OR_TIP)) continue;
      const allow = allowById.get(gwho[i]);
      if (!allow || !allow.has(v)) continue;
      const away = run(x, y, -lx, -ly);
      const toward = run(x, y, lx, ly);
      const T = away + toward - 1;
      if (T < 3) continue;
      if (away <= Math.min(4, Math.max(1, Math.round(T * 0.26)))) {
        gpx[i] = stylist.darker(v, 1);
      } else if (!isGroupFar && toward === 1 && T >= 4) {
        gpx[i] = stylist.lighter(v, 1);
      }
    }
  }
}

/* Đổ bóng tiếp xúc 1 px (Contact Ambient Occlusion) khi nhóm trên `gpx` đè lên các nhóm đã vẽ `out`:
   cằm/đầu đổ bóng xuống cổ & ngực, tóc mái đổ bóng xuống trán, tay gần đổ bóng nhẹ lên thân, áo đổ bóng xuống đùi.
   Gọi SAU khi nhóm đã kẻ viền máy. `lined[i]` = pixel vừa được nhóm này kẻ viền: bóng rơi xuống pixel kế tiếp bên
   ngoài viền đó. (Tô trước khi kẻ viền thì viền vẽ đè đúng lên hàng pixel vừa tô: đã đo, mất 71% số pixel bóng.) */
/* `skip`: miếng (1 + chỉ số) không nhận bóng — opt.noShade của bake: tắt bóng một miếng là tắt cả bóng tiếp xúc rơi lên nó */
export function applyContactAO(out, who, gpx, gwho, W, H, light, stylist, lined = null, skip = null) {
  const [lx, ly] = light || [-1, -1];
  const sxStep = lx === 0 ? 0 : -Math.sign(lx);
  const syStep = ly === 0 ? 1 : -Math.sign(ly);
  const touched = new Uint8Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!gpx[i]) continue;
      const myPart = gwho[i];
      // Dò hướng khuất sáng chính và hướng trọng lực thẳng đứng dưới mép (cho cằm, tóc mái, gấu áo)
      for (const [dx, dy] of [[sxStep, syStep], [0, 1]]) {
        if (!dx && !dy) continue;
        let tx = x + dx, ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        let ti = ty * W + tx;
        if (gpx[ti]) continue;
        if (lined && lined[ti]) {                     // viền của chính nhóm này: bước qua nó
          tx += dx; ty += dy;
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
          ti = ty * W + tx;
          if (gpx[ti] || lined[ti]) continue;
        }
        if (touched[ti]) continue;
        const underWho = who[ti];
        // Chỉ đổ bóng lên pixel thịt/vải của nhóm khác (who > 0), không đè lên pixel viền (who === 0) hoặc cùng một miếng tách đôi
        if (!underWho || underWho === myPart || !out[ti] || skip?.has(underWho)) continue;
        out[ti] = stylist.darker(out[ti], 1);
        touched[ti] = 1;
      }
    }
  }
}

/* Tính màu viền chọn lọc (Sel-Out) tại ô trống `(x, y)` bao quanh nhóm `gpx`:
   dựa trên trung bình màu hàng xóm trong `gpx` và pháp tuyến hướng ra ngoài so với nguồn sáng `light`. */
export function computeSelOutPixel(x, y, W, H, gpx, gwho, out, who, names, light, stylist) {
  const [lx, ly] = light || [-1, -1];
  const lLen = Math.hypot(lx, ly) || 1;
  let nx = 0, ny = 0, bestCol = 0, bestPart = 0;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const j = yy * W + xx, c = gpx[j];
    if (!c) continue;
    // Vector từ pixel bên trong (xx, yy) hướng ra pixel viền (x, y) là (-dx, -dy)
    nx -= dx;
    ny -= dy;
    if (!bestCol || lum(c) < lum(bestCol)) {
      bestCol = c;
      bestPart = gwho[j];
    }
  }
  if (!bestCol) return stylist.outlineInt;

  const idx = y * W + x;
  // Mép tóc mái / phụ kiện nằm đè trực tiếp trên khuôn mặt (`head`): dùng bóng da mềm 1 bậc thay vì kẻ vạch tối cắt ngang mặt!
  if (out[idx] && who[idx] > 0) {
    const underName = names[who[idx] - 1];
    const overName = bestPart ? names[bestPart - 1] : '';
    if (underName === 'head' && (overName === 'hair_front' || overName === 'accessory')) {
      return stylist.darker(out[idx], 1);
    }
    // Các đường giao nội bộ khác (như tay đè lên ngực): dùng viền màu sẫm theo chất liệu thay cho màu đen cứng
    return stylist.selOutline(bestCol, -0.1);
  }

  const nLen = Math.hypot(nx, ny) || 1;
  const dot = (nx * lx + ny * ly) / (nLen * lLen);
  return stylist.selOutline(bestCol, dot);
}


