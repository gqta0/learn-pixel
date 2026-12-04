/* Toán khung xương, nội suy chuyển động mượt Hermite, vật lý vạt áo & quán tính tóc của Ghép rối.
   Thuần tính toán — không DOM — để kiểm thử trực tiếp trên Node. */
import { hexToInt } from './color.js';
import { buildMaterialRamp } from './color-engine.js';

const RAD = Math.PI / 180;

export const FAR_SHADE = 0.8;                     // tay, chân phía xa dùng lại miếng phía gần, tối đi
export const PART_VI = {
  head: 'Đầu', hair_back: 'Tóc sau', hair_front: 'Tóc trước', accessory: 'Phụ kiện',
  chest: 'Ngực', pelvis: 'Hông', neck: 'Cổ', upper_arm: 'Bắp tay', forearm: 'Cẳng tay', hand: 'Bàn tay',
  thigh: 'Đùi', shin: 'Cẳng chân', foot: 'Bàn chân',
  far_upper_arm: 'Bắp tay xa', far_forearm: 'Cẳng tay xa', far_hand: 'Bàn tay xa',
  far_thigh: 'Đùi xa', far_shin: 'Cẳng chân xa', far_foot: 'Bàn chân xa',
  flap_back: 'Vạt sau', flap_right: 'Vạt phải', flap_left: 'Vạt trái',
};
export const SHEET_VI = { head: 'Đầu', body: 'Thân' };

/* ================ 1. NỘI SUY CHUYỂN ĐỘNG MƯỢT (HERMITE ĐƠN ĐIỆU) & QUÁN TÍNH TÓC ================ */

/* Mở quấn góc về cung ngắn nhất ±180° quanh góc tham chiếu `ref`. */
export const unwrapAngle = (v, ref) => ref + ((((v - ref + 180) % 360) + 360) % 360) - 180;

/* Nội suy Cubic Hermite đơn điệu từng đoạn (Fritsch–Carlson):
   - Khớp chính xác 100% tại mọi khung khoá (u = 0).
   - Tự hãm vận tốc (ease-in / ease-out) ở hai đầu biên và khung giữ dáng (d0 * d1 <= 0).
   - Không bao giờ vọt lố ra ngoài khoảng [min(v1, v2), max(v1, v2)], giữ an toàn tuyệt đối cho frameBox. */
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

/* Tính trường biến dạng sóng trễ pha cho các ô gắn trên đầu (hair_back, hair_front, accessory). */
export function computeHairSway(P, jointsFn, frameFn, clip, t) {
  if (!clip) return null;
  const dur = clip.frames.length / clip.fps;
  const timeAt = dt => clip.loop ? ((((t - dt) % dur) + dur) % dur) : Math.max(0, t - dt);
  const f0 = frameFn(clip, t), f1 = frameFn(clip, timeAt(0.07)), f2 = frameFn(clip, timeAt(0.14));
  const j0 = jointsFn(P, f0).head, j1 = jointsFn(P, f1).head, j2 = jointsFn(P, f2).head;
  if (!j0 || !j1 || !j2) return null;

  const wdx1 = j1[0] - j0[0], wdy1 = j1[1] - j0[1];
  const wdx2 = j2[0] - j0[0], wdy2 = j2[1] - j0[1];
  const headAngle = Math.atan2(j0[3] - j0[1], j0[2] - j0[0]) / RAD;
  const headTurn = headAngle - (P.part_angle.head ?? -94.19);
  const co = Math.cos(headTurn * RAD), si = Math.sin(headTurn * RAD);

  const ldx1 = wdx1 * co + wdy1 * si, ldy1 = -wdx1 * si + wdy1 * co;
  const ldx2 = wdx2 * co + wdy2 * si, ldy2 = -wdx2 * si + wdy2 * co;

  const pony0 = f0.ponytail || 0, pony1 = f1.ponytail || 0;
  const ponyRad = (pony0 * 0.65 + pony1 * 0.35) * 0.085;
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

export function sampleHairCoord(part, ux, uy, jx, jy, rect, hair) {
  if (!hair) return [ux, uy];
  const scx = jx + hair.skull[0], scy = jy + hair.skull[1];
  const rx = ux - scx, ry = uy - scy;
  const distSkull = Math.hypot(rx, ry);

  let u = 0, scale = 1;
  if (part === 'hair_back') {
    if (distSkull < hair.skullR * 0.78 && ry < -1 && rx > -7) return [ux, uy];
    const back = Math.max(0, (-rx - 5) / 13);
    const down = Math.max(0, (ry + 1) / 14);
    u = Math.min(1.25, Math.hypot(back, down));
    scale = 1.0;
  } else if (part === 'hair_front') {
    if (ry <= 0) return [ux, uy];
    u = Math.min(1, ry / 13);
    scale = 0.38;
  } else if (part === 'accessory') {
    if (distSkull <= hair.skullR * 1.02) return [ux, uy];
    u = Math.min(1, (distSkull - hair.skullR * 1.02) / 10);
    scale = 0.45;
  } else {
    return [ux, uy];
  }
  if (u <= 0.01) return [ux, uy];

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

/* ================ 2. TƯ THẾ XƯƠNG, VẠT ÁO & ĐẶT MIẾNG ================ */

export function frameAt(clip, t, opt = {}) {
  if (opt?.smooth) return frameAtSmooth(clip, t);
  const fr = clip.frames, n = fr.length, f = t * clip.fps, i = Math.floor(f), u = f - i;
  const a = fr[Math.min(i, n - 1)], b = fr[clip.loop ? (i + 1) % n : Math.min(i + 1, n - 1)];
  const mix = (x, y) => Array.isArray(x) ? x.map((p, k) => p + (y[k] - p) * u) : x + (y - x) * u;
  const out = {};
  for (const [k, v] of Object.entries(a)) if (typeof v === 'number' || Array.isArray(v)) out[k] = mix(v, b[k] ?? v);
  for (const [key, rest] of [['_pos', [0, 0]], ['_scale', 1]]) {
    const A = a[key] || {}, B = b[key] || {}, o = {};
    for (const m of new Set([...Object.keys(A), ...Object.keys(B)])) o[m] = mix(A[m] ?? rest, B[m] ?? rest);
    out[key] = o;
  }
  return out;
}
export const keyPose = (clip, i) => frameAt(clip, i / clip.fps);

export function joints(P, f) {
  const world = {}, out = {};
  for (const b of P.bones) {
    const off = b.parent ? (f._pos?.[b.name] || [0, 0]) : (f._move || [0, 0]);
    const x = b.pos[0] + off[0], y = b.pos[1] + off[1];
    const [px, py, prot, ps] = b.parent ? world[b.parent] : [0, 0, 0, 1];
    const c = Math.cos(prot * RAD), s = Math.sin(prot * RAD);
    const jx = px + (x * c - y * s) * ps, jy = py + (x * s + y * c) * ps;
    const rot = prot + (f[b.name] || 0), sc = ps * (f._scale?.[b.name] ?? 1);
    world[b.name] = [jx, jy, rot, sc];
    const a = (rot + b.angle) * RAD;
    out[b.name] = [jx, jy, jx + Math.cos(a) * b.length * sc, jy + Math.sin(a) * b.length * sc];
  }
  return out;
}

export const sheetOf = (P, part) => P.sheets.head.parts[part] ? 'head' : 'body';
export const isFarCell = (P, part) => !!P.far_parts?.[part];
export const nearOf = (P, part) => P.far_parts?.[part] || part;
export const farCellOf = (P, near) => Object.keys(P.far_parts || {}).find(k => P.far_parts[k] === near) || null;
export function partsOf(P) { return [...Object.keys(P.sheets.head.parts), ...Object.keys(P.sheets.body.parts)]; }

export const isFlap = (P, part) => !!P.flaps?.parts[part];
function thighAngle(pose, which) {
  const a = b => { const [ax, ay, bx, by] = pose[b]; let v = ((Math.atan2(by - ay, bx - ax) / RAD) % 360 + 360) % 360; return v > 270 ? v - 360 : v; };
  const near = a('near_thigh'), far = a('far_thigh');
  return which === 'near' ? near : which === 'far' ? far : Math.max(near, far);
}

export function flapPoints(P, clip, t, opt = {}) {
  const F = P.flaps; if (!F) return {};
  const dur = clip.frames.length / clip.fps;
  const at = dt => joints(P, frameAt(clip, clip.loop ? (((t - dt) % dur) + dur) % dur : Math.max(0, t - dt), opt));
  const past = [1, 2, 3].map(i => at(F.lag * i)), hip = at(0).pelvis;
  const out = {};
  for (const [name, { follows, hinge }] of Object.entries(F.parts)) {
    const away = Math.min(1, Math.abs(thighAngle(past[0], follows) - 90) / 75);
    const seg = (F.rest_length + (F.short_length - F.rest_length) * away) / 3;
    const pts = [[hip[0] + hinge[0], hip[1] + hinge[1]]];
    for (let i = 0; i < 3; i++) {
      const a = (90 + F.follow[i] * (thighAngle(past[i], follows) - 90)) * RAD, [px, py] = pts[pts.length - 1];
      let x = px + Math.cos(a) * seg, y = py + Math.sin(a) * seg;
      if (y > F.ground) {
        y = Math.max(F.ground, py);
        const reach = Math.sqrt(Math.max(seg * seg - (y - py) ** 2, 0));
        x = px + (Math.cos(a) >= 0 ? reach : -reach);
      }
      pts.push([x, y]);
    }
    out[name] = pts;
  }
  return out;
}

export const FLAP_FLAT = 0.2;
export const FOLD_BEND = 0.12, FOLD_DEEP = 0.5;
const foldMemo = new Map();
const hexOfInt = v => '#' + [v & 255, (v >> 8) & 255, (v >> 16) & 255].map(n => n.toString(16).padStart(2, '0')).join('');

/* Đậm thêm một bậc trên dải màu OKLCH sinh theo chất liệu Vải (thay cho buildRamp HSL cũ). */
export function clothDarker(v) {
  if (!foldMemo.has(v)) {
    const ramp = buildMaterialRamp(hexOfInt(v), 5, 10, 'Vải', { capDiffuse: true });
    foldMemo.set(v, hexToInt(ramp[1], v >>> 24));
  }
  return foldMemo.get(v);
}

export function foldRows(xs, jointY, seg) {
  const rows = new Set();
  for (const k of [1, 2]) {
    const bend = Math.abs((xs[k + 1] - xs[k]) - (xs[k] - xs[k - 1])) / seg;
    if (bend < FOLD_BEND) continue;
    const r = Math.floor(jointY + k * seg);
    rows.add(r); if (bend >= FOLD_DEEP) rows.add(r + 1);
  }
  return rows;
}

export const PLEAT_FROM = 0.4, PLEAT_CLOTH = 0.15, PLEAT_GAP = 3, GATHER = 0.25, GATHER_DEEP = 0.6;
export function gatherLevels(xs, raw, seg) {
  return [0, 1, 2].map(i => {
    const bend = i ? Math.abs((xs[i + 1] - xs[i]) - (xs[i] - xs[i - 1])) / seg : 0;
    const g = 1 - Math.max(0, Math.min(1, raw[i] / seg)) + bend;
    return g >= GATHER_DEEP ? 2 : g >= GATHER ? 1 : 0;
  });
}

export function pleatInfo(sh, c) {
  const [x0, y0, x1, y1] = c.rect, spans = new Map(), count = new Map(); let area = 0, wide = 0;
  for (let y = y0; y < y1; y++) {
    let l = Infinity, r = -1;
    for (let x = x0; x < x1; x++) {
      const v = sh.px[y * sh.w + x]; if (!(v >>> 24)) continue;
      l = Math.min(l, x); r = x; area++; count.set(v, (count.get(v) || 0) + 1);
    }
    if (r >= 0) { spans.set(y, [l, r]); wide = Math.max(wide, r - l + 1); }
  }
  const cloth = new Set([...count].filter(([, n]) => n >= area * PLEAT_CLOTH).map(([v]) => v));
  return { spans, cloth, n: wide >= 10 ? 2 : 1 };
}

export function pleatAt(info, sway, jy, sx, sy, style, lx) {
  const d = (sy + 0.5 - jy) / sway.seg, span = info.spans.get(sy);
  if (d < PLEAT_FROM || !span) return 0;
  const [l, r] = span, w = r - l + 1, n = info.n, lines = [];
  const add = (f, deep) => { const x = l + Math.floor(w * f); if (lines.every(q => Math.abs(q.x - x) >= PLEAT_GAP)) lines.push({ x, deep }); };
  const lvl = style === 'grain' ? 0 : sway.gather[Math.min(2, Math.floor(d))];
  if (style !== 'gather' || lvl) for (let k = 1; k <= n; k++) add(k / (n + 1), true);
  if (lvl) for (let k = 0; k <= n; k++) add((k + 0.5) / (n + 1), lvl >= 2);
  const side = lx > 0 ? -1 : 1;
  for (const q of lines) { if (sx === q.x) return 1; if (q.deep && sx === q.x + side) return 2; }
  return 0;
}

export function swayX(xs, u) {
  if (u <= 0) return 0;
  const m = i => i === 0 ? 0 : i === 3 ? xs[3] - xs[2] : (xs[i + 1] - xs[i - 1]) / 2;
  if (u >= 3) return xs[3] + (u - 3) * m(3);
  const k = Math.floor(u), s = u - k, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * xs[k] + (s3 - 2 * s2 + s) * m(k) + (-2 * s3 + 3 * s2) * xs[k + 1] + (s3 - s2) * m(k + 1);
}

export function flapPoint(p, sx, sy) {
  const { xs, i, vy, seg } = p.sway, d = sy - p.piv[1], t = d / seg;
  return i === 0 && d < 0 ? [p.x + sx - p.piv[0], p.y + d] : [p.x + sx - p.piv[0] + swayX(xs, i + t), p.y + t * vy];
}

export function placements(P, f, flaps = null) {
  const pose = joints(P, f), out = [];
  P.draw_order.forEach((group, g) => group.forEach(({ part, bone, far, rows: which }) => {
    if (!bone) {
      const pts = flaps?.[part], c = P.sheets.body.parts[part];
      if (!pts || !c) return;
      const seg = P.flaps.rest_length / 3, [hx, hy] = pts[0], cut = Math.floor(c.joint[1]) + 1;
      if (which !== 'rest') out.push({ g, part, bone, far, x: hx, y: hy, kind: 'body', turn: 0, piv: [c.joint[0], c.joint[1]], rows: [-Infinity, cut] });
      if (which === 'top') return;
      const xs = [0], vys = [], raw = [];
      for (let i = 0; i < 3; i++) { xs.push(pts[i + 1][0] - hx); raw.push(pts[i + 1][1] - pts[i][1]); vys.push(Math.max(raw[i], seg * FLAP_FLAT)); }
      const folds = foldRows(xs, c.joint[1], seg), gather = gatherLevels(xs, raw, seg);
      for (let i = 0, y = hy; i < 3; y += vys[i++])
        out.push({
          g, part, bone, far, x: hx, y, kind: 'body', turn: 0, sway: { xs, i, vy: vys[i], seg, folds, gather, hy },
          piv: [c.joint[0], c.joint[1] + i * seg], rows: [i ? c.joint[1] + i * seg : cut, i < 2 ? c.joint[1] + (i + 1) * seg : Infinity],
        });
      return;
    }
    const [jx, jy, tx, ty] = pose[bone];
    out.push({
      g, part, bone, far, x: jx, y: jy, kind: sheetOf(P, part),
      turn: Math.atan2(ty - jy, tx - jx) / RAD - P.part_angle[part],
    });
  }));
  return out;
}

export function source(P, p, cell = p.part) {
  const c = P.sheets[p.kind].parts[cell], r = c.rect.slice();
  if (p.rows) { r[1] = Math.max(r[1], Math.floor(p.rows[0])); r[3] = Math.min(r[3], Math.ceil(p.rows[1])); }
  return { rect: r, joint: p.piv || c.joint, rows: p.rows };
}

const snap = (v, j) => Math.round(v - j) + j;
export function rootAnchor(P, list) {
  const rank = new Map(P.bones.map((b, i) => [b.name, i]));
  const root = list.filter(p => rank.has(p.bone)).sort((a, b) => rank.get(a.bone) - rank.get(b.bone))[0];
  if (!root) return null;
  const [jx, jy] = source(P, root).joint;
  return { x: root.x, y: root.y, jx, jy, nx: Math.round(root.x - jx + 1e-7), ny: Math.round(root.y - jy + 1e-7) };
}
const snapRel = (v, j, r, rj, rn) => rj + rn + Math.round(v - r - (j - rj) + 1e-7) + (j - rj);
export const snapXY = (p, jx, jy, a) => {
  if (p.sway) { const [x, y] = snapXY({ x: p.x, y: p.sway.hy }, jx, jy - p.sway.i * p.sway.seg, a); return [x, y + p.y - p.sway.hy]; }
  return a ? [snapRel(p.x, jx, a.x, a.jx, a.nx), snapRel(p.y, jy, a.y, a.jy, a.ny)] : [snap(p.x, jx), snap(p.y, jy)];
};

export function snapPlacements(P, list, box = frameBox(P), opt = {}) {
  const a = opt.jointBridge ? rootAnchor(P, list) : null;
  return list.map(p => { const [jx, jy] = source(P, p).joint, [x, y] = snapXY(p, jx, jy, a); return { ...p, X: box.fx + x, Y: box.fy + y }; });
}

const SNAP_TURN = 6;
export function turnOf(deg) {
  const a = ((deg % 360) + 360) % 360, k = Math.round(a / 90) * 90;
  if (Math.abs(a - k) < SNAP_TURN) { const q = (k / 90) % 4; return { right: true, co: [1, 0, -1, 0][q], si: [0, 1, 0, -1][q] }; }
  return { right: false, co: Math.cos(deg * RAD), si: Math.sin(deg * RAD) };
}

export const poseAt = (P, clip, t, opt = {}) => ({ f: frameAt(clip, t, opt), flaps: flapPoints(P, clip, t, opt) });

export function frameBox(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const clip of Object.values(P.clips)) for (let i = 0; i < clip.frames.length; i++)
    for (const p of placements(P, keyPose(clip, i), flapPoints(P, clip, i / clip.fps))) {
      const c = source(P, p), [jx, jy] = c.joint, co = Math.cos(p.turn * RAD), si = Math.sin(p.turn * RAD);
      for (const [cx, cy] of [[c.rect[0], c.rect[1]], [c.rect[2], c.rect[1]], [c.rect[0], c.rect[3]], [c.rect[2], c.rect[3]]]) {
        const dx = cx - jx, dy = cy - jy, [X, Y] = p.sway ? flapPoint(p, cx, cy) : [p.x + dx * co - dy * si, p.y + dx * si + dy * co];
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
    }
  const fx = 1 - Math.floor(x0), fy = 1 - Math.floor(y0);
  return { w: fx + Math.ceil(x1) + 1, h: fy + Math.ceil(y1) + 1, fx, fy };
}

/* ---------------- hướng dẫn trên sheet ---------------- */
export const isDrawn = (P, part) => P.draw_order.some(g => g.some(e => e.part === nearOf(P, part)));
export function cellAt(P, kind, x, y) {
  for (const [part, c] of Object.entries(P.sheets[kind].parts))
    if (x >= c.rect[0] && y >= c.rect[1] && x < c.rect[2] && y < c.rect[3]) return part;
  return null;
}
const KIDS = { chest: ['head', 'near_upper_arm', 'far_upper_arm'], pelvis: ['chest', 'near_thigh', 'far_thigh'] };
export function attachPoints(P, part) {
  const bone = n => P.bones.find(b => b.name === n);
  part = nearOf(P, part);
  if (isFlap(P, part)) { const seg = P.flaps.rest_length / 3; return [[0, seg], [0, 2 * seg]]; }
  if (KIDS[part]) return KIDS[part].map(k => bone(k).pos.slice());
  const b = bone('near_' + part);
  if (!b || part === 'hand' || part === 'foot') return [];
  const a = P.part_angle[part] * RAD;
  return [[Math.cos(a) * b.length, Math.sin(a) * b.length]];
}
export const skullCentre = P => [P.shapes.head[0][0], P.shapes.head[0][1]];
const ZK = 64 / 1058;
export const SLOT_ZONES = Object.fromEntries(Object.entries({
  hair_back: [-300, -250, 40, 330], hair_front: [-260, -300, 250, 10], accessory: [-200, -340, 220, -120],
}).map(([k, v]) => [k, v.map(n => Math.round(n * ZK * 100) / 100)]));
