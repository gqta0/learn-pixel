/* Các thuật toán hiển thị nâng cấp cho Ghép rối (thuần tính toán, không DOM):
   1. Xoay kiểu RotSprite (Scale2x/EPX ×8 bảo toàn bảng màu) + cầu bù khớp tròn (Joint Fillet).
   2. Đổ bóng hậu kỳ G-Buffer 2D toàn cục (Deferred Pose-Space Lighting):
      - Dựng bản đồ độ sâu nhóm (topSlot / topWho) toàn nhân vật trước khi đánh sáng.
      - Triệt tiêu hoàn toàn viền sáng giả (rim-light) trong các hốc bị che khuất (cổ dưới cằm, trán dưới tóc mái, nách dưới tay, đùi dưới vạt áo) và góc lõm nội bộ.
      - Nhận diện ô đã tô khối 2–3 bậc để không bao giờ nhân đôi ánh sáng gây cháy pixel.
   3. Bóng tiếp xúc (Contact AO) & Viền chọn lọc theo dải màu (Sel-Out). */
import { createPaletteStylist, OUTFIT_PRESETS, recolorSheet, applyOutfitPreset } from './color-engine.js';
import { unwrapAngle, hermiteMonotone, frameAtSmooth, computeHairSway, sampleHairCoord } from './rig-math.js';

export {
  createPaletteStylist,
  OUTFIT_PRESETS,
  recolorSheet,
  applyOutfitPreset,
  unwrapAngle,
  hermiteMonotone,
  frameAtSmooth,
  computeHairSway,
  sampleHairCoord,
};

const RAD = Math.PI / 180;
const solid = v => (v >>> 24) > 0;
const lum = v => 0.299 * (v & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * ((v >> 16) & 255);

/* ================ 1. ROTSPRITE (EPX / SCALE2X ×8) & CẦU BÙ KHỚP ================ */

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
const ROT_SCALE = 8;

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

export function sampleRotSprite(up, ux, uy) {
  const { px, w, h, pad, scale, x0, y0, x1, y1 } = up;
  if (ux < x0 || uy < y0 || ux >= x1 || uy >= y1) return 0;
  const fx = (ux - x0) * scale + pad;
  const fy = (uy - y0) * scale + pad;
  const cx = Math.floor(fx), cy = Math.floor(fy);
  if (cx < 0 || cy < 0 || cx >= w || cy >= h) return 0;

  const c0 = px[cy * w + cx];
  const d = 1;
  const c1 = cx > d ? px[cy * w + cx - d] : c0;
  const c2 = cx + d < w ? px[cy * w + cx + d] : c0;
  const c3 = cy > d ? px[(cy - d) * w + cx] : c0;
  const c4 = cy + d < h ? px[(cy + d) * w + cx] : c0;

  if (c0 === c1 && c0 === c2 && c0 === c3 && c0 === c4) return c0;

  const solidVotes = (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) + (c4 ? 1 : 0);
  if (solidVotes < 3) return 0;
  if (c0 && ((c0 === c1) + (c0 === c2) + (c0 === c3) + (c0 === c4) >= 1)) return c0;
  const cand = [c1, c2, c3, c4].filter(Boolean);
  for (let i = 0; i < cand.length; i++) {
    let n = 1;
    for (let j = i + 1; j < cand.length; j++) if (cand[j] === cand[i]) n++;
    if (n >= 2) return cand[i];
  }
  return c0 || cand[0] || 0;
}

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

/* ================ 2. PHÂN TÍCH MẢNG PHẲNG & ĐỔ BÓNG HẬU KỲ G-BUFFER 2D ================ */

const flatCellCache = new Map();

/* Tìm tập màu mảng phẳng đủ lớn trong từng ô để nhận đổ bóng động sau khi xoay:
   - Chi tiết nhỏ (< 6 px hoặc < 18% diện tích ô: mắt, miệng, cúc áo) được bảo vệ nguyên vẹn.
   - Phát hiện chính xác ô đã tô sẵn 3 bậc (kể cả viền sáng 1 px chỉ chiếm ~3% diện tích ô của nút "Đổ bóng miếng này"!) → bỏ qua hoàn toàn, chặn lỗi đổ bóng kép.
   - Phát hiện ô tô 2 bậc cùng dải (nền + mảng sáng ≥ 8%): khoá riêng bậc sáng vào `set.noLight` để bậc sáng không bao giờ bị đẩy tiếp lên Bậc 5 điểm sáng! */
export function eligibleFlatColors(P, sh, kind, stylist) {
  if (!sh) return new Map();
  let totalSig = 0x811c9dc5;
  for (let i = 0; i < sh.px.length; i++) {
    totalSig ^= sh.px[i];
    totalSig = Math.imul(totalSig, 0x01000193);
  }
  const key = `${kind}:${sh.w}x${sh.h}:${totalSig >>> 0}:${stylist?.key ?? ''}`;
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
    const noLight = new Set();
    set.noLight = noLight;

    if (area >= 8) {
      // Nhóm các màu có mặt trong ô theo dải vật liệu để nhận biết ô đã chia khối sẵn
      const rampStepsInCell = new Map();
      if (stylist?.rampEntry) {
        for (const [col, cnt] of counts.entries()) {
          if (cnt < Math.max(2, area * 0.025)) continue;
          const entry = stylist.rampEntry(col);
          if (!entry) continue;
          if (!rampStepsInCell.has(entry.rampId)) rampStepsInCell.set(entry.rampId, []);
          rampStepsInCell.get(entry.rampId).push({ col, cnt, idx: entry.idx });
        }
      }

      const shadedRamps = new Set();
      for (const [rampId, items] of rampStepsInCell.entries()) {
        items.sort((a, b) => a.idx - b.idx);
        if (items.length >= 3) {
          // Đã có đủ ít nhất 3 bậc sáng-tối của cùng một vật liệu trong ô (kể cả viền sáng 1 px ≥ 2.5%) → đã đổ bóng tĩnh!
          shadedRamps.add(rampId);
        } else if (items.length === 2 && items[0].cnt >= area * 0.08 && items[1].cnt >= area * 0.08) {
          // Ô vẽ 2 bậc (bóng + nền hoặc nền + mảng sáng): bậc cao hơn không được phép đẩy sáng thêm lần nữa!
          noLight.add(items[1].col);
        }
      }

      for (const [col, cnt] of counts.entries()) {
        if (cnt < Math.max(6, area * 0.18)) continue;
        const entry = stylist?.rampEntry?.(col);
        if (entry && shadedRamps.has(entry.rampId)) continue;

        const shCol = stylist.darker(col, 1), liCol = stylist.lighter(col, 1);
        const hasManual3Tone = shCol !== col && liCol !== col &&
          (counts.get(shCol) || 0) >= Math.max(3, area * 0.06) &&
          (counts.get(liCol) || 0) >= Math.max(2, area * 0.025);
        if (!hasManual3Tone) {
          set.add(col);
          const dCol = stylist.darker(col, 1);
          set.add(dCol);
          // Nếu trong ô đã có sẵn cặp (col, liCol), khoá liCol không cho tăng sáng tiếp
          if (liCol !== col && (counts.get(liCol) || 0) >= Math.max(3, area * 0.06)) {
            noLight.add(liCol);
          }
        }
      }
    }
    perPart.set(part, set);
  }
  flatCellCache.set(key, perPart);
  return perPart;
}

const DOT_OR_TIP = 1 | 2;

/* Đánh sáng một nhóm đơn lẻ hoặc một lớp trong ngăn xếp G-Buffer 2D:
   - Khi có `occlusionCheck(x, y, myWho)` (từ ngăn xếp G-Buffer toàn nhân vật):
     triệt tiêu 100% rim-light ở mọi pixel bị nhóm phía trên che đường tia sáng hoặc phủ bóng ngay phía trên đầu (cằm đè cổ, tóc mái đè trán, tay đè ngực, vạt áo đè đùi).
   - Kiểm tra pháp tuyến biên 3×3 (`dot >= 0.5`) và khe lõm nội bộ (`hasCardinalAir`) để không bao giờ gắn pixel loé sáng vào góc lõm chữ L hoặc cạnh trượt khuất sáng. */
export function shadePoseGroup(gpx, gwho, gsrc, W, H, light, stylist, allowById, isGroupFar = false, occlusionCheck = null) {
  if (!light || !stylist) return;
  const [lx, ly] = light;
  if (!lx && !ly) return;
  const lLen = Math.hypot(lx, ly) || 1;
  const lsx = Math.sign(lx), lsy = Math.sign(ly);
  const copy = gpx.slice();
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && copy[y * W + x] !== 0;
  const run = (x, y, dx, dy) => {
    let n = 0;
    do { x += dx; y += dy; n++; } while (on(x, y));
    return n;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, v = copy[i];
      if (!v || (gsrc[i] & DOT_OR_TIP)) continue;
      const myWho = gwho[i];
      const allow = allowById.get(myWho);
      if (!allow || !allow.has(v)) continue;

      const away = run(x, y, -lsx, -lsy);
      const toward = run(x, y, lsx, lsy);
      const T = away + toward - 1;
      if (T < 3) continue;

      if (away <= Math.min(4, Math.max(1, Math.round(T * 0.26)))) {
        gpx[i] = stylist.darker(v, 1);
      } else if (!isGroupFar && toward === 1 && T >= 4 && !allow.noLight?.has(v)) {
        // Phải có ít nhất một cạnh 4 hướng mở ra khoảng trống phía nguồn sáng (chặn chấm sáng giả ở khe góc lõm chữ L)
        const hasCardinalAir =
          (lsx < 0 && !on(x - 1, y)) || (lsx > 0 && !on(x + 1, y)) ||
          (lsy < 0 && !on(x, y - 1)) || (lsy > 0 && !on(x, y + 1));
        if (!hasCardinalAir) continue;

        // Đo pháp tuyến hướng ra ngoài trên cửa sổ 3×3: chỉ bật viền sáng khi bề mặt thật sự đón nguồn sáng (dot >= 0.48)
        let nx = 0, ny = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            if (!on(x + dx, y + dy)) {
              const w = (dx && dy) ? 0.7 : 1;
              nx += dx * w;
              ny += dy * w;
            }
          }
        }
        const nLen = Math.hypot(nx, ny);
        if (!nLen || (nx * lx + ny * ly) / (nLen * lLen) < 0.48) continue;

        // Kiểm tra che khuất toàn cục G-Buffer từ các bộ phận nằm lớp trên
        if (occlusionCheck && occlusionCheck(x, y, myWho)) continue;

        gpx[i] = stylist.lighter(v, 1);
      }
    }
  }
}

/* Đổ bóng hậu kỳ G-Buffer 2D cho toàn bộ ngăn xếp nhóm của nhân vật:
   Dựng trường che khuất `topSlot` + `topWho` của tất cả nhóm trước, sau đó đánh sáng từng nhóm với nhận thức đầy đủ
   về vật cản phía trước / phía trên (cằm, tóc mái, phụ kiện, tay gần, thân áo, vạt áo). */
export function shadeDeferredGroups(groups, W, H, light, stylist, names = []) {
  if (!light || !stylist || !groups.length) return;
  const [lx, ly] = light;
  if (!lx && !ly) return;
  const lsx = Math.sign(lx), lsy = Math.sign(ly);

  const size = W * H;
  const topSlot = new Int16Array(size).fill(-1);
  const topWho = new Uint8Array(size);
  for (let s = 0; s < groups.length; s++) {
    const { px, who } = groups[s];
    for (let i = 0; i < size; i++) {
      if (px[i]) {
        topSlot[i] = s;
        topWho[i] = who[i];
      }
    }
  }

  const headId = names.indexOf('head') + 1;
  const hairFrontId = names.indexOf('hair_front') + 1;
  const accId = names.indexOf('accessory') + 1;

  for (let s = 0; s < groups.length; s++) {
    const G = groups[s];
    const isUpperOccluder = (tx, ty, myWho) => {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
      const ti = ty * W + tx, ts = topSlot[ti];
      if (ts > s) return topWho[ti] !== myWho;
      if (ts === s && headId && myWho === headId) {
        const tw = topWho[ti];
        return tw === hairFrontId || tw === accId;
      }
      return false;
    };

    const occlusionCheck = (x, y, myWho) => {
      // Bị đè trực tiếp hoặc bị che trên đường tia tới nguồn sáng (1..3 px) hoặc ngay sát mép dưới cằm / tóc mái / gấu áo (1..2 px phía trên)
      if (isUpperOccluder(x, y, myWho)) return true;
      if (lsx || lsy) {
        for (let step = 1; step <= 3; step++) {
          if (isUpperOccluder(x + lsx * step, y + lsy * step, myWho)) return true;
        }
      }
      if (isUpperOccluder(x, y - 1, myWho) || isUpperOccluder(x, y - 2, myWho)) return true;
      return false;
    };

    shadePoseGroup(G.px, G.who, G.src, W, H, light, stylist, G.allowById, G.isGroupFar, occlusionCheck);
  }
}

/* ================ 3. BÓNG TIẾP XÚC (CONTACT AO) & VIỀN CHỌN LỌC (SEL-OUT) ================ */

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
      for (const [dx, dy] of [[sxStep, syStep], [0, 1]]) {
        if (!dx && !dy) continue;
        let tx = x + dx, ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        let ti = ty * W + tx;
        if (gpx[ti]) continue;
        if (lined && lined[ti]) {
          tx += dx; ty += dy;
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
          ti = ty * W + tx;
          if (gpx[ti] || lined[ti]) continue;
        }
        if (touched[ti]) continue;
        const underWho = who[ti];
        if (!underWho || underWho === myPart || !out[ti] || skip?.has(underWho)) continue;
        out[ti] = stylist.darker(out[ti], 1);
        touched[ti] = 1;
      }
    }
  }
}

export function computeSelOutPixel(x, y, W, H, gpx, gwho, out, who, names, light, stylist) {
  const [lx, ly] = light || [-1, -1];
  const lLen = Math.hypot(lx, ly) || 1;
  let nx = 0, ny = 0, bestCol = 0, bestPart = 0;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const j = yy * W + xx, c = gpx[j];
    if (!c) continue;
    nx -= dx;
    ny -= dy;
    if (!bestCol || lum(c) < lum(bestCol)) {
      bestCol = c;
      bestPart = gwho[j];
    }
  }
  if (!bestCol) return stylist.outlineInt;

  const idx = y * W + x;
  if (out[idx] && who[idx] > 0) {
    const underName = names[who[idx] - 1];
    const overName = bestPart ? names[bestPart - 1] : '';
    if (underName === 'head' && (overName === 'hair_front' || overName === 'accessory')) {
      return stylist.darker(out[idx], 1);
    }
    return stylist.selOutline(bestCol, -0.1);
  }

  const nLen = Math.hypot(nx, ny) || 1;
  const dot = (nx * lx + ny * ly) / (nLen * lLen);
  return stylist.selOutline(bestCol, dot);
}
