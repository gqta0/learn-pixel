// Bố cục khổ điện thoại của trang Vẽ thường và Ghép rối (dùng chung markup index.html).
const assert = require('node:assert/strict');

async function phonePage(browser, origin, path, size={width:375,height:812}) {
  const page = await browser.newPage({viewport:size, hasTouch:true, isMobile:true, deviceScaleFactor:2});
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin+path);
  await page.waitForSelector('#board');
  await page.waitForFunction(() => !document.querySelector('.app')?.inert);   // khởi động xong mới gỡ inert
  return {page, errors};
}

async function checkPortrait(browser, origin, path) {
  const {page, errors} = await phonePage(browser, origin, path);
  try {
    const wrap = await page.locator('#wrap').boundingBox();
    assert.ok(wrap.height >= 487, `${path}: canvas cao ${wrap.height}px, cần ≥ 60% của 812`);
    const top = await page.locator('.topbar').boundingBox();
    assert.ok(top.height <= 48, `${path}: thanh trên cao ${top.height}px`);
    assert.equal(await page.locator('#sizeW').isVisible(), false, `${path}: ô khổ phải nằm sau ⋯`);
    await page.locator('#stageMenuBtn').tap();
    assert.ok(await page.locator('#sizeW').isVisible(), `${path}: ⋯ phải mở ô khổ`);
    await page.locator('#stageMenuBtn').tap();
    assert.equal(await page.locator('#sizeW').isVisible(), false, `${path}: chạm ⋯ lần nữa thì đóng`);
    assert.equal(await page.locator('#quickRamp .swatch').count(), 5, `${path}: dải 5 màu`);
    const qb = await page.locator('#quickbar').boundingBox();
    assert.ok(qb.height <= 56, `${path}: thanh dụng cụ cao ${qb.height}px, phải một hàng`);
    assert.ok(qb.y >= wrap.y + wrap.height - 1, `${path}: thanh dụng cụ nằm dưới canvas`);
    assert.equal(await page.locator('#drawStatus').isVisible(), false, `${path}: dòng phím tắt ẩn trên điện thoại`);
    assert.equal(await page.locator('#qbUndo').isVisible(), false, `${path}: ↶ chỉ còn trên thanh trên`);
    // B2: bản vẽ 32×32 mới vừa khung theo phần đệm thật (×11 = 352px ở bề ngang 375)
    const fitted = await page.locator('#board').boundingBox();
    assert.ok(fitted.width >= 350, `${path}: canvas 32×32 chỉ rộng ${fitted.width}px`);
    await page.evaluate(async () => { const {setZoom} = await import('/js/render.js'); setZoom(3); });
    assert.ok((await page.locator('#board').boundingBox()).width < 120);
    await page.locator('#zoomChip').tap();
    assert.ok((await page.locator('#board').boundingBox()).width >= 350, `${path}: chạm ×N phải vừa khung lại`);
    // Ghép rối: sheet một khung, không có dải khung hình
    if (path === '/puppet.html') assert.equal(await page.locator('.filmstrip').isVisible(), false, 'Ghép rối không có dải khung hình');
    else {
    // B3: dải khung thu gọn, ô xem trước nổi
    assert.ok((await page.locator('#frameMini').boundingBox()).height <= 48, `${path}: hàng khung thu gọn quá cao`);
    assert.equal(await page.locator('#frames').isVisible(), false, `${path}: dải ảnh nhỏ thu gọn mặc định`);
    await page.locator('#miniAdd').tap();
    assert.equal(await page.locator('#frPos').textContent(), '2/2');
    await page.locator('#frPrev').tap();
    assert.equal(await page.locator('#frPos').textContent(), '1/2');
    await page.locator('#frNext').tap();
    assert.equal(await page.locator('#frPos').textContent(), '2/2');
    await page.locator('#frameToggle').tap();
    assert.ok(await page.locator('#frames').isVisible(), `${path}: ⌃ mở dải ảnh nhỏ`);
    await page.locator('#frameToggle').tap();
    const fp = page.locator('.float-preview');
    if (path === '/puppet.html') assert.equal(await fp.isVisible(), false, 'Ghép rối đã có rối nổi');
    else {
      assert.ok(await fp.isVisible(), 'ô xem trước nổi trên canvas');
      const ca = await page.locator('.canvasarea').boundingBox(), b0 = await fp.boundingBox();
      await page.mouse.move(b0.x+b0.width/2, b0.y+b0.height/2); await page.mouse.down();
      await page.mouse.move(ca.x-200, ca.y-200, {steps:5}); await page.mouse.up();
      const b = await fp.boundingBox();
      assert.ok(b.x >= ca.x - 1 && b.y >= ca.y - 1, 'kéo ra ngoài vẫn kẹp trong vùng canvas');
      const playing = () => page.evaluate(async () => (await import('/js/state.js')).view.playing);
      await fp.tap(); assert.equal(await playing(), true, 'chạm ô xem trước = chạy');
      await fp.tap(); assert.equal(await playing(), false);
    }
    }
    // B4: bảng ≤ 40% không đè canvas, canvas vừa khung lại
    for (const view of ['colors','layers','tools']) {
      const navBtn = page.locator(`#mnav [data-view="${view}"]`);
      if (!await navBtn.isVisible()) continue;          // Ghép rối không có thẻ Lớp
      await navBtn.tap();
      const sheet = page.locator(view==='tools' ? '#editorTools' : '#editorPanel');
      const panel = await sheet.boundingBox(), w = await page.locator('#wrap').boundingBox();
      assert.ok(panel.height <= 0.42*812, `${path} ${view}: bảng cao ${panel.height}px`);
      assert.ok(w.y + w.height <= panel.y + 1, `${path} ${view}: bảng đè lên canvas (${w.y+w.height} > ${panel.y})`);
      assert.ok(w.height >= 0.4*812, `${path} ${view}: canvas còn ${w.height}px`);
      await page.waitForTimeout(100);
      const board = await page.locator('#board').boundingBox();
      assert.ok(board.width <= w.width, `${path} ${view}: canvas chưa vừa lại`);
    }
    assert.equal(await page.locator('#tools').isVisible(), false, `${path}: lưới dụng cụ trùng thanh nhanh`);
    assert.ok(await page.locator('#brush').isVisible() && await page.locator('#pixPerfBtn').isVisible(), `${path}: bảng Cọ còn tuỳ chọn`);
    await page.locator('#mnav [data-view="draw"]').tap();
    await page.locator('#wsMenuBtn').tap();
    const links = await page.locator('.popup .btn', {hasText:/Ghép rối|Vẽ tile|Vẽ thường/}).count();
    assert.equal(links, 3, `${path}: ≡ phải liệt kê ba trang`);
    assert.deepEqual(errors, [], `${path}: lỗi trang`);
  } finally {
    await page.close();
  }
}

async function checkLandscape(browser, origin, path) {
  const {page} = await phonePage(browser, origin, path, {width:812,height:375});
  try {
    const wrap = await page.locator('#wrap').boundingBox();
    assert.ok(wrap.width >= 400, `${path}: điện thoại ngang, canvas rộng ${wrap.width}px`);
  } finally {
    await page.close();
  }
}

// Rời trang (hoặc mất mạng) khi data/puppet.json chưa về mà bản nháp đang là một sheet: trang không được sập.
async function checkPuppetWithoutRig(browser, origin) {
  const page = await browser.newPage({viewport:{width:375,height:812}, hasTouch:true, isMobile:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('lo-pixel-save-puppet', JSON.stringify({
    app:'lo-pixel', version:2, name:'Sheet cũ', w:8, h:8, layers:[{name:'a',vis:true}], frames:[[[0,64]]], puppet:'head'
  })));
  await page.route('**/data/puppet.json', route => route.abort());
  try {
    await page.goto(origin+'/puppet.html');
    await page.waitForFunction(() => /puppet\.json/.test(document.querySelector('#rigInfo')?.textContent || ''));
    await page.waitForTimeout(300);
    assert.deepEqual(errors, [], 'puppet.html không có khung xương: không được ném lỗi');
  } finally {
    await page.close();
  }
}

// A1: chấm một pixel, chạm hai ngón thì nét mất, chạm ba ngón thì nét về.
async function checkTapUndo(browser, origin) {
  const {page, errors} = await phonePage(browser, origin, '/index.html');
  try {
    const cdp = await page.context().newCDPSession(page);
    const b = await page.locator('#board').boundingBox();
    const x = b.x + b.width/2, y = b.y + b.height/2;
    const count = () => page.evaluate(async () => (await import('/js/state.js')).activeData().filter(Boolean).length);
    await page.mouse.click(x, y);
    assert.equal(await count(), 1, 'chấm được một pixel');
    const touch = async n => {
      const pts = Array.from({length:n}, (_, i) => ({x:x+i*30, y:y+40, id:i+1}));
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:pts});
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    };
    await touch(2);
    assert.equal(await count(), 0, 'hai ngón chạm = hoàn tác');
    await page.waitForTimeout(200);
    await touch(3);
    assert.equal(await count(), 1, 'ba ngón chạm = làm lại');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A2: ngón chạm giữ yên trên một pixel đỏ = màu chính thành đỏ, không thêm pixel nào, kính lúp hiện rồi tắt.
async function checkHoldPick(browser, origin) {
  const {page, errors} = await phonePage(browser, origin, '/index.html');
  try {
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(async () => {
      const {activeData, view} = await import('/js/state.js'); const {render} = await import('/js/render.js');
      activeData()[5*32+5] = 0xff0000ff; view.pri = 0xffff0000; render();
    });
    const b = await page.locator('#board').boundingBox(), cell = b.width/32;
    const pt = {x:b.x+5.5*cell, y:b.y+5.5*cell, id:1};
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[pt]});
    await page.waitForTimeout(550);
    assert.ok(await page.locator('.loupe').isVisible(), 'kính lúp hiện khi giữ');
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    const st = await page.evaluate(async () => { const {activeData, view} = await import('/js/state.js'); return {pri:view.pri, n:activeData().filter(Boolean).length}; });
    assert.equal(st.pri, 0xff0000ff, 'chạm giữ lấy màu đỏ');
    assert.equal(st.n, 1, 'không để lại pixel mới');
    assert.equal(await page.locator('.loupe').isVisible(), false, 'kính lúp tắt khi nhấc');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A4: lớp khoá — Xoá lớp và Gộp xuống vào lớp khoá đều từ chối, báo "Lớp đang khoá".
async function checkLockedLayer(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin+'/index.html');
    await page.waitForFunction(() => !document.querySelector('.app')?.inert);
    const count = () => page.evaluate(async () => { const {doc} = await import('/js/state.js'); return doc.frames[0].map(d => d.filter(Boolean).length).join(','); });
    await page.evaluate(async () => {
      const {doc, activeData} = await import('/js/state.js'); const {addLayer} = await import('/js/layers.js');
      activeData()[0] = 0xff0000ff; addLayer(false); activeData()[1] = 0xffff0000;
      doc.layers[0].lock = true; doc.al = 0;
    });
    const before = await count();
    await page.locator('#clearBtn').click();
    assert.equal(await count(), before, 'Xoá lớp không được đụng lớp khoá');
    assert.equal(await page.locator('.toast').textContent(), 'Lớp đang khoá');
    await page.evaluate(async () => { const {doc} = await import('/js/state.js'); const {mergeDown} = await import('/js/layers.js'); doc.al = 1; mergeDown(); });
    assert.equal(await page.evaluate(async () => (await import('/js/state.js')).doc.layers.length), 2, 'Gộp xuống vào lớp khoá phải từ chối');
    // Gộp xuống khi lớp dưới có độ mờ: ảnh ghép trước và sau phải y hệt
    const merged = await page.evaluate(async () => {
      const {doc} = await import('/js/state.js'); const {pixelAt} = await import('/js/raster.js'); const {mergeDown} = await import('/js/layers.js');
      doc.layers[0].lock = false; doc.layers[0].op = 0.5;
      const before = [pixelAt(0,0,0), pixelAt(0,1,0)];
      doc.al = 1; mergeDown();
      return {before, after:[pixelAt(0,0,0), pixelAt(0,1,0)], op:doc.layers[0].op ?? 1};
    });
    assert.deepEqual(merged.after, merged.before, 'gộp xuống giữ đúng hình khi lớp dưới mờ');
    assert.equal(merged.op, 1, 'lớp đã gộp hết mờ (độ mờ đã ghép vào pixel)');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A6: thẻ hoạt ảnh — tạo "chạy 2-3" từ menu 🏷, chọn thẻ, chạy thì ô xem trước chỉ đi qua khung 2–3.
async function checkTags(browser, origin) {
  const {page, errors} = await phonePage(browser, origin, '/index.html');
  page.on('dialog', d => d.accept('chạy 2-3'));
  try {
    for (let i = 0; i < 4; i++) await page.locator('#miniAdd').tap();        // 5 khung
    await page.locator('#tagMenuBtn').tap();
    await page.locator('.popup .btn', {hasText:'Thẻ mới'}).tap();
    const tags = await page.evaluate(async () => (await import('/js/state.js')).doc.tags);
    assert.deepEqual(tags, [{name:'chạy', from:1, to:2, dir:'fwd'}]);
    assert.ok(await page.locator('#frameMini #tagMenuBtn').isVisible(), 'nút thẻ nằm trong hàng thu gọn');
    const mini = await page.locator('#frameMini').evaluate(el => [el.scrollWidth, el.clientWidth]);
    assert.ok(mini[0] <= mini[1] + 1, `hàng thu gọn tràn: ${mini}`);
    await page.locator('#tagMenuBtn').tap();
    await page.locator('.popup .btn', {hasText:'chạy (2–3)'}).tap();
    assert.match(await page.locator('#tagMenuBtn').textContent(), /chạy/, 'nút thẻ hiện tên thẻ đang chạy');
    assert.equal(await page.locator('#frPos').textContent(), '2/5', 'chọn thẻ thì nhảy tới khung đầu của thẻ');
    await page.locator('#miniPlay').tap();
    const seen = new Set();
    for (let i = 0; i < 12; i++) { seen.add(await page.locator('#preview').getAttribute('data-frame')); await page.waitForTimeout(70); }
    await page.locator('#miniPlay').tap();
    assert.deepEqual([...seen].sort(), ['1','2'], 'chạy thẻ chỉ đi qua khung 2–3 (chỉ số 1, 2)');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A8: Tệp → ⬇ GIF tải một GIF mà chính Chromium giải được, đúng khổ ×4 và đúng màu pixel.
async function checkGifExport(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}, acceptDownloads:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin+'/index.html');
    await page.waitForFunction(() => !document.querySelector('.app')?.inert);
    await page.evaluate(async () => {
      const {activeData} = await import('/js/state.js'); const {render} = await import('/js/render.js');
      activeData()[0] = 0xff0000ff; render(); document.querySelector('#frAdd').click();
      (await import('/js/state.js')).activeData()[1] = 0xffff0000;
      document.querySelector('#expScale').value = '4';
    });
    await page.locator('[data-pane="pFile"], .tab:has-text("Tệp")').first().click().catch(()=>{});
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#expGif').click()]);
    assert.match(dl.suggestedFilename(), /\.gif$/);
    const bytes = await (await dl.createReadStream()).toArray().then(parts => Buffer.concat(parts));
    assert.equal(bytes.subarray(0,6).toString('latin1'), 'GIF89a');
    const px = await page.evaluate(async b64 => {
      const blob = await (await fetch('data:image/gif;base64,'+b64)).blob();
      const bmp = await createImageBitmap(blob);
      const cv = new OffscreenCanvas(bmp.width, bmp.height), g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
      return {w:bmp.width, h:bmp.height, first:[...g.getImageData(1,1,1,1).data], empty:[...g.getImageData(60,60,1,1).data]};
    }, bytes.toString('base64'));
    assert.deepEqual([px.w, px.h], [128, 128], 'khổ ×4');
    assert.deepEqual(px.first, [255,0,0,255], 'ô đỏ ở khung đầu');
    assert.equal(px.empty[3], 0, 'ô trống trong suốt');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A9: nút Pha mở bộ pha màu trong app: gõ HEX dùng được; bật "Bám màu bảng" thì lấy màu gần nhất trong bảng.
async function checkColorPicker(browser, origin) {
  const {page, errors} = await phonePage(browser, origin, '/index.html');
  const pri = () => page.evaluate(async () => { const {view} = await import('/js/state.js'); const {intToHex} = await import('/js/color.js'); return intToHex(view.pri).toLowerCase(); });
  try {
    await page.locator('#mnav [data-view="colors"]').tap();
    await page.locator('#mixBtn').tap();
    const box = page.locator('.colorpick');
    assert.ok(await box.isVisible(), 'bộ pha màu hiện');
    const bb = await box.boundingBox();
    assert.ok(bb.y >= 0 && bb.y + bb.height <= 812 && bb.width <= 375, `bộ pha màu tràn màn hình: ${JSON.stringify(bb)}`);
    for (const r of await box.locator('input[type=range]').all()) assert.ok((await r.boundingBox()).height >= 44, 'thanh trượt cao ≥ 44px');
    const useBtn = await box.locator('.btn', {hasText:'Dùng màu này'}).boundingBox(), nav = await page.locator('#mnav').boundingBox();
    assert.ok(useBtn.y + useBtn.height <= nav.y + 1, 'nút Dùng màu này không bị thanh điều hướng che');
    const hex = box.locator('input[type=text]');
    assert.ok(parseFloat(await hex.evaluate(el => getComputedStyle(el).fontSize)) >= 16, 'ô HEX ≥ 16px');
    await hex.fill('#123456'); await hex.press('Enter');
    await box.locator('.btn', {hasText:'Dùng màu này'}).tap();
    assert.equal(await pri(), '#123456');
    assert.equal(await box.isVisible(), false, 'dùng xong thì đóng');
    await page.locator('#mixBtn').tap();
    await box.locator('label', {hasText:'Bám màu bảng'}).tap();
    await hex.fill('#ffa601'); await hex.press('Enter');
    await box.locator('.btn', {hasText:'Dùng màu này'}).tap();
    assert.equal(await pri(), '#ffa600', 'bám về màu gần nhất trong Genesis v4');
    // chạm ra ngoài (lên canvas) chỉ đóng bảng, không vẽ; Esc cũng đóng
    const count = () => page.evaluate(async () => (await import('/js/state.js')).activeData().filter(Boolean).length);
    const n0 = await count();
    await page.locator('#mixBtn').tap();
    const w = await page.locator('#wrap').boundingBox();
    await page.touchscreen.tap(w.x + w.width/2, w.y + 30);
    assert.equal(await box.isVisible(), false, 'chạm ra ngoài thì đóng');
    assert.equal(await count(), n0, 'chạm ra ngoài không được vẽ lên canvas');
    await page.locator('#mixBtn').tap();
    await page.keyboard.press('Escape');
    assert.equal(await box.isVisible(), false, 'Esc đóng bảng pha màu');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// B5: ở 375×812, mọi thứ bấm được trong từng bảng cao ≥ 44px (ô màu ≥ 28px), ô nhập chữ ≥ 16px; nút dụng cụ dùng SVG.
async function checkTouchTargets(browser, origin) {
  for (const path of ['/index.html', '/puppet.html']) {
    const {page} = await phonePage(browser, origin, path);
    try {
      const problems = [];
      for (const view of ['draw','tools','colors','layers','learn','file']) {
        const btn = page.locator(`#mnav [data-view="${view}"]`);
        if (!await btn.isVisible()) continue;
        if (view !== 'draw') { await btn.tap(); await page.locator('.drawer-expand').first().isVisible().then(v => v && view!=='tools' ? page.locator('#editorPanel .drawer-expand').click() : null).catch(()=>{}); }
        const found = await page.evaluate(view => {
          const sel = 'button, select, a.btn, input:not([type=checkbox]):not([type=radio]):not([type=hidden]), [role=tab], label:has(> input[type=checkbox]), label:has(> input[type=radio])';
          const shown = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null;
            const cx = Math.min(innerWidth-1, Math.max(0, r.left+r.width/2)), cy = Math.min(innerHeight-1, Math.max(0, r.top+r.height/2));
            if (r.bottom <= 0 || r.top >= innerHeight) return null;           // ngoài màn hình (cuộn tới mới thấy) vẫn tính
            return r; };
          const out = [];
          for (const el of document.querySelectorAll(sel)) {
            if (el.closest('[hidden], .popup, .tile-only') || getComputedStyle(el).visibility === 'hidden') continue;
            const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
            let p = el, vis = true; while (p && p !== document.body) { const cs = getComputedStyle(p); if (cs.display === 'none') { vis = false; break; } p = p.parentElement; }
            if (!vis) continue;
            const min = el.classList.contains('swatch') ? 28 : 44;
            const name = (el.id ? '#'+el.id : el.tagName.toLowerCase()+'.'+[...el.classList].join('.')) + ' «' + (el.textContent || el.title || el.getAttribute('aria-label') || '').trim().slice(0,18) + '»';
            if (Math.min(r.height, el.classList.contains('swatch') ? r.width : 99) < min) out.push(view+': '+name+' '+Math.round(r.height)+'px');
            if (/^(INPUT|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'color' && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(view+': '+name+' chữ '+getComputedStyle(el).fontSize);
          }
          return out;
        }, view);
        problems.push(...found);
        if (view !== 'draw') await page.locator('#mnav [data-view="draw"]').tap();
      }
      assert.deepEqual([...new Set(problems)], [], `${path}: điều khiển quá nhỏ`);
      const q = page.locator('#quickbar .qb[data-q]');
      assert.equal(await page.locator('#quickbar .qb[data-q] svg use').count(), await q.count(), `${path}: nút dụng cụ phải là SVG`);
    } finally {
      await page.close();
    }
  }
}

// B6: màn rộng thì bảng màu nằm luôn dưới danh sách lớp; chế độ tay trái đổi chỗ hai cột bên.
async function checkWideLayout(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => !document.querySelector('.app')?.inert);
  try {
    await page.goto(origin+'/index.html'); await ready();
    assert.ok(await page.locator('#swatches').isVisible(), 'bảng màu hiện không cần bấm thẻ');
    assert.ok(await page.locator('#layers').isVisible(), 'danh sách lớp vẫn ở trên');
    assert.equal(await page.locator('[role=tab][data-pane="pColor"]').isVisible(), false, 'thẻ Màu ẩn khi đã hiện sẵn');
    await page.locator('#leftHandBtn').click();
    let L = await page.locator('.col.left').boundingBox(), W = await page.locator('#wrap').boundingBox();
    assert.ok(L.x > W.x, 'tay trái: cột dụng cụ sang phải canvas');
    await page.reload(); await ready();
    L = await page.locator('.col.left').boundingBox(); W = await page.locator('#wrap').boundingBox();
    assert.ok(L.x > W.x, 'tay trái được nhớ sau khi tải lại');
    assert.equal(await page.locator('#leftHandBtn').getAttribute('aria-pressed'), 'true');
    await page.setViewportSize({width:1100,height:800}); await page.waitForTimeout(150);
    assert.ok(await page.locator('[role=tab][data-pane="pColor"]').isVisible(), 'màn hẹp hơn: thẻ Màu quay lại');
    assert.equal(await page.locator('#pColor .color-block').count(), 1, 'khối màu về lại thẻ Màu');
    await page.goto(origin+'/puppet.html'); await ready();
    await page.setViewportSize({width:1280,height:800});
    assert.ok(await page.locator('#tab-rigPartsPane').isVisible(), 'Ghép rối giữ nguyên các thẻ');
    await page.evaluate(() => localStorage.removeItem('lo-pixel-left-hand'));
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// Soát: các lối ghi khác cũng tôn trọng lớp khoá — Ảnh mẫu → pixel, Tranh → Master mới, Đổ bóng / Chép sang ô xa.
async function checkLockedWriters(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', d => d.accept());
  const ready = () => page.waitForFunction(() => !document.querySelector('.app')?.inert);
  // tóm tắt lớp đang vẽ (số ô có màu · tổng mã màu) cho thông báo lỗi ngắn gọn
  const snapshot = () => page.evaluate(async () => { const {doc} = await import('/js/state.js'); const d = doc.frames[doc.af][doc.al]; let n = 0, sum = 0; for (const v of d) if (v) { n++; sum = (sum + v) % 1e9; } return n+'·'+sum; });
  try {
    await page.goto(origin+'/index.html'); await ready();
    await page.evaluate(async () => {
      const {doc, view, activeData} = await import('/js/state.js');
      const ref = document.createElement('canvas'); ref.width = ref.height = 8;
      const g = ref.getContext('2d'); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 8, 8); view.ref = ref;
      const {MASTER_REMAP} = await import('/js/palette.js'); const {hexToInt} = await import('/js/color.js');
      activeData()[0] = hexToInt(Object.keys(MASTER_REMAP)[0]);
      doc.layers[0].lock = true;
    });
    const before = await snapshot();
    await page.evaluate(async () => (await import('/js/storage.js')).refToPixels({mode:'raw'}));
    assert.equal(await snapshot(), before, 'Ảnh mẫu → pixel không được ghi vào lớp khoá');
    await page.evaluate(() => document.querySelector('#remapMaster').click());
    assert.equal(await snapshot(), before, 'Tranh → Master mới bỏ qua lớp khoá');
    await page.goto(origin+'/puppet.html'); await ready();
    await page.waitForFunction(() => document.querySelector('#rigInfo')?.textContent.includes('động tác'));
    await page.evaluate(() => document.querySelector('#rigNewBody').click());
    await page.waitForFunction(async () => (await import('/js/state.js')).doc.puppet === 'body');
    await page.evaluate(async () => { const {doc} = await import('/js/state.js'); doc.layers[doc.al].lock = true; });
    for (const id of ['#rigShade', '#rigFarAll']) {
      await page.evaluate(id => document.querySelector(id).click(), id);
      assert.equal(await page.locator('.toast').textContent(), 'Lớp đang khoá', id+' phải báo lớp khoá');
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// Soát: Dựng khung bài tập mới thì bỏ thẻ cũ; thẻ trỏ quá số khung cũng không làm hỏng ô xem trước.
async function checkStaleTags(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', d => d.accept());
  try {
    await page.goto(origin+'/index.html');
    await page.waitForFunction(() => !document.querySelector('.app')?.inert);
    const st = await page.evaluate(async () => {
      const {doc, view} = await import('/js/state.js');
      for (let i = 0; i < 5; i++) document.querySelector('#frAdd').click();
      doc.tags = [{name:'chạy', from:3, to:5, dir:'fwd'}]; view.tag = 0;
      const {setupExercise} = await import('/js/content/exercises.js');
      setupExercise({t:'Thử', size:16, frames:1});
      return {tags:doc.tags.length, tag:view.tag};
    });
    assert.deepEqual(st, {tags:0, tag:null}, 'dựng khung mới thì bỏ thẻ cũ');
    await page.evaluate(async () => {
      const {doc, view} = await import('/js/state.js');
      doc.tags = [{name:'lạc', from:2, to:4, dir:'fwd'}]; view.tag = 0;   // thẻ trỏ quá số khung (chỉ có 1 khung)
      document.querySelector('#playBtn').click();
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelector('#playBtn').click());
    assert.deepEqual(errors, [], 'thẻ trỏ quá số khung không được làm sập ô xem trước');
  } finally {
    await page.close();
  }
}

// Nhỏ: chạm giữ sát mép trên canvas thì kính lúp lật xuống dưới, không đè lên chỗ đang hút.
async function checkLoupeAtTop(browser, origin) {
  const {page} = await phonePage(browser, origin, '/index.html');
  try {
    const cdp = await page.context().newCDPSession(page);
    const b = await page.locator('#board').boundingBox(), cell = b.width/32;
    const pt = {x:b.x+5.5*cell, y:b.y+0.5*cell, id:1};
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[pt]});
    await page.waitForTimeout(550);
    const lb = await page.locator('.loupe').boundingBox();
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    const covers = pt.x >= lb.x && pt.x <= lb.x+lb.width && pt.y >= lb.y && pt.y <= lb.y+lb.height;
    assert.equal(covers, false, `kính lúp ${JSON.stringify(lb)} đè lên điểm chạm ${pt.x},${pt.y}`);
  } finally {
    await page.close();
  }
}

// Nhỏ: đổi chiều thẻ và bật khoá lớp được tự lưu (tải lại trang vẫn còn).
async function checkAutosaveTagLock(browser, origin) {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const ready = () => page.waitForFunction(() => !document.querySelector('.app')?.inert);
  try {
    await page.goto(origin+'/index.html'); await ready();
    await page.evaluate(async () => {
      const {doc} = await import('/js/state.js'); const f = await import('/js/frames.js');
      document.querySelector('#frAdd').click(); document.querySelector('#frAdd').click();
      doc.tags = [{name:'chạy', from:0, to:2, dir:'fwd'}]; f.pickTag('0');
    });
    await page.waitForTimeout(1600);                                     // chờ lượt tự lưu của các bước trên
    await page.locator('#tagMenuBtn').click();
    await page.locator('.popup .btn', {hasText:'Ngược'}).click();
    await page.locator('#layers .vis[aria-label^="Tuỳ chọn"]').first().click();
    await page.locator('.popup .btn', {hasText:'Khoá lớp'}).click();
    await page.waitForTimeout(1600);
    await page.reload(); await ready();
    const st = await page.evaluate(async () => { const {doc} = await import('/js/state.js'); return {dir:doc.tags[0]?.dir, lock:!!doc.layers[0].lock}; });
    assert.deepEqual(st, {dir:'rev', lock:true}, 'đổi chiều thẻ và khoá lớp phải được tự lưu');
  } finally {
    await page.close();
  }
}

module.exports = async function testPhoneLayout(browser, origin) {
  await checkAutosaveTagLock(browser, origin);
  await checkLoupeAtTop(browser, origin);
  await checkLockedWriters(browser, origin);
  await checkStaleTags(browser, origin);
  await checkWideLayout(browser, origin);
  await checkTouchTargets(browser, origin);
  await checkColorPicker(browser, origin);
  await checkGifExport(browser, origin);
  await checkTags(browser, origin);
  await checkLockedLayer(browser, origin);
  await checkHoldPick(browser, origin);
  await checkPuppetWithoutRig(browser, origin);
  await checkTapUndo(browser, origin);
  for (const path of ['/index.html', '/puppet.html']) {
    await checkPortrait(browser, origin, path);
    await checkLandscape(browser, origin, path);
  }
};
module.exports.phonePage = phonePage;
