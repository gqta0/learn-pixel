/* Lõi màu thống nhất OKLCH & chỉ mục chất liệu (thuần tính toán — không DOM):
   1. Không gian cảm nhận thị giác OKLab / OKLCH với trần sáng (Specular Ceiling) theo đặc tính vật liệu.
   2. Chỉ mục bảng màu (PaletteAtlas): gom dải màu từ Genesis v4 (kể cả màu dùng chung & màu lẻ), Genesis v3, Master, và bảng tự chọn.
   3. Bộ tạo phong cách đổ bóng (createPaletteStylist): chặn đứt gốc lỗi lọt sang #ffffff hoặc nhảy vọt lên Bậc 5 điểm sáng trên vật liệu mờ.
   4. Bút Tô khối đa vật liệu (stepPixelOnRamp) & Đổi màu trang phục / môn phái 1 chạm theo bậc vật liệu (recolorSheet, applyOutfitPreset). */
import { rgba, hexToInt, intToHex } from './color.js';
import { groupColors } from './palgroups.js';
import { V4_GROUPS, V4_RAMPS, V4_SHADE_TOKENS } from './genesis-v4.js';
import { GENESIS_FAMILIES } from './genesis.js';

const solid = v => (v >>> 24) > 0;
const lum255 = v => 0.299 * (v & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * ((v >> 16) & 255);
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

/* ================ 1. TOÁN MÀU OKLAB / OKLCH & DẢI VẬT LIỆU ================ */

// [độ sáng tương đối, hệ số chroma, độ lệch hue theo bậc] trong OKLCH.
export const MATERIAL_PROFILES = {
  skin:   [[-0.27, -0.13, 0, 0.23, 0.52], [1.04, 1.09, 1, 0.91, 0.65], [-13, -6, 0, 5, 11]],
  matte:  [[-0.38, -0.18, 0, 0.26, 0.52], [0.90, 1.02, 1, 0.93, 0.76], [-9, -4, 0, 4, 9]],
  metal:  [[-0.52, -0.23, 0, 0.42, 0.88], [1.05, 1.08, 1, 0.72, 0.25], [-10, -4, 0, 3, 9]],
  wood:   [[-0.38, -0.17, 0, 0.25, 0.53], [0.82, 0.95, 1, 1.00, 0.80], [-2, -1, 0, 1, 2]],
  plant:  [[-0.48, -0.21, 0, 0.28, 0.58], [0.93, 1.02, 1, 0.95, 0.78], [15, 7, 0, -7, -15]],
  glass:  [[-0.48, -0.22, 0, 0.36, 0.82], [1.06, 1.12, 1, 0.76, 0.29], [12, 5, 0, -5, -12]],
  energy: [[-0.52, -0.23, 0, 0.51, 0.94], [0.85, 1.15, 1, 0.70, 0.15], [-14, -7, 0, 7, 14]],
};

// Nhóm chất liệu tán xạ mờ (diffuse): ánh sáng tự động không bao giờ đẩy vọt lên Bậc 5 điểm sáng loé trắng.
export const DIFFUSE_PROFILES = new Set(['matte', 'skin', 'wood', 'plant']);

export const MATERIAL_RAMP_PRESETS = {
  'Chung (mặc định)': { profile: 'matte', shift: 10 },
  'Kim loại':         { profile: 'metal', shift: 10 },
  'Vàng / đồng':      { profile: 'metal', shift: 10 },
  'Gỗ':               { profile: 'wood',  shift: 1 },
  'Đá':               { profile: 'matte', shift: 10 },
  'Gốm / đất nung':   { profile: 'wood',  shift: 18 },
  'Da người':         { profile: 'skin',  shift: 6 },
  'Lá / cỏ':          { profile: 'plant', shift: 10 },
  'Vải':              { profile: 'matte', shift: 6 },
  'Thuỷ tinh / nước': { profile: 'glass', shift: 10 },
  'Lửa / năng lượng': { profile: 'energy', shift: 10 },
};

export function materialRampDefault(material) {
  return MATERIAL_RAMP_PRESETS[material]?.shift ?? 10;
}

const labCache = new Map();
export function intToOKLab(v) {
  const key = v & 0xffffff;
  let hit = labCache.get(key);
  if (hit) return hit;
  if (labCache.size > 2048) labCache.clear();
  const srgb = [v & 255, (v >> 8) & 255, (v >> 16) & 255];
  const lin = srgb.map(c => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const x = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]);
  const y = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]);
  const z = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
  const L = 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z;
  const a = 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z;
  const b = 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z;
  hit = [L, a, b, Math.hypot(a, b), Math.atan2(b, a)];
  labCache.set(key, hit);
  return hit;
}

export function toOKLCH(hex) {
  const [L, , , C, H] = intToOKLab(hexToInt(hex));
  return [L, C, H];
}

function linearRGB(light, chroma, hue) {
  const a = chroma * Math.cos(hue), b = chroma * Math.sin(hue);
  const x = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
}

export function oklchToHex(light, chroma, hue) {
  const L = Math.max(0, Math.min(1, light));
  const inGamut = rgb => rgb.every(value => value >= 0 && value <= 1);
  let rgb = linearRGB(L, chroma, hue);
  if (!inGamut(rgb)) {
    let low = 0, high = chroma;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (inGamut(linearRGB(L, middle, hue))) low = middle;
      else high = middle;
    }
    rgb = linearRGB(L, low, hue);
  }
  return '#' + rgb.map(x => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
    .toString(16).padStart(2, '0')).join('');
}

function sampleCurve(values, position) {
  const lower = Math.floor(position), upper = Math.ceil(position);
  return values[lower] + (values[upper] - values[lower]) * (position - lower);
}

/* Sinh dải màu OKLCH theo chất liệu.
   - Mặc định (dùng cho bảng tạo dải 5 ô thủ công): giữ nguyên trần .975 để đủ 5 bậc kể cả điểm sáng kim loại.
   - opt.capDiffuse=true (dùng cho đổ bóng tự động trên vải/da/gỗ/lá): ghìm trần sáng ở L ≤ 0.88, giữ sắc độ ấm thay vì cháy trắng. */
export function buildMaterialRamp(base, steps, percent, material, opt = null) {
  const normBase = base.toLowerCase();
  const preset = MATERIAL_RAMP_PRESETS[material] ?? MATERIAL_RAMP_PRESETS['Chung (mặc định)'];
  const profileName = opt?.profile || preset.profile;
  const [lightness, chroma, hues] = MATERIAL_PROFILES[profileName] || MATERIAL_PROFILES.matte;
  const [light, c, h] = toOKLCH(normBase), middle = Math.floor(steps / 2);
  const maxCeil = opt?.capDiffuse && DIFFUSE_PROFILES.has(profileName) ? 0.88 : 0.975;
  const floor = Math.min(0.16, light), ceiling = Math.max(maxCeil, light);
  const hueSpan = hues.slice(1).reduce((sum, value, index) => sum + Math.abs(value - hues[index]), 0) || 1;
  const hueScale = percent * 0.6 * (steps - 1) / hueSpan * Math.PI / 180;
  return Array.from({ length: steps }, (_, index) => {
    if (index === middle) return normBase;
    const position = index < middle ? 2 * index / middle : 2 + 2 * (index - middle) / (steps - 1 - middle);
    const t = sampleCurve(lightness, position);
    return oklchToHex(
      light + t * (t < 0 ? light - floor : ceiling - light),
      c * sampleCurve(chroma, position),
      h + sampleCurve(hues, position) * hueScale
    );
  });
}

/* ================ 2. CHỈ MỤC BẢNG MÀU & VAI TRÒ VẬT LIỆU (PALETTE ATLAS) ================ */

const V3_FAMILY_PROFILES = {
  skin: 'skin', copper: 'metal', gold: 'metal', ice: 'glass', jade: 'glass', violet: 'energy',
  olive: 'plant', leaf: 'plant', sage: 'plant', clay: 'wood', stone: 'matte',
};

export function inferMaterialProfile(groupName = '') {
  const s = String(groupName).toLowerCase();
  if (/da\b|da |skin|flesh/.test(s)) return 'skin';
  if (/kim loại|vàng|đồng|bạc|thép|sắt|thiếc|hắc diện|metal|gold|silver|iron|steel|copper|brass/.test(s)) return 'metal';
  if (/kính|băng|tinh thể|ngọc|nước|glass|ice|crystal|water/.test(s)) return 'glass';
  if (/lửa|năng lượng|ma lực|tia lửa|fire|flame|energy|magic/.test(s)) return 'energy';
  if (/lá|cỏ|rêu|ô liu|plant|leaf|moss|foliage|olive|sage/.test(s)) return 'plant';
  if (/gỗ|tóc|đất|gốm|wood|hair|bark|clay|earth/.test(s)) return 'wood';
  return 'matte';
}

/* Tính bậc sáng tự động tối đa cho một dải màu (tối → sáng):
   1. Không bao giờ tự động nhảy lên màu trắng tinh (#ffffff / OKLab L > 0.965) trừ khi pixel gốc đã là màu đó.
   2. Với dải 5 bậc của chất liệu tán xạ mờ (da, vải, gỗ/tóc, lá) có bậc 5 sáng gắt (L > 0.78),
      ánh sáng tự động dừng ở Bậc 4 (Mặt sáng), nhường Bậc 5 (Điểm sáng) cho chấm thủ công. */
function computeMaxAutoStep(ramp, profile) {
  let cap = ramp.length - 1;
  while (cap > 0 && intToOKLab(hexToInt(ramp[cap]))[0] > 0.965) cap--;
  if (DIFFUSE_PROFILES.has(profile) && ramp.length >= 5 && cap === ramp.length - 1) {
    const topL = intToOKLab(hexToInt(ramp[cap]))[0];
    if (topL > 0.78) cap = ramp.length - 2;
  }
  return cap;
}

const atlasCache = new Map();

/* Lập chỉ mục tra cứu O(1) cho mọi màu trong `palette`:
   mỗi mã màu ánh xạ về `{ ramp, idx, profile, group, maxAutoStep, rampId }`. */
export function indexPalette(palette = [], tokens = {}, outlineHex = '#251c24') {
  const tokenSample = Object.keys(tokens).length + ':' + (tokens['#cdc1b5']?.group || '') + ':' + (tokens['#f3bfa2']?.group || '');
  const cacheKey = palette.join(',') + '|' + outlineHex + '|' + tokenSample;
  if (atlasCache.has(cacheKey)) return atlasCache.get(cacheKey);
  if (atlasCache.size > 24) atlasCache.clear();

  const normPal = palette.map(h => h.toLowerCase());
  const palSet = new Set(normPal);
  const byHex = new Map();
  const byInt = new Map();
  const ramps = new Map();

  const registerColor = (hex, rampColors, profile, groupName, rampId) => {
    const filtered = palSet.size ? rampColors.filter(c => palSet.has(c)) : rampColors;
    if (filtered.length < 2 || !filtered.includes(hex)) return false;
    const idx = filtered.indexOf(hex);
    const maxAutoStep = computeMaxAutoStep(filtered, profile);
    const entry = { hex, ramp: filtered, idx, profile, group: groupName, maxAutoStep, rampId };
    byHex.set(hex, entry);
    byInt.set(hexToInt(hex) & 0xffffff, entry);
    if (!ramps.has(rampId)) ramps.set(rampId, { id: rampId, group: groupName, profile, colors: filtered });
    return true;
  };

  // 1. Ưu tiên dải tường minh gắn trực tiếp trên token (như V4_SHADE_TOKENS đã duyệt cả màu lẻ & màu dùng chung)
  for (const hex of normPal) {
    const meta = tokens[hex];
    if (meta?.ramp && Array.isArray(meta.ramp)) {
      const rampNorm = meta.ramp.map(c => c.toLowerCase());
      const prof = meta.profile || inferMaterialProfile(meta.group);
      registerColor(hex, rampNorm, prof, meta.group || 'Chung', 'tok:' + (meta.group || rampNorm.join(',')));
    }
  }

  // 2. Các nhóm nhiều màu từ groupColors(palette, tokens) — hỗ trợ Genesis v3, Master Palette và bảng người dùng
  for (const g of groupColors(normPal, tokens)) {
    if (g.group === 'Khác' || g.colors.length < 2) continue;
    const prof = inferMaterialProfile(g.group);
    const rampId = 'grp:' + g.group;
    for (const hex of g.colors) {
      if (!byHex.has(hex)) registerColor(hex, g.colors, prof, g.group, rampId);
    }
  }

  // 3. Nếu bảng màu chứa trọn các dải V4 hoặc V3 chuẩn nhưng caller truyền tokens rỗng, tự nhận diện dải chuẩn
  if (normPal.length) {
    for (const r of V4_RAMPS) {
      if (r.colors.every(c => palSet.has(c))) {
        for (const hex of r.colors) if (!byHex.has(hex)) registerColor(hex, r.colors, r.profile, r.name, 'v4:' + r.name);
      }
    }
    for (const [id, fam] of Object.entries(GENESIS_FAMILIES)) {
      if (fam.ramp.every(c => palSet.has(c))) {
        const prof = V3_FAMILY_PROFILES[id] || inferMaterialProfile(fam.name);
        for (const hex of fam.ramp) if (!byHex.has(hex)) registerColor(hex, fam.ramp, prof, fam.name, 'v3:' + id);
      }
    }
  }

  const atlas = { key: cacheKey, palette: normPal, palSet, byHex, byInt, ramps, outlineHex: outlineHex.toLowerCase() };
  atlasCache.set(cacheKey, atlas);
  return atlas;
}

/* ================ 3. STYLIST ĐỔ BÓNG BÁM BẢNG MÀU & CHỐNG CHÁY SÁNG ================ */

const stylistCache = new Map();
const DARK_LUM = 100, DARK_STEP = 18, DARK_HUE = 1500;
const PURE_WHITE_L = 0.965;

export function createPaletteStylist(palette = [], tokens = {}, outlineHex = '#251c24') {
  const cacheKey = palette.join(',') + '|' + outlineHex + '|' + JSON.stringify(tokens);
  if (stylistCache.has(cacheKey)) return stylistCache.get(cacheKey);
  if (stylistCache.size > 24) stylistCache.clear();

  const outlineInt = hexToInt(outlineHex);
  const atlas = indexPalette(palette, tokens, outlineHex);
  const palInts = palette.map(h => hexToInt(h));
  const palLabs = palInts.map(p => ({ p, lum: lum255(p), lab: intToOKLab(p) }));
  const palIntSet = new Set(palInts.map(p => p & 0xffffff));
  const darkMemo = new Map(), lightMemo = new Map(), outMemo = new Map();

  /* Bắt màu mục tiêu `target` về màu hợp lý nhất trong bảng theo không gian cảm nhận OKLab:
     - Khi tìm màu sáng (`wantDarker = false`): TUYỆT ĐỐI không bắt màu thường vào #ffffff (L > 0.965),
       không bắt màu có sắc độ vào màu xám/trắng vô sắc, và không nhảy vọt độ sáng quá xa.
     - Nếu `boundCol` vốn đã nằm trong bảng mà không có màu nào sáng hơn cùng tông hợp lệ → giữ nguyên `boundCol`! */
  const snapPaletteOklch = (target, boundCol, wantDarker) => {
    if (!palLabs.length) return target;
    const a = (target >>> 24) || 255;
    const [bL, ba, bb, bC] = intToOKLab(boundCol);
    const [tL, ta, tb] = intToOKLab(target);
    const boundInPal = palIntSet.has(boundCol & 0xffffff);

    let best = 0, bestD = Infinity;
    let fallback = 0, fallbackD = Infinity;

    for (const { p, lab } of palLabs) {
      const [pL, pa, pb, pC] = lab;
      // Tránh rơi vào trắng tinh (#ffffff) khi màu gốc không phải trắng tinh
      if (!wantDarker && pL > PURE_WHITE_L && bL <= PURE_WHITE_L) continue;

      const dL = pL - tL, da = pa - ta, db = pb - tb;
      const abDist2 = da * da + db * db;
      const dist = dL * dL * 1.35 + abDist2 * 2.4;

      if (dist < fallbackD) { fallbackD = dist; fallback = p; }

      if (wantDarker) {
        if (pL >= bL - 0.012) continue;
        // Không nhận màu rực hơn hẳn màu gốc khi lùi vào bóng tối
        if (pC > bC + 0.065) continue;
      } else {
        if (pL <= bL + 0.012) continue;
        // Không làm mất sạch sắc độ (nhảy từ vàng/hồng/lam sang xám trắng) hoặc vọt quá trần sáng
        if (bC > 0.045 && pC < bC * 0.28) continue;
        if (pL > bL + 0.24 || abDist2 > 0.022) continue;
      }
      if (dist < bestD) { bestD = dist; best = p; }
    }

    let hit;
    if (bestD < Infinity) {
      hit = best;
    } else if (wantDarker && palIntSet.has(outlineInt & 0xffffff) && intToOKLab(outlineInt)[0] < bL - 0.012) {
      hit = outlineInt;
    } else if (!wantDarker && boundInPal) {
      // Đã ở đỉnh sáng của tông màu đó trong bảng → giữ nguyên màu gốc, tuyệt đối không nhảy sang màu trắng/vàng khác tông
      hit = boundCol;
    } else {
      hit = fallback || palInts[0];
    }
    return ((hit & 0xffffff) | (a << 24)) >>> 0;
  };

  /* Quy tắc màu tối (lum < DARK_LUM = 100): bóng tách khỏi màu viền, sáng chỉ nhích một bậc nhỏ giữ sắc. */
  const outLum = lum255(outlineInt);
  const darkStep = (v, dir) => {
    const L = lum255(v), a = v >>> 24, D = Math.max(10, Math.min(DARK_STEP, L * 0.3));
    const ch = [v & 255, (v >> 8) & 255, (v >> 16) & 255], mx = Math.max(1, ...ch);
    const t = ch.map(c => Math.max(0, Math.min(255, Math.round(dir < 0 ? c * (1 - D / Math.max(L, 1)) : c + D * (0.5 + c / (2 * mx))))));
    const target = rgba(t[0], t[1], t[2], a || 255);
    if (!palInts.length) return target;
    const lo = dir < 0 ? Math.max(outLum + 3, L - D * 1.8) : L + 4, hi = dir < 0 ? L - 3 : L + D * 1.8;
    let best = v, bd = DARK_HUE;
    for (const p of palInts) {
      const pl = lum255(p);
      if (p === outlineInt || pl < lo || pl > hi) continue;
      const d = distRgb(p, target);
      if (d < bd) { bd = d; best = ((p & 0xffffff) | (a << 24)) >>> 0; }
    }
    return best;
  };

  const darker = (v, steps = 1) => {
    if (!solid(v)) return 0;
    const k = `${v}:${steps}`;
    if (darkMemo.has(k)) return darkMemo.get(k);
    const a = v >>> 24, entry = atlas.byInt.get(v & 0xffffff);
    let res;
    if (steps === 1 && lum255(v) < DARK_LUM) {
      res = darkStep(v, -1);
    } else if (entry && entry.idx - steps >= 0) {
      res = hexToInt(entry.ramp[entry.idx - steps], a);
    } else if (entry && entry.idx > 0 && steps > entry.idx) {
      const darkest = hexToInt(entry.ramp[0], a);
      const raw = mixRgba(darkest, outlineInt, Math.min(0.65, 0.35 * (steps - entry.idx)));
      res = snapPaletteOklch(raw, darkest, true);
    } else {
      const hex = intToHex(v);
      const ramp = buildMaterialRamp(hex, 5, 8, 'Vải', { capDiffuse: true });
      const raw = hexToInt(ramp[steps >= 2 ? 0 : 1], a);
      res = snapPaletteOklch(raw, v, true);
    }
    darkMemo.set(k, res);
    return res;
  };

  const lighter = (v, steps = 1) => {
    if (!solid(v)) return 0;
    const k = `${v}:${steps}`;
    if (lightMemo.has(k)) return lightMemo.get(k);
    const a = v >>> 24, entry = atlas.byInt.get(v & 0xffffff);
    let res;
    if (steps === 1 && lum255(v) < DARK_LUM) {
      res = darkStep(v, 1);
    } else if (entry) {
      // Kẹp cứng trong nội bộ dải màu và trần vật liệu (maxAutoStep): không bao giờ rơi ra nhánh ngoài nhảy sang #ffffff!
      const targetIdx = entry.idx > entry.maxAutoStep ? entry.idx : Math.min(entry.maxAutoStep, entry.idx + steps);
      res = hexToInt(entry.ramp[targetIdx], a);
    } else {
      const [vL] = intToOKLab(v);
      if (vL >= 0.88 && (!palInts.length || palIntSet.has(v & 0xffffff))) {
        res = v;
      } else {
        const hex = intToHex(v);
        const ramp = buildMaterialRamp(hex, 5, 6, 'Vải', { capDiffuse: true });
        const raw = hexToInt(ramp[steps >= 2 ? 4 : 3], a);
        res = snapPaletteOklch(raw, v, false);
      }
    }
    lightMemo.set(k, res);
    return res;
  };

  const selOutline = (v, litDot = 0) => {
    const band = litDot > 0.2 ? 1 : litDot < -0.2 ? -1 : 0;
    const k = `${v}:${band}`;
    if (outMemo.has(k)) return outMemo.get(k);
    if (band < 0) {
      const d3 = darker(v, 3);
      const raw = lum255(d3) <= lum255(outlineInt) + 18 ? d3 : snapPaletteOklch(mixRgba(d3, outlineInt, 0.72), d3, true);
      const res = lum255(raw) > 58 ? outlineInt : raw;
      outMemo.set(k, res);
      return res;
    }
    const d2 = darker(v, band > 0 ? 2 : 3);
    let res = d2;
    if (lum255(res) > 92) {
      const pulled = mixRgba(res, outlineInt, band > 0 ? 0.48 : 0.65);
      res = snapPaletteOklch(pulled, res, true);
      if (lum255(res) > 98) res = snapPaletteOklch(mixRgba(res, outlineInt, 0.55), res, true);
    }
    outMemo.set(k, res);
    return res;
  };

  const rampEntry = v => atlas.byInt.get(v & 0xffffff) || null;
  const isAtHighlightCap = v => {
    if (!solid(v)) return true;
    const e = atlas.byInt.get(v & 0xffffff);
    if (e) return e.idx >= e.maxAutoStep;
    return intToOKLab(v)[0] >= 0.86;
  };

  const api = { darker, lighter, selOutline, outlineInt, key: cacheKey, atlas, rampEntry, isAtHighlightCap };
  stylistCache.set(cacheKey, api);
  return api;
}

/* ================ 4. BÚT TÔ KHỐI ĐA VẬT LIỆU (SHADE BRUSH) ================ */

/* Cho một pixel `v` trên tranh khi quẹt bút Tô khối (`dir = -1` tối đi, `+1` sáng lên):
   1. Nếu `v` nằm sẵn trong dải đang chọn `activeRamp` → bước trên `activeRamp`.
   2. Nếu `v` thuộc một dải vật liệu khác trong `palette` → bước trên ĐÚNG dải vật liệu của riêng pixel đó
      (vẽ xuyên qua mặt, tóc, áo, đai vàng trong một nét bút mà không làm lem màu da sang áo!).
      Với dải vải trắng ngà có #ffffff ở cuối, ghìm bước tăng ở #f1edf2 để cọ không làm cháy trắng mảng vải.
   3. Chỉ khi màu nằm ngoài mọi dải đã biết mới bắt theo cảm nhận OKLab vào `activeRamp`. */
export function stepPixelOnRamp(v, dir, activeRamp = [], palette = [], tokens = {}) {
  const alpha = (v >>> 24) & 255;
  if (alpha === 0) return v;
  const hex = intToHex(v).toLowerCase();

  if (activeRamp.length >= 2) {
    const exactIdx = activeRamp.findIndex(c => c.toLowerCase() === hex);
    if (exactIdx >= 0) {
      const next = Math.max(0, Math.min(activeRamp.length - 1, exactIdx + dir));
      return hexToInt(activeRamp[next], alpha);
    }
  }

  if (palette.length >= 2) {
    const atlas = indexPalette(palette, tokens);
    const entry = atlas.byHex.get(hex);
    if (entry && entry.ramp.length >= 2) {
      let maxIdx = entry.ramp.length - 1;
      if (dir > 0 && DIFFUSE_PROFILES.has(entry.profile) && entry.idx < maxIdx && intToOKLab(hexToInt(entry.ramp[maxIdx]))[0] > PURE_WHITE_L) {
        maxIdx--;
      }
      const next = Math.max(0, Math.min(maxIdx, entry.idx + dir));
      return hexToInt(entry.ramp[next], alpha);
    }
  }

  if (activeRamp.length < 2) return v;
  const [vL, va, vb] = intToOKLab(v);
  let bi = 0, bd = Infinity;
  activeRamp.forEach((c, i) => {
    const [cL, ca, cb] = intToOKLab(hexToInt(c));
    const d = (vL - cL) ** 2 + (va - ca) ** 2 + (vb - cb) ** 2;
    if (d < bd) { bd = d; bi = i; }
  });
  return hexToInt(activeRamp[Math.max(0, Math.min(activeRamp.length - 1, bi + dir))], alpha);
}

/* ================ 5. VAI TRÒ VẬT LIỆU & ĐỔI MÀU TRANG PHỤC / MÔN PHÁI 1 CHẠM ================ */

const findV4Ramp = name => V4_RAMPS.find(r => r.name === name)?.colors;

export const OUTFIT_PRESETS = [
  {
    id: 'thanh-van',
    name: 'Thanh vân · Áo lam',
    cloth:  findV4Ramp('Áo lam'),
    trim:   findV4Ramp('Thép lam'),
    accent: findV4Ramp('Hắc diện thạch'),
  },
  {
    id: 'bach-y',
    name: 'Bạch y · Tuyết sơn',
    cloth:  ['#6f625b', '#857870', '#cdc1b5', '#f1edf2', '#f1edf2'],
    trim:   findV4Ramp('Đá lạnh'),
    accent: findV4Ramp('Đá bazan'),
  },
  {
    id: 'xich-hoa',
    name: 'Xích hoả · Hồng y',
    cloth:  findV4Ramp('Vải đỏ thẫm'),
    trim:   findV4Ramp('Gỗ óc chó'),
    accent: findV4Ramp('Đồng'),
  },
  {
    id: 'ngoc-bich',
    name: 'Ngọc bích · Thanh y',
    cloth:  findV4Ramp('Kính ngọc'),
    trim:   findV4Ramp('Đá rêu'),
    accent: findV4Ramp('Đồng thau'),
  },
  {
    id: 'huyen-sat',
    name: 'Huyền sát · Hắc y',
    cloth:  findV4Ramp('Đá bazan'),
    trim:   findV4Ramp('Vải đỏ thẫm'),
    accent: findV4Ramp('Hắc diện thạch'),
  },
  {
    id: 'tu-ha',
    name: 'Tử hà · Áo tím',
    cloth:  findV4Ramp('Sắt tím xám'),
    trim:   findV4Ramp('Hắc diện thạch'),
    accent: findV4Ramp('Đồng thau'),
  },
  {
    id: 'son-lam',
    name: 'Sơn lâm · Lục y',
    cloth:  findV4Ramp('Khoáng lục'),
    trim:   findV4Ramp('Gỗ óc chó'),
    accent: findV4Ramp('Gỗ ngả xám'),
  },
  {
    id: 'hoang-kim',
    name: 'Hoàng kim · Cẩm y',
    cloth:  findV4Ramp('Lửa vàng'),
    trim:   findV4Ramp('Nâu đỏ · gỗ, đất đỏ, gốm nung'),
    accent: findV4Ramp('Gỗ óc chó'),
  },
];

/* Xây bảng nhận diện dải phổ quát (gồm bảng hiện hành + dự phòng Genesis v4 & v3 cho khối mẫu / tranh cũ) */
function resolveColorRole(v, atlas) {
  const rgb = v & 0xffffff;
  const hit = atlas?.byInt.get(rgb);
  if (hit) return hit;
  const hex = intToHex(v).toLowerCase();
  const v4 = V4_SHADE_TOKENS[hex];
  if (v4?.ramp) {
    return { hex, ramp: v4.ramp, idx: v4.ramp.indexOf(hex), profile: v4.profile || 'matte', group: v4.group, rampId: 'v4:' + v4.group };
  }
  for (const [id, fam] of Object.entries(GENESIS_FAMILIES)) {
    const idx = fam.ramp.indexOf(hex);
    if (idx >= 0) {
      return { hex, ramp: fam.ramp, idx, profile: V3_FAMILY_PROFILES[id] || inferMaterialProfile(fam.name), group: fam.name, rampId: 'v3:' + id };
    }
  }
  return null;
}

const HAIR_GROUPS = new Set(V4_GROUPS.find(g => g.name === 'Tóc')?.ramps.map(r => r.name) || []);

/* Đổi dải màu theo bản đồ ánh xạ `{ [rampGroupOrId]: targetColorsArray }` (bảo toàn đúng bậc sáng-tối 0..4 và alpha). */
export function recolorSheet(sh, roleMap = {}, palette = [], tokens = {}) {
  if (!sh || !roleMap || !Object.keys(roleMap).length) return sh;
  const atlas = indexPalette(palette, tokens);
  const out = sh.px.slice();
  let changed = 0;
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    if (!solid(v)) continue;
    const entry = resolveColorRole(v, atlas);
    if (!entry) continue;
    const target = roleMap[entry.rampId] || roleMap[entry.group];
    if (!target || !target.length) continue;
    const srcMax = Math.max(1, entry.ramp.length - 1);
    const dstIdx = Math.min(target.length - 1, Math.max(0, Math.round(entry.idx / srcMax * (target.length - 1))));
    const next = hexToInt(target[dstIdx], (v >>> 24) & 255);
    if (next !== v) { out[i] = next; changed++; }
  }
  return { ...sh, px: out, changed };
}

/* Áp dụng phối màu trang phục / môn phái 1 chạm lên sheet (`body` hoặc `head`):
   - Tự bảo vệ 100% dải màu Da (`profile === 'skin'`), màu mực viền/mắt (`#251c24`), và trên sheet `head` giữ nguyên màu Tóc riêng của nhân vật (chỉ đổi màu mũ/dải lụa trong ô `accessory` nếu có `P`, hoặc dải trang sức ngoài tóc).
   - Xếp hạng các dải vải/giáp còn lại theo diện tích để gán vào 3 vai trò: `cloth` (vải chính), `trim` (đai/viền/giày), `accent` (điểm nhấn). */
export function applyOutfitPreset(sh, presetId, opt = {}) {
  if (!sh || !presetId || presetId === 'none') return sh;
  const preset = typeof presetId === 'string' ? OUTFIT_PRESETS.find(p => p.id === presetId) : presetId;
  if (!preset) return sh;

  const { kind = 'body', P = null, palette = [], tokens = V4_SHADE_TOKENS } = opt;
  const atlas = indexPalette(palette, tokens);
  const accRect = kind === 'head' && P?.sheets?.head?.parts?.accessory?.rect;

  const inAllowedRegion = idx => {
    if (kind !== 'head') return true;
    if (!accRect) return false;
    const x = idx % sh.w, y = (idx - x) / sh.w;
    return x >= accRect[0] && y >= accRect[1] && x < accRect[2] && y < accRect[3];
  };

  const counts = new Map();
  for (let i = 0; i < sh.px.length; i++) {
    const v = sh.px[i];
    if (!solid(v) || !inAllowedRegion(i)) continue;
    const hex = intToHex(v).toLowerCase();
    if (hex === '#251c24') continue;
    const entry = resolveColorRole(v, atlas);
    if (!entry || entry.profile === 'skin') continue;
    if (kind === 'head' && HAIR_GROUPS.has(entry.group)) continue;
    counts.set(entry.rampId, (counts.get(entry.rampId) || 0) + 1);
  }

  if (!counts.size) return sh;
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const roleMap = {};
  if (kind === 'head') {
    if (ranked[0]) roleMap[ranked[0]] = preset.trim || preset.cloth;
    if (ranked[1]) roleMap[ranked[1]] = preset.accent || preset.cloth;
  } else {
    if (ranked[0]) roleMap[ranked[0]] = preset.cloth;
    if (ranked[1]) roleMap[ranked[1]] = preset.trim;
    for (let k = 2; k < ranked.length; k++) roleMap[ranked[k]] = preset.accent;
  }

  const out = sh.px.slice();
  let changed = 0;
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    if (!solid(v) || !inAllowedRegion(i)) continue;
    const hex = intToHex(v).toLowerCase();
    if (hex === '#251c24') continue;
    const entry = resolveColorRole(v, atlas);
    if (!entry) continue;
    const target = roleMap[entry.rampId];
    if (!target) continue;
    const srcMax = Math.max(1, entry.ramp.length - 1);
    const dstIdx = Math.min(target.length - 1, Math.max(0, Math.round(entry.idx / srcMax * (target.length - 1))));
    const next = hexToInt(target[dstIdx], (v >>> 24) & 255);
    if (next !== v) { out[i] = next; changed++; }
  }
  return { ...sh, px: out, changed };
}
