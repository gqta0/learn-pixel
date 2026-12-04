/* Ghép rối: điều phối ghép hình G-Buffer 2D (bake, bakeAt, bakeClips) và xuất lại toàn bộ API khung xương / sheet / màu
   để mọi nơi import cũ và toàn bộ bộ kiểm thử hiện có chạy nguyên vẹn 100%.
   Thuần tính toán — không DOM — để kiểm thử trực tiếp trên Node. */
import { hexToInt } from './color.js';
import { createPaletteStylist, OUTFIT_PRESETS, recolorSheet, applyOutfitPreset } from './color-engine.js';
import {
  FAR_SHADE, PART_VI, SHEET_VI,
  frameAt, keyPose, joints, sheetOf, isFarCell, nearOf, farCellOf, partsOf,
  isFlap, flapPoints, FLAP_FLAT, FOLD_BEND, FOLD_DEEP, clothDarker, foldRows,
  PLEAT_FROM, PLEAT_CLOTH, PLEAT_GAP, GATHER, GATHER_DEEP, gatherLevels, pleatInfo, pleatAt,
  swayX, flapPoint, placements, source, rootAnchor, snapXY, snapPlacements, turnOf, poseAt, frameBox,
  isDrawn, cellAt, attachPoints, skullCentre, SLOT_ZONES,
  computeHairSway, sampleHairCoord,
} from './rig-math.js';
import {
  OUTLINE_HEX, darken,
  OLD_LAYOUTS, oldLayout, upgradeLayer,
  BLOCK_COLORS, blockoutSheet,
  LIGHTS, baseColour, shadeRamp, shadeCell, lintSheet, copyNearToFar,
} from './rig-sheet.js';
import {
  upscaledCell, sampleRotSprite, paintedJointRadius, fillJointBridge,
  eligibleFlatColors, shadeDeferredGroups, applyContactAO, computeSelOutPixel,
} from './puppet-fx.js';

export {
  OUTLINE_HEX, FAR_SHADE, PART_VI, SHEET_VI,
  frameAt, keyPose, joints, sheetOf, isFarCell, nearOf, farCellOf, partsOf,
  isFlap, flapPoints, FLAP_FLAT, FOLD_BEND, FOLD_DEEP, clothDarker, foldRows,
  PLEAT_FROM, PLEAT_CLOTH, PLEAT_GAP, GATHER, GATHER_DEEP, gatherLevels,
  swayX, flapPoint, placements, snapPlacements, poseAt, frameBox,
  OLD_LAYOUTS, oldLayout, upgradeLayer,
  BLOCK_COLORS, blockoutSheet,
  isDrawn, cellAt, attachPoints, skullCentre, SLOT_ZONES,
  LIGHTS, baseColour, shadeRamp, shadeCell, lintSheet, copyNearToFar,
  createPaletteStylist, OUTFIT_PRESETS, recolorSheet, applyOutfitPreset,
};

const RAD = Math.PI / 180;
const solid = v => (v >>> 24) > 0;
export const OUTLINE = hexToInt(OUTLINE_HEX);

const SHOULDER_GAP = 4;
const WAIST_ABOVE = 2;
const LOWER_BODY = new Set(['pelvis', 'thigh', 'shin', 'foot', 'far_thigh', 'far_shin', 'far_foot', 'flap_left', 'flap_back', 'flap_right']);
const HEAD_BELOW = 1;

const TIP = 1, DOT = 2, NOTCH = 4, LINE = 8;

function drawnMarks(P, sh, kind) {
  const m = new Uint8Array(sh.w * sh.h);
  for (const c of Object.values(P.sheets[kind].parts)) {
    const [x0, y0, x1, y1] = c.rect, at = (x, y) => (x < x0 || y < y0 || x >= x1 || y >= y1) ? 0 : sh.px[y * sh.w + x];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = at(x, y), ns = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)], n = ns.filter(solid).length;
      if (!solid(v)) { if (n >= 3) m[y * sh.w + x] = NOTCH; continue; }
      if (n <= 1) m[y * sh.w + x] |= TIP;
      if (n === 2 && ((solid(ns[0]) && solid(ns[1])) || (solid(ns[2]) && solid(ns[3])))) m[y * sh.w + x] |= LINE;
      if (n === 4 && ns.every(q => q === ns[0]) && ns[0] !== v) m[y * sh.w + x] |= DOT;
    }
  }
  return m;
}

function cleanTurn(px, who, src, W, H) {
  const set = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, on = [];
    if (x > 0 && px[i - 1]) on.push(i - 1); if (x < W - 1 && px[i + 1]) on.push(i + 1);
    if (y > 0 && px[i - W]) on.push(i - W); if (y < H - 1 && px[i + W]) on.push(i + W);
    if (px[i]) {
      if (on.length <= 1 && !(src[i] & (TIP | LINE))) set.push([i, -1]);
      else if (on.length === 4 && !(src[i] & DOT) && px[on[0]] !== px[i] && on.every(j => px[j] === px[on[0]])) set.push([i, on[0]]);
    } else if (on.length >= 3 && !(src[i] & NOTCH)) set.push([i, on[0]]);
  }
  const from = set.map(([, j]) => j < 0 ? [0, 0] : [px[j], who[j]]);
  set.forEach(([i], k) => { [px[i], who[i]] = from[k]; });
}

function cellEmptiness(P, sheets) {
  const out = {};
  for (const kind of ['head', 'body']) {
    const sh = sheets[kind];
    for (const [part, c] of Object.entries(P.sheets[kind].parts)) {
      let has = false;
      if (sh) for (let y = c.rect[1]; y < c.rect[3] && !has; y++) for (let x = c.rect[0]; x < c.rect[2]; x++) if (solid(sh.px[y * sh.w + x])) { has = true; break; }
      out[part] = !has;
    }
  }
  return out;
}

/* Dựng một khung nhân vật hoàn chỉnh theo quy trình 2 bước (Deferred 2D G-Buffer):
   - Lượt 1: Dựng toàn bộ các nhóm miếng vào ngăn xếp G-Buffer (albedo, partId, dấu chi tiết, nếp vải, cầu bù khớp).
   - Giữa 2 lượt: Đánh sáng tư thế toàn cục `shadeDeferredGroups` có xét che khuất liên bộ phận (loại bỏ hoàn toàn rim-light lọt vào hốc cằm, trán dưới tóc mái, nách và dưới gấu áo).
   - Lượt 2: Ghép thứ tự nhóm, vẽ vệt đòn đánh (smear), kẻ viền chọn lọc Sel-Out và áp bóng tiếp xúc Contact AO bên ngoài viền. */
export function bake(P, sheets, f, box, opt = {}) {
  const effSheets = opt.outfit && opt.outfit !== 'none'
    ? {
        head: sheets.head ? applyOutfitPreset(sheets.head, opt.outfit, { kind: 'head', P, palette: opt.palette, tokens: opt.tokens }) : null,
        body: sheets.body ? applyOutfitPreset(sheets.body, opt.outfit, { kind: 'body', P, palette: opt.palette, tokens: opt.tokens }) : null,
      }
    : sheets;

  const W = box.w, H = box.h, out = new Uint32Array(W * H), who = new Uint8Array(W * H), names = partsOf(P);
  const gfold = new Uint8Array(W * H), empty = cellEmptiness(P, effSheets);
  const marks = new Map(), markOf = (sh, kind) => { if (!marks.has(sh)) marks.set(sh, drawnMarks(P, sh, kind)); return marks.get(sh); };
  const boneMap = new Map(P.bones.map(b => [b.name, b]));
  const pose = joints(P, f), list = placements(P, f, opt.flaps), hide = new Set(opt.hide || []), noShade = new Set(opt.noShade || []);
  const neckId = names.indexOf('neck') + 1, chestId = names.indexOf('chest') + 1;
  const noShadeIds = noShade.size ? new Set([...noShade].map(n => names.indexOf(n) + 1).filter(Boolean)) : null;
  const anchor = opt.jointBridge ? rootAnchor(P, list) : null;
  const needStylist = !!(opt.stylist || opt.rampFar || opt.dynamicLight || opt.contactAO || opt.selOut);
  const stylist = needStylist ? (opt.stylist || createPaletteStylist(opt.palette || [], opt.tokens || {}, OUTLINE_HEX)) : null;
  const lightVec = Array.isArray(opt.dynamicLight) ? opt.dynamicLight : (opt.lightVec || [-1, -1]);
  const tone = opt.fold || (stylist ? v => stylist.darker(v, 1) : clothDarker);
  const ridge = stylist ? v => (stylist.isAtHighlightCap?.(v) ? v : stylist.lighter(v, 1)) : v => v;
  const foldStyle = opt.foldStyle || 'both', pleats = new Map();
  const pleatOf = (sh, cell) => {
    const k = pleats.get(sh) || pleats.set(sh, new Map()).get(sh);
    if (!k.has(cell)) k.set(cell, pleatInfo(sh, P.sheets.body.parts[cell]));
    return k.get(cell);
  };
  const farShade = opt.farTone || (opt.rampFar && stylist ? v => stylist.darker(v, 1) : v => darken(v, FAR_SHADE));
  const flatMaps = new Map();
  const getFlat = (sh, kind) => {
    if (!flatMaps.has(sh)) flatMaps.set(sh, eligibleFlatColors(P, sh, kind, stylist));
    return flatMaps.get(sh);
  };

  // LƯỢT 1: Dựng ngăn xếp G-Buffer cho mọi nhóm có pixel
  const groups = [];
  for (let g = 0, k = 0; g < P.draw_order.length; g++) {
    const gpx = new Uint32Array(W * H), gwho = new Uint8Array(W * H), gsrc = new Uint8Array(W * H);
    let any = false, tuck = null;
    const chain = new Map(), allowById = opt.dynamicLight ? new Map() : null;
    for (; k < list.length && list[k].g === g; k++) {
      const p = list[k], farCell = p.far && !p.rows ? farCellOf(P, p.part) : null;
      let sh = effSheets[p.kind], cell = p.part, dark = p.far;
      if (farCell && sh && !empty[farCell]) { cell = farCell; dark = false; }
      else if ((!sh || empty[p.part]) && opt.fill && !p.rows) sh = opt.fill[p.kind];
      if ((opt.only && opt.only !== cell && opt.only !== farCell) || hide.has(cell) || (farCell && hide.has(farCell))) continue;
      if (!sh) continue;
      const c = source(P, p, cell), [x0, y0, x1, y1] = c.rect, [jx, jy] = c.joint, rows = c.rows;
      const bMeta = p.bone ? boneMap.get(p.bone) : null, par = bMeta?.parent ? chain.get(bMeta.parent) : null;
      const [snapX, snapY] = snapXY(p, jx, jy, anchor), X = box.fx + snapX, Y = box.fy + snapY;
      const { right, co, si } = opt.rotSprite ? turnOf(p.turn) : { right: false, co: Math.cos(p.turn * RAD), si: Math.sin(p.turn * RAD) };
      const useRot = !!opt.rotSprite && !p.sway && !right;
      const up = useRot ? upscaledCell(sh, c.rect) : null;
      const hasHair = !!(opt.hair && p.kind === 'head' && p.part !== 'head');
      const r = Math.hypot(Math.max(jx - x0, x1 - jx), Math.max(jy - y0, y1 - jy)) + 1 + (p.sway ? 2 * Math.max(...p.sway.xs.map(Math.abs)) : 0) + (hasHair ? 4 : 0);
      const id = names.indexOf(cell) + 1, mk = markOf(sh, p.kind);
      if (allowById && !allowById.has(id)) {
        allowById.set(id, noShade.has(cell) || (farCell && noShade.has(farCell)) ? new Set() : getFlat(sh, p.kind).get(cell) || new Set());
      }
      if (p.sway && p.sway.i === 0 && Number.isFinite(p.rows[0])) tuck = Y + (p.rows[0] - jy) * p.sway.vy / p.sway.seg;
      for (let oy = Math.max(0, Math.floor(Y - r)); oy < Math.min(H, Math.ceil(Y + r)); oy++)
        for (let ox = Math.max(0, Math.floor(X - r)); ox < Math.min(W, Math.ceil(X + r)); ox++) {
          const dx = ox + 0.5 - X, dy = oy + 0.5 - Y;
          let sx, sy, v;
          if (p.sway) {
            const t = dy / p.sway.vy;
            sx = Math.floor(jx + dx - swayX(p.sway.xs, p.sway.i + t)); sy = Math.floor(jy + t * p.sway.seg);
            if (sx < x0 || sy < y0 || sx >= x1 || sy >= y1 || (rows && (sy + 0.5 < rows[0] || sy + 0.5 > rows[1]))) continue;
            v = sh.px[sy * sh.w + sx];
          } else if (useRot) {
            let ux = jx + dx * co + dy * si, uy = jy - dx * si + dy * co;
            if (hasHair) [ux, uy] = sampleHairCoord(p.part, ux, uy, jx, jy, c.rect, opt.hair);
            if (ux < x0 || uy < y0 || ux >= x1 || uy >= y1) continue;
            sx = Math.min(x1 - 1, Math.max(x0, Math.floor(ux))); sy = Math.min(y1 - 1, Math.max(y0, Math.floor(uy)));
            if (rows && (sy + 0.5 < rows[0] || sy + 0.5 > rows[1])) continue;
            v = sampleRotSprite(up, ux, uy);
          } else {
            let ux = jx + dx * co + dy * si, uy = jy - dx * si + dy * co;
            if (hasHair) [ux, uy] = sampleHairCoord(p.part, ux, uy, jx, jy, c.rect, opt.hair);
            sx = Math.floor(ux); sy = Math.floor(uy);
            if (sx < x0 || sy < y0 || sx >= x1 || sy >= y1 || (rows && (sy + 0.5 < rows[0] || sy + 0.5 > rows[1]))) continue;
            v = sh.px[sy * sh.w + sx];
          }
          const o = oy * W + ox, m = mk[sy * sh.w + sx];
          if (!solid(v)) { if (!gpx[o]) gsrc[o] |= m & NOTCH; continue; }
          let fold = 0;
          if (p.sway && foldStyle === 'rows') {
            if (p.sway.folds.size) {
              const nx = Math.max(sy + 1, Math.floor(jy + (dy + 1) / p.sway.vy * p.sway.seg));
              for (let r0 = sy; r0 < nx; r0++) if (p.sway.folds.has(r0)) fold = 1;
            }
          } else if (p.sway && foldStyle !== 'none') {
            const info = pleatOf(sh, cell);
            if (info.cloth.has(v)) fold = pleatAt(info, p.sway, P.sheets.body.parts[cell].joint[1], sx, sy, foldStyle, lightVec[0]);
          }
          if (p.sway && gfold[o] === id && !fold) continue;
          if (fold) gfold[o] = id;
          const c0 = fold === 1 ? tone(v) : fold === 2 ? ridge(v) : v;
          gpx[o] = dark ? farShade(c0) : c0; gwho[o] = id; gsrc[o] = m; any = true;
        }
      if (p.bone && !p.sway) {
        if (par && opt.jointBridge) {
          const parMeta = boneMap.get(bMeta.parent), pa = (P.part_angle[nearOf(P, par.cell)] ?? 90) * RAD;
          const ptx = par.c.joint[0] + Math.cos(pa) * parMeta.length, pty = par.c.joint[1] + Math.sin(pa) * parMeta.length;
          const rPar = paintedJointRadius(par.sh, par.c.rect, ptx, pty, P.part_angle[nearOf(P, par.cell)] ?? 90, -1);
          const rCur = paintedJointRadius(sh, c.rect, jx, jy, P.part_angle[nearOf(P, cell)] ?? 90, 1);
          const rFillet = Math.min(rPar.r, rCur.r) * 0.9;
          const col = rCur.color || rPar.color;
          const kx = (X + par.tipX) * 0.5, ky = (Y + par.tipY) * 0.5;
          if (fillJointBridge(gpx, gwho, W, H, kx, ky, rFillet, dark ? farShade(col) : col, id)) any = true;
        }
        const [bjx, bjy, btx, bty] = pose[p.bone];
        chain.set(p.bone, { sh, cell, c, X, Y, tipX: X + (btx - bjx), tipY: Y + (bty - bjy) });
      }
    }
    if (!any) continue;
    cleanTurn(gpx, gwho, gsrc, W, H);
    groups.push({
      g,
      px: gpx,
      who: gwho,
      src: gsrc,
      tuck,
      allowById,
      isGroupFar: P.draw_order[g].every(e => e.far),
    });
  }

  // ĐÁNH SÁNG HẬU KỲ G-BUFFER 2D TOÀN CỤC (xét che khuất giữa các nhóm trước khi kẻ viền)
  if (opt.dynamicLight && stylist) {
    shadeDeferredGroups(groups, W, H, lightVec, stylist, names);
  }

  // LƯỢT 2: Ghép nhóm, vệt đòn đánh, viền chọn lọc Sel-Out & bóng tiếp xúc Contact AO
  for (const G of groups) {
    const { g, px: gpx, who: gwho, tuck } = G;
    const wj = P.draw_order[g].some(e => e.part === 'chest') && pose.chest;
    const sj = (P.draw_order[g].some(e => e.bone === 'near_upper_arm') && pose.near_upper_arm) || (wj && pose.far_upper_arm);
    const sx = sj && box.fx + sj[0], sy = sj && box.fy + sj[1];
    const ua = P.draw_order[g].some(e => e.bone === 'near_upper_arm') && names.indexOf('upper_arm') + 1;
    const al = ua && Math.hypot(sj[2] - sj[0], sj[3] - sj[1]), ax = ua && (sj[2] - sj[0]) / al, ay = ua && (sj[3] - sj[1]) / al;
    const wx = wj && box.fx + wj[0], wy = wj && box.fy + wj[1], wl = wj && Math.hypot(wj[2] - wj[0], wj[3] - wj[1]);
    const ux = wj && (wj[2] - wj[0]) / wl, uy = wj && (wj[3] - wj[1]) / wl;

    if (opt.smearPose && P.draw_order[g].some(e => e.bone === 'near_upper_arm') && !opt.only) {
      const keep = new Set(['forearm', 'hand']);
      const hideRest = names.filter(nm => !keep.has(nm));
      const trail = bake(P, effSheets, opt.smearPose, box, {
        ...opt, outfit: null, smearPose: null, smear: false, outline: false, dynamicLight: null, contactAO: false,
        hide: [...(opt.hide || []), ...hideRest],
      }).px;
      const trailTone = opt.smearTone || (stylist ? v => (stylist.isAtHighlightCap?.(v) ? v : stylist.lighter(v, 1)) : v => v);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (trail[i] && !gpx[i] && ((x + y) & 1) === 0) out[i] = trailTone(trail[i]);
      }
    }

    const lined = opt.contactAO && stylist && opt.outline !== false ? new Uint8Array(W * H) : null;
    const isNeck = neckId && P.draw_order[g].some(e => e.part === 'neck');
    const hj = P.draw_order[g].some(e => e.part === 'head') && pose.head, hl = hj && Math.hypot(hj[2] - hj[0], hj[3] - hj[1]);
    const hx = hj && box.fx + hj[0], hy = hj && box.fy + hj[1], hdx = hj && (hj[2] - hj[0]) / hl, hdy = hj && (hj[3] - hj[1]) / hl;

    if (opt.outline !== false) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (gpx[i]) continue;
      if (tuck !== null && y + 0.5 < tuck) continue;
      if (who[i] && ((x > 0 && gwho[i - 1] === who[i]) || (x < W - 1 && gwho[i + 1] === who[i]) || (y > 0 && gwho[i - W] === who[i]) || (y < H - 1 && gwho[i + W] === who[i]))) continue;
      if (isNeck && !((x > 0 && gpx[i - 1]) || (x < W - 1 && gpx[i + 1]))) continue;
      if (hj && neckId && who[i] === neckId) continue;
      if (hj && neckId && y > 0 && y < H - 1 && who[i + W] === neckId && gpx[i - W]) { out[i] = out[i + W]; who[i] = neckId; continue; }
      if (hj && out[i] && (who[i] === 0 || who[i] === chestId) && (x + 0.5 - hx) * hdx + (y + 0.5 - hy) * hdy <= HEAD_BELOW) continue;
      if (wj && neckId && who[i] === neckId) continue;
      if (sj && out[i] && Math.hypot(x + 0.5 - sx, y + 0.5 - sy) <= SHOULDER_GAP) continue;
      if (ua && out[i] && (x + 0.5 - sx) * ax + (y + 0.5 - sy) * ay <= 0
        && [x > 0 && i - 1, x < W - 1 && i + 1, y > 0 && i - W, y < H - 1 && i + W].every(k => k === false || !gpx[k] || gwho[k] === ua)) continue;
      if (wj && out[i] && (who[i] === 0 || LOWER_BODY.has(names[who[i] - 1]))) {
        const u = (x + 0.5 - wx) * ux + (y + 0.5 - wy) * uy;
        if (u <= WAIST_ABOVE) continue;
      }
      if ((x > 0 && gpx[i - 1]) || (x < W - 1 && gpx[i + 1]) || (y > 0 && gpx[i - W]) || (y < H - 1 && gpx[i + W])) {
        out[i] = opt.selOut && stylist ? computeSelOutPixel(x, y, W, H, gpx, gwho, out, who, names, lightVec, stylist) : OUTLINE;
        who[i] = 0; if (lined) lined[i] = 1;
      }
    }

    if (opt.contactAO && stylist) applyContactAO(out, who, gpx, gwho, W, H, lightVec, stylist, lined, noShadeIds);
    for (let i = 0; i < W * H; i++) if (gpx[i]) { out[i] = gpx[i]; who[i] = gwho[i]; }
  }
  return { px: out, who };
}

export function bakeAt(P, sheets, clip, t, box, opt = {}) {
  const f = frameAt(clip, t, opt), flaps = flapPoints(P, clip, t, opt);
  const hair = opt.hairPhysics ? computeHairSway(P, joints, (c, tt) => frameAt(c, tt, opt), clip, t) : null;
  let smearPose = null;
  if (opt.smear) {
    const dur = clip.frames.length / clip.fps;
    const tPrev = clip.loop ? (((t - 0.035) % dur) + dur) % dur : Math.max(0, t - 0.035);
    if (Math.abs(tPrev - t) > 1e-4) {
      const fPrev = frameAt(clip, tPrev, opt), j0 = joints(P, f).near_hand, j1 = joints(P, fPrev).near_hand;
      if (j0 && j1 && j0[2] >= 6 && (j0[2] - j1[2]) >= 2.0 && Math.hypot(j0[2] - j1[2], j0[3] - j1[3]) >= 4.4) {
        const tMid = clip.loop ? (((t - 0.0175) % dur) + dur) % dur : Math.max(0, t - 0.0175);
        smearPose = frameAt(clip, tMid, opt);
      }
    }
  }
  return bake(P, sheets, f, box, { ...opt, flaps, hair, smearPose });
}

/* ---------------- xuất ---------------- */
export const sheetFileName = (clip, box, n) => clip + '_' + box.w + 'x' + box.h + '_' + n + 'f.png';

export function bakeClips(P, sheets, box = frameBox(P), opt = {}) {
  const sub = Math.max(1, Math.round(opt.subframes || 1));
  const passOpts = { ...opt };
  if (sub > 1 && passOpts.smooth === undefined) passOpts.smooth = true;
  const preRecolored = passOpts.outfit && passOpts.outfit !== 'none'
    ? {
        head: sheets.head ? applyOutfitPreset(sheets.head, passOpts.outfit, { kind: 'head', P, palette: passOpts.palette, tokens: passOpts.tokens }) : null,
        body: sheets.body ? applyOutfitPreset(sheets.body, passOpts.outfit, { kind: 'body', P, palette: passOpts.palette, tokens: passOpts.tokens }) : null,
      }
    : sheets;
  if (preRecolored !== sheets) passOpts.outfit = null;

  return Object.entries(P.clips).map(([name, clip]) => {
    const n = clip.frames.length * sub, fps = clip.fps * sub, W = box.w * n, px = new Uint32Array(W * box.h);
    for (let i = 0; i < n; i++) {
      const f = bakeAt(P, preRecolored, clip, i / fps, box, passOpts).px;
      for (let y = 0; y < box.h; y++) px.set(f.subarray(y * box.w, (y + 1) * box.w), y * W + i * box.w);
    }
    return { clip: name, n, fps, sub, loop: !!clip.loop, w: W, h: box.h, px, file: sheetFileName(name, box, n) };
  });
}

export function bakeManifest(P, box, baked, names = {}, opt = {}) {
  return {
    format: 'genesis.puppet.bake.v1', source: P.format, head: names.head || null, body: names.body || null,
    frame: { w: box.w, h: box.h }, feet: { x: box.fx, y: box.fy }, height: P.height,
    outline: opt.outline === false ? null : (opt.selOut ? 'selective' : OUTLINE_HEX),
    subframes: baked[0]?.sub || 1,
    ...(opt.outfit && opt.outfit !== 'none' ? { outfit: opt.outfit } : {}),
    note: 'feet: điểm chân trong khung (pixel, gốc trên-trái, y là mặt đất). Mỗi file một clip, một hàng khung. '
      + 'grip: mỗi khung [x, y, góc] của tay gần (tay cầm kiếm): giữa xương bàn tay, cùng gốc với feet, góc độ (0 = phải, 90 = xuống).',
    clips: Object.fromEntries(baked.map(b => {
      // what the rig says besides the poses (marks, step, rise, climb), and where the sword hand is on each frame: the
      // game draws the sword as a layer of its own (session "Tích hợp animation nhân vật", 2026-12-04)
      const { fps, loop, frames, ...extra } = P.clips[b.clip] || {};
      return [b.clip, { file: b.file, frames: b.n, fps: b.fps, loop: b.loop, ...extra, grip: gripOf(P, P.clips[b.clip], b.n, b.fps, box) }];
    })),
  };
}

/** [x, y, angle] per baked frame: the middle of the near hand's bone in frame pixels, and the way it points. */
export function gripOf(P, clip, n, fps, box) {
  if (!clip) return [];
  const r = v => Math.round(v * 10) / 10;
  return Array.from({ length: n }, (_, i) => {
    const [ax, ay, bx, by] = joints(P, frameAt(clip, i / fps)).near_hand;
    return [r((ax + bx) / 2 + box.fx), r((ay + by) / 2 + box.fy), r(Math.atan2(by - ay, bx - ax) * 180 / Math.PI)];
  });
}
