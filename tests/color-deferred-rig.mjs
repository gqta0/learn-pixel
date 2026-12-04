import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hexToInt, intToHex } from '../js/color.js';
import { V4_COLORS, V4_RAMPS, V4_COMMON, V4_ACCENTS, V4_SHADE_TOKENS } from '../js/genesis-v4.js';
import {
  indexPalette, createPaletteStylist, stepPixelOnRamp,
  OUTFIT_PRESETS, recolorSheet, applyOutfitPreset,
} from '../js/color-engine.js';
import {
  frameBox, bake, bakeAt, blockoutSheet, shadeRamp, shadeCell, partsOf, LIGHTS,
} from '../js/puppet.js';
import { eligibleFlatColors, shadePoseGroup } from '../js/puppet-fx.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const P = JSON.parse(read('data/puppet.json'));
const WHITE = hexToInt('#ffffff');

const blank = kind => {
  const [w, h] = P.sheets[kind].size;
  return { w, h, px: new Uint32Array(w * h) };
};
const fillCell = (sh, rect, v) => {
  for (let y = rect[1]; y < rect[3]; y++)
    for (let x = rect[0]; x < rect[2]; x++) sh.px[y * sh.w + x] = v;
};

test('HTML audit: no duplicate element IDs across any HTML page and explicit rig sections exist', () => {
  for (const file of ['index.html', 'puppet.html', 'tile.html', 'ti-le.html']) {
    const html = read(file);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    const seen = new Set(), dupes = [];
    for (const id of ids) {
      if (seen.has(id)) dupes.push(id);
      seen.add(id);
    }
    assert.deepEqual(dupes, [], `${file} có ID bị trùng: ${dupes.join(', ')}`);
  }

  const indexHtml = read('index.html');
  assert.match(indexHtml, /id="rigShadeGrid"/, 'lưới bật/tắt bóng từng miếng dùng #rigShadeGrid');
  assert.match(indexHtml, /<button[^>]*id="rigShade"/, 'nút Đổ bóng miếng này giữ #rigShade duy nhất');
  for (const sec of ['setup', 'preview', 'char-files', 'parts', 'shade-tools', 'guides', 'lint', 'bundle']) {
    assert.match(indexHtml, new RegExp(`data-rig-section="${sec}"`), `thiếu data-rig-section="${sec}"`);
  }

  const layoutSrc = read('js/editor-layout.js');
  assert.doesNotMatch(layoutSrc, /previousElementSibling/, 'editor-layout không còn cắt DOM bằng previousElementSibling');
  assert.doesNotMatch(layoutSrc, /querySelector\('p:last-child'\)/, 'editor-layout không còn ghi đè p:last-child');
});

test('Color Engine (OKLCH): all 218 Genesis v4 colors are indexed and non-white colors never burn to #ffffff', () => {
  const atlas = indexPalette(V4_COLORS, V4_SHADE_TOKENS);
  assert.equal(atlas.byHex.size, V4_COLORS.length, 'mọi màu trong V4_COLORS đều có dải đổ bóng');

  const sty = createPaletteStylist(V4_COLORS, V4_SHADE_TOKENS);
  const v4Ints = new Set(V4_COLORS.map(h => hexToInt(h)));

  for (const hex of [...V4_COLORS, '#806f95']) {
    const v = hexToInt(hex);
    for (const step of [1, 2, 3]) {
      const d = sty.darker(v, step);
      const l = sty.lighter(v, step);
      assert.ok(v4Ints.has(d), `${hex} darker(${step}) lọt ra ngoài V4: ${intToHex(d)}`);
      assert.ok(v4Ints.has(l), `${hex} lighter(${step}) lọt ra ngoài V4: ${intToHex(l)}`);
      if (hex !== '#ffffff') {
        assert.notEqual(l, WHITE, `${hex} lighter(${step}) bị cháy trắng thành #ffffff`);
      }
    }
  }

  // Áo trắng #f1edf2 và kem #cdc1b5 trong V4_COMMON giữ khối mềm, không lọt lên #ffffff
  assert.equal(intToHex(sty.darker(hexToInt('#f1edf2'), 1)), '#cdc1b5');
  assert.equal(intToHex(sty.lighter(hexToInt('#f1edf2'), 1)), '#f1edf2');
  assert.equal(intToHex(sty.darker(hexToInt('#cdc1b5'), 1)), '#857870');
  assert.equal(intToHex(sty.lighter(hexToInt('#cdc1b5'), 1)), '#f1edf2');

  // Màu điểm nhấn sáng (vàng tia lửa, băng lam, bạc hà) không bao giờ bị hút vào #ffffff
  for (const acc of V4_ACCENTS) {
    assert.notEqual(sty.lighter(hexToInt(acc), 1), WHITE, `màu lẻ ${acc} cháy trắng`);
  }

  // Chất liệu tán xạ mờ (da, vải, tóc, lá): bậc gốc (2) sáng lên bậc 4 (idx 3), bậc 4 ghìm trần không nhảy vọt lên bậc 5 điểm sáng (idx 4)
  for (const rampName of ['Da sáng', 'Áo lam', 'Vải hồng', 'Tóc vàng', 'Lá non']) {
    const r = V4_RAMPS.find(x => x.name === rampName).colors;
    assert.equal(intToHex(sty.lighter(hexToInt(r[2]), 1)), r[3], `${rampName}: màu gốc phải lên Mặt sáng`);
    assert.equal(intToHex(sty.lighter(hexToInt(r[3]), 1)), r[3], `${rampName}: Mặt sáng không được tự nhảy lên Điểm sáng bậc 5`);
  }

  // Kim loại & năng lượng vẫn giữ được ánh kim bậc 5 mà không rơi khỏi dải sang #ffffff
  for (const rampName of ['Vàng', 'Bạc', 'Lửa đỏ']) {
    const r = V4_RAMPS.find(x => x.name === rampName).colors;
    assert.equal(intToHex(sty.lighter(hexToInt(r[3]), 1)), r[4], `${rampName}: kim loại/năng lượng lên được bậc 5`);
    assert.equal(intToHex(sty.lighter(hexToInt(r[4]), 1)), r[4], `${rampName}: bậc 5 ghìm trong dải, không sang #ffffff`);
  }
});

test('Anti-double-shading: cells pre-shaded with shadeCell or 2-tone highlights never double-promote', () => {
  const sty = createPaletteStylist(V4_COLORS, V4_SHADE_TOKENS);
  const box = frameBox(P), body = blank('body');
  const chestRect = P.sheets.body.parts.chest.rect;
  const blue = V4_RAMPS.find(r => r.name === 'Áo lam').colors;

  // Tô kín ngực bằng màu gốc Áo lam rồi bấm "Đổ bóng miếng này" (shadeCell tạo viền sáng 1 px ~5% diện tích)
  fillCell(body, chestRect, hexToInt(blue[2]));
  const ramp = shadeRamp(hexToInt(blue[2]), V4_COLORS, V4_SHADE_TOKENS);
  body.px = shadeCell(body.px, body.w, chestRect, LIGHTS['↖'], ramp).px;

  const flat = eligibleFlatColors(P, body, 'body', sty).get('chest');
  assert.equal(flat.size, 0, 'ô ngực đã đổ bóng tĩnh 3 bậc không được phép đổ bóng động chồng lần hai');

  const lit = bakeAt(P, { body }, P.clips.idle, 0, box, {
    outline: false, stylist: sty, dynamicLight: [-1, -1], only: 'chest',
  }).px;
  assert.ok(!lit.includes(hexToInt(blue[4])), 'không sinh ra bậc 5 cháy sáng');
  assert.ok(!lit.includes(hexToInt(blue[0])), 'không bị nhân đôi bóng tối thành bậc 1 sâu');

  // Ô vẽ tay 2 bậc trên kim loại Vàng (60% bậc 3 + 40% bậc 4): bậc 4 nằm trong noLight nên không nhảy lên bậc 5
  const gold = V4_RAMPS.find(r => r.name === 'Vàng').colors;
  const body2 = blank('body');
  for (let y = chestRect[1]; y < chestRect[3]; y++) {
    for (let x = chestRect[0]; x < chestRect[2]; x++) {
      body2.px[y * body2.w + x] = (x - chestRect[0]) < 10 ? hexToInt(gold[3]) : hexToInt(gold[2]);
    }
  }
  const flat2 = eligibleFlatColors(P, body2, 'body', sty).get('chest');
  assert.ok(flat2.noLight.has(hexToInt(gold[3])), 'bậc sáng vẽ sẵn phải được khoá noLight');
});

test('Deferred 2D G-Buffer: suppresses rim-light in occluded crevices (neck under chin, forehead under bangs) and concave L-corners', () => {
  const sty = createPaletteStylist(V4_COLORS, V4_SHADE_TOKENS);
  const box = frameBox(P), W = box.w, names = partsOf(P);
  const skin = V4_RAMPS.find(r => r.name === 'Da sáng').colors;
  const hair = V4_RAMPS.find(r => r.name === 'Tóc đen tím').colors;
  const skinBase = hexToInt(skin[2]), skinLit = hexToInt(skin[3]);

  const head = blank('head'), body = blank('body');
  fillCell(head, P.sheets.head.parts.head.rect, skinBase);
  fillCell(body, P.sheets.body.parts.neck.rect, skinBase);
  fillCell(body, P.sheets.body.parts.chest.rect, skinBase);

  // Tóc mái phủ nửa trên của đầu
  const hf = P.sheets.head.parts.hair_front.rect;
  const midY = Math.floor((hf[1] + hf[3]) * 0.55);
  fillCell(head, [hf[0], hf[1], hf[2], midY], hexToInt(hair[2]));

  const neckId = names.indexOf('neck') + 1;
  const headId = names.indexOf('head') + 1;
  const hairFrontId = names.indexOf('hair_front') + 1;

  // 1. Cổ khi đứng một mình thì mép trên-trái có đón sáng; khi ghép đầu lên trên thì hốc cổ sát dưới cằm tuyệt đối không loé sáng
  const soloNeck = bakeAt(P, { head, body }, P.clips.idle, 0, box, {
    outline: false, only: 'neck', stylist: sty, dynamicLight: [-1, -1],
  });
  assert.ok(soloNeck.px.includes(skinLit), 'cổ đứng riêng lẻ có viền sáng');

  const full = bakeAt(P, { head, body }, P.clips.idle, 0, box, {
    outline: false, stylist: sty, dynamicLight: [-1, -1],
  });
  for (let y = 2; y < box.h; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (full.who[i] === neckId && (full.who[i - W] === headId || full.who[i - 2 * W] === headId)) {
        assert.notEqual(full.px[i], skinLit, `cổ sát dưới cằm tại (${x},${y}) không được loé viền sáng`);
      }
      if (full.who[i] === headId && (full.who[i - W] === hairFrontId || full.who[i - 2 * W] === hairFrontId)) {
        assert.notEqual(full.px[i], skinLit, `trán sát dưới tóc mái tại (${x},${y}) không được loé viền sáng`);
      }
    }
  }

  // 2. Góc lõm chữ L nội bộ không được sinh chấm sáng đơn độc
  const gpx = new Uint32Array(10 * 10), gwho = new Uint8Array(10 * 10), gsrc = new Uint8Array(10 * 10);
  // Khối chữ L ngược che cả bên trái (3,4) lẫn bên trên (4,3), chỉ hở ô chéo (3,3)
  for (let y = 2; y <= 8; y++) for (let x = 2; x <= 8; x++) {
    if (x <= 3 && y <= 3) continue;
    gpx[y * 10 + x] = skinBase;
    gwho[y * 10 + x] = 1;
  }
  shadePoseGroup(gpx, gwho, gsrc, 10, 10, [-1, -1], sty, new Map([[1, new Set([skinBase])]]), false);
  assert.notEqual(gpx[4 * 10 + 4], skinLit, 'đáy góc lõm chữ L (4,4) không được gắn chấm sáng giả');
});

test('Multi-material shadeStep brush: steps each pixel along its own material ramp without cross-contamination', () => {
  const skinRamp = V4_RAMPS.find(r => r.name === 'Da sáng').colors;
  const blueRamp = V4_RAMPS.find(r => r.name === 'Áo lam').colors;
  const goldRamp = V4_RAMPS.find(r => r.name === 'Vàng').colors;

  // Đang mở dải Da sáng nhưng quẹt bút Tô khối qua Áo lam, Vàng và Vải trắng ngà: mỗi chất liệu tự đi trên dải của nó!
  assert.equal(intToHex(stepPixelOnRamp(hexToInt(blueRamp[2]), 1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), blueRamp[3]);
  assert.equal(intToHex(stepPixelOnRamp(hexToInt(blueRamp[2]), -1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), blueRamp[1]);
  assert.equal(intToHex(stepPixelOnRamp(hexToInt(goldRamp[2]), 1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), goldRamp[3]);
  assert.equal(intToHex(stepPixelOnRamp(hexToInt(skinRamp[2]), 1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), skinRamp[3]);

  // Quẹt sáng trên vải trắng #f1edf2 ghìm lại ở #f1edf2, không làm cháy mảng vải sang #ffffff
  assert.equal(intToHex(stepPixelOnRamp(hexToInt('#cdc1b5'), 1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), '#f1edf2');
  assert.equal(intToHex(stepPixelOnRamp(hexToInt('#f1edf2'), 1, skinRamp, V4_COLORS, V4_SHADE_TOKENS)), '#f1edf2');
});

test('1-Click Outfit / Sect Recolor: swaps cloth/trim/accent steps cleanly, preserves skin & hair, and bakes white robes without #ffffff blowout', () => {
  const v4Set = new Set(V4_COLORS);
  assert.ok(OUTFIT_PRESETS.length >= 8);
  for (const p of OUTFIT_PRESETS) {
    for (const role of ['cloth', 'trim', 'accent']) {
      assert.equal(p[role].length, 5, `${p.id}.${role}`);
      for (const c of p[role]) assert.ok(v4Set.has(c), `${p.id}.${role}: ${c} ngoài bảng V4`);
    }
  }

  const head = blank('head'), body = blank('body');
  const skin = V4_RAMPS.find(r => r.name === 'Da sáng').colors;
  const hair = V4_RAMPS.find(r => r.name === 'Tóc đen tím').colors;
  const blue = V4_RAMPS.find(r => r.name === 'Áo lam').colors;
  const silver = V4_RAMPS.find(r => r.name === 'Bạc').colors;

  fillCell(head, P.sheets.head.parts.head.rect, hexToInt(skin[2]));
  fillCell(head, P.sheets.head.parts.hair_back.rect, hexToInt(hair[2]));
  fillCell(head, P.sheets.head.parts.accessory.rect, hexToInt(blue[2]));

  // Thân vẽ áo lam 3 bậc (bóng, gốc, sáng) + cẳng chân màu da + giày bạc
  const ch = P.sheets.body.parts.chest.rect;
  for (let y = ch[1]; y < ch[3]; y++) {
    for (let x = ch[0]; x < ch[2]; x++) {
      const step = x < ch[0] + 5 ? 3 : x > ch[2] - 6 ? 1 : 2;
      body.px[y * body.w + x] = hexToInt(blue[step]);
    }
  }
  fillCell(body, P.sheets.body.parts.hand.rect, hexToInt(skin[2]));
  fillCell(body, P.sheets.body.parts.foot.rect, hexToInt(silver[2]));
  fillCell(body, P.sheets.body.parts.flap_left.rect, hexToInt(blue[2]));

  for (const preset of OUTFIT_PRESETS) {
    const rBody = applyOutfitPreset(body, preset.id, { kind: 'body', P, palette: V4_COLORS, tokens: V4_SHADE_TOKENS });
    const rHead = applyOutfitPreset(head, preset.id, { kind: 'head', P, palette: V4_COLORS, tokens: V4_SHADE_TOKENS });

    // Da tay, da mặt và tóc sau phải giữ nguyên tuyệt đối
    const handRect = P.sheets.body.parts.hand.rect;
    assert.equal(rBody.px[handRect[1] * body.w + handRect[0]], hexToInt(skin[2]), `${preset.id} làm đổi màu da tay`);
    const headRect = P.sheets.head.parts.head.rect;
    assert.equal(rHead.px[headRect[1] * head.w + headRect[0]], hexToInt(skin[2]), `${preset.id} làm đổi màu da mặt`);
    const hbRect = P.sheets.head.parts.hair_back.rect;
    assert.equal(rHead.px[hbRect[1] * head.w + hbRect[0]], hexToInt(hair[2]), `${preset.id} làm đổi màu tóc`);

    // 3 bậc sáng-tối của ngực phải được ánh xạ đúng vào bậc [3, 2, 1] của preset.cloth
    assert.equal(rBody.px[ch[1] * body.w + ch[0] + 1], hexToInt(preset.cloth[3]), `${preset.id} bậc sáng áo`);
    assert.equal(rBody.px[ch[1] * body.w + ch[0] + 10], hexToInt(preset.cloth[2]), `${preset.id} bậc gốc áo`);
    assert.equal(rBody.px[ch[1] * body.w + ch[2] - 2], hexToInt(preset.cloth[1]), `${preset.id} bậc bóng áo`);
  }

  // Ghép thử môn phái Bạch y (áo trắng ngà) với đầy đủ RotSprite + Bóng G-Buffer + AO + Sel-Out:
  // mọi pixel đều nằm trong V4_COLORS và KHÔNG CÓ BẤT KỲ PIXEL #ffffff CHÁY TRẮNG NÀO!
  const sty = createPaletteStylist(V4_COLORS, V4_SHADE_TOKENS);
  const box = frameBox(P), v4Ints = new Set(V4_COLORS.map(h => hexToInt(h)));
  for (const [clipName, fi] of [['idle', 0], ['run', 2], ['punch', 4], ['jump', 3]]) {
    const clip = P.clips[clipName];
    const { px } = bakeAt(P, { head, body }, clip, fi / clip.fps, box, {
      outfit: 'bach-y', palette: V4_COLORS, tokens: V4_SHADE_TOKENS,
      rotSprite: true, jointBridge: true, smooth: true, hairPhysics: true, smear: true,
      stylist: sty, rampFar: true, dynamicLight: [-1, -1], contactAO: true, selOut: true,
    });
    for (const v of px) {
      if (!v) continue;
      assert.ok(v4Ints.has(v), `${clipName}: màu ngoài bảng ${intToHex(v)}`);
      assert.notEqual(v, WHITE, `${clipName}: Bạch y không được cháy sang #ffffff`);
    }
  }

  // Đổi màu tường minh qua recolorSheet
  const swapped = recolorSheet(body, { 'Áo lam': V4_RAMPS.find(r => r.name === 'Vải đỏ thẫm').colors }, V4_COLORS, V4_SHADE_TOKENS);
  assert.ok(swapped.changed > 0);
});
