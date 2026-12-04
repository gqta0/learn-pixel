/* Trình chỉnh dáng khung xương tương tác cho Ghép rối (tách từ puppetview.js để giữ từng mô-đun gọn, rõ trách nhiệm).
   Hỗ trợ kéo chấm IK/FK trên canvas, phóng/dời khung nhìn, chụm 2 ngón, nhích ¼ px bằng phím mũi tên, hoàn tác 60 bước
   và xuất/nhập file dáng genesis.poses.json mà không chạm vào dữ liệu rig gốc. */
import { $, toast } from './dom.js';
import { offerDownload } from './savefile.js';
import { joints, frameBox, bakeAt, sheetFileName } from './puppet.js';
import {
  handles, handleAt, dragHandle, ankles, diffFrame, applyPoses, stalePoses, joinsIdle, posesJson, parsePoses,
  GROUPS, groupOfBone, inGroup, boneNear, fitView, zoomAt, toFigure,
} from './poseedit.js';

const POSE_KEY = 'lo-pixel-poses';
const POSE_PAD = 28;
const dpr = () => Math.max(1, window.devicePixelRatio || 1);

export function createPoseEditor(host) {
  let P0 = null, box0 = null, poses = {};
  const edit = {
    on: false, pin: true, onion: true, bones: true, drag: null, hover: null, sel: null, group: 'all', view: null, full: true,
    undo: [], handles: [], touches: new Map(),
  };

  const ebox = () => ({ w: box0.w + 2 * POSE_PAD, h: box0.h + 2 * POSE_PAD, fx: box0.fx + POSE_PAD, fy: box0.fy + POSE_PAD });
  const frameRect = () => [-box0.fx, -box0.fy, box0.w - box0.fx, box0.h - box0.fy];
  const editedCount = () => Object.values(poses).reduce((a, c) => a + Object.keys(c).length, 0);
  const poseFrame = () => host.clipObj().frames[host.keyIndex()];
  const shown = () => edit.handles.filter(h => inGroup(h, edit.group));
  const grabRadius = () => 13 * dpr() / edit.view.z;

  function storePoses() {
    try { localStorage.setItem(POSE_KEY, JSON.stringify(posesJson(P0, poses))); } catch (_) {}
  }
  function pushPoseUndo() {
    edit.undo.push(JSON.stringify(poses));
    if (edit.undo.length > 60) edit.undo.shift();
  }

  function rebuild() {
    if (!P0) return;
    const rig = host.getRig();
    const nextP = applyPoses(P0, poses);
    const nextBox = frameBox(nextP);
    host.setPosingRig(nextP, nextBox);
    const grown = nextBox.w !== box0.w || nextBox.h !== box0.h || nextBox.fx !== box0.fx || nextBox.fy !== box0.fy;
    $('#rigInfo').textContent = 'Khung xương ' + nextP.bones.length + ' xương · ' + Object.keys(nextP.clips).length + ' động tác · khung xuất ' +
      nextBox.w + '×' + nextBox.h + ', điểm chân (' + nextBox.fx + ', ' + nextBox.fy + ').' +
      (grown ? ' ⚠ Dáng đã sửa làm khung xuất khác bản gốc (' + box0.w + '×' + box0.h + ', điểm chân ' + box0.fx + ', ' + box0.fy + ').' : '');
    $('#rigExample').textContent = sheetFileName('run', nextBox, nextP.clips.run.frames.length * (rig.subframes ? 2 : 1));
    const n = editedCount(), stale = stalePoses(P0, poses).length;
    $('#rigPoseInfo').textContent = n
      ? 'Đã sửa ' + n + ' khung ở ' + Object.keys(poses).length + ' động tác' + (stale ? ' · ⚠ ' + stale + ' khung sửa trên dữ liệu gốc đã đổi' : '') + '. Rối xem và file xuất dùng dáng đã sửa.'
      : 'Chưa sửa khung nào.';
  }

  function commitPoses(next) {
    poses = next;
    rebuild();
    storePoses();
    sync();
    host.schedule();
  }

  function writeFrame(f) {
    const rig = host.getRig();
    const i = host.keyIndex(), d = diffFrame(P0, P0.clips[rig.clip].frames[i], f), c = { ...(poses[rig.clip] || {}) };
    if (d) c[i] = d; else delete c[i];
    const next = { ...poses, [rig.clip]: c };
    if (!Object.keys(c).length) delete next[rig.clip];
    poses = next;
    host.setPosingRig(applyPoses(P0, poses), host.getBox());
  }

  function sync() {
    const P = host.getP(), rig = host.getRig();
    if (!P || !edit.on) return;
    const i = host.keyIndex(), mine = poses[rig.clip] || {};
    $('#rigPoseClip').value = rig.clip;
    $('#rigPoseFrame').textContent = 'Khung ' + i + ' / ' + (host.nKeys() - 1) + (mine[i] ? ' ✎' : '');
    $('#rigPosePlay').textContent = rig.playing ? '⏸ Dừng' : '▶ Chạy thử';
    $('#rigPoseUndo').disabled = !edit.undo.length;
    $('#rigPoseReset').disabled = !mine[i];
    $('#rigPoseResetClip').disabled = !Object.keys(mine).length;
    $('#rigPoseZoom').textContent = '×' + (edit.view ? Math.round(edit.view.z / dpr() * 10) / 10 : '–');
    for (const b of $('#rigPoseGroups').querySelectorAll('button')) {
      const on = b.dataset.group === edit.group;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const h = edit.handles.find(x => x.id === (edit.drag?.h?.id || edit.hover || edit.sel));
    $('#rigPoseNote').textContent = h
      ? h.label + (edit.sel === h.id && !edit.drag ? ' — đang chọn: phím mũi tên nhích ¼ px (giữ Shift: 1 px)' : '')
      : (joinsIdle(P0, rig.clip, i) ? '⚠ Khung này là thế đứng của idle: sửa nó thì chỗ nối với idle sẽ giật. ' : '') +
        'Lăn chuột: phóng · kéo chỗ trống: dời khung nhìn · chạm một bộ phận: chỉ hiện chấm của nó · chấm cam: cổ tay, cổ chân · xanh lam: xoay xương · lục: hông, eo.';
  }

  function poseCanvas() {
    const cv = $('#rigPoseCv'), hostEl = cv.parentElement, d = dpr();
    const W = Math.max(1, Math.round(hostEl.clientWidth * d)), H = Math.max(1, Math.round(hostEl.clientHeight * d));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; if (edit.view && !edit.view.user) edit.view = null; }
    if (!edit.view) edit.view = fitView(W, H, frameRect());
    return { cv, W, H, d };
  }

  function paint() {
    const P = host.getP(), rig = host.getRig();
    if (!edit.on || !P) return;
    const { cv, W, H, d } = poseCanvas(), B = ebox(), v = edit.view, z = v.z;
    $('#rigPoseZoom').textContent = '×' + Math.round(z / d * 10) / 10;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H);
    const c = host.clipObj(), i = host.keyIndex(), n = c.frames.length, sheets = { head: host.sheetFor('head'), body: host.sheetFor('body') };
    const shot = t => {
      const px = bakeAt(P, sheets, c, t, B, host.bakeOpts({ fill: host.getBlock(), outline: rig.autoOutline, hide: rig.hidden, smear: rig.playing && !host.isComparingRaw() && rig.smoothMotion })).px;
      const k = document.createElement('canvas'); k.width = B.w; k.height = B.h;
      const im = k.getContext('2d').createImageData(B.w, B.h); new Uint32Array(im.data.buffer).set(px); k.getContext('2d').putImageData(im, 0, 0);
      return k;
    };
    const X = x => v.ox + x * z, Y = y => v.oy + y * z, put = img => g.drawImage(img, X(-B.fx), Y(-B.fy), B.w * z, B.h * z);
    g.fillStyle = 'rgba(255,180,63,0.4)'; g.fillRect(0, Y(0), W, Math.max(1, Math.round(d)));
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = d; g.setLineDash([6 * d, 5 * d]);
    const [x0, y0, x1, y1] = frameRect(); g.strokeRect(X(x0) + 0.5, Y(y0) + 0.5, (x1 - x0) * z, (y1 - y0) * z); g.setLineDash([]);
    if (rig.playing) { put(shot(rig.t)); edit.handles = []; return; }
    if (edit.onion) for (const [k, a] of [[i - 1, 0.3], [i + 1, 0.15]]) {
      const j = c.loop ? (k + n) % n : k;
      if (j < 0 || j >= n || j === i) continue;
      g.globalAlpha = a; put(shot(j / c.fps)); g.globalAlpha = 1;
    }
    put(shot(i / c.fps));
    const f = c.frames[i], J = joints(P, f);
    edit.handles = handles(P, f);
    if (!edit.bones) return;
    for (const b of P.bones) {
      const [jx, jy, tx, ty] = J[b.name], mine = edit.group === 'all' || groupOfBone(b.name) === edit.group;
      g.globalAlpha = mine ? 1 : 0.25;
      host.haloStroke(g, d, () => { g.moveTo(X(jx), Y(jy)); g.lineTo(X(tx), Y(ty)); },
        b.name.startsWith('far') ? '#8fc1ff' : b.name.startsWith('near') ? '#ffb43f' : '#e8e8f0', (mine ? 2 : 1.2) * d);
    }
    g.globalAlpha = 1;
    const active = edit.drag?.h?.id || edit.hover;
    for (const h of shown()) {
      const on = active === h.id, sel = edit.sel === h.id;
      if (sel) { g.beginPath(); g.arc(X(h.x), Y(h.y), 11 * d, 0, Math.PI * 2); g.strokeStyle = '#fff'; g.lineWidth = 2 * d; g.stroke(); }
      host.dot(g, X(h.x), Y(h.y), (h.kind === 'fk' ? 5 : 7) * d * (on ? 1.35 : 1),
        h.kind === 'ik' ? '#ffb43f' : h.kind === 'fk' ? '#58d5ff' : '#5fe08a', d);
    }
  }

  function pointerAt(e) {
    const cv = $('#rigPoseCv'), r = cv.getBoundingClientRect(), k = cv.width / r.width, c = [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
    return { c, p: toFigure(edit.view, c[0], c[1]) };
  }
  function setView(v) { edit.view = { ...v, user: true }; sync(); host.schedule(); }
  function zoomStep(dir, c) {
    const cv = $('#rigPoseCv'), at = c || [cv.width / 2, cv.height / 2], z = edit.view.z;
    setView(zoomAt(edit.view, at[0], at[1], dir > 0 ? Math.max(z + 1, Math.round(z * 1.25)) : Math.min(z - 1, Math.round(z / 1.25))));
  }
  function setGroup(group) {
    edit.group = group;
    if (edit.sel && !shown().some(h => h.id === edit.sel)) edit.sel = null;
    edit.hover = null; sync(); host.schedule();
  }
  function nudge(dx, dy) {
    const P = host.getP(), f = poseFrame(), h = handles(P, f).find(x => x.id === edit.sel);
    if (!h) return false;
    pushPoseUndo();
    writeFrame(dragHandle(P, f, h, [h.x, h.y], [h.x + dx, h.y + dy], { pin: edit.pin, pins: ankles(P, f) }));
    rebuild(); storePoses(); sync(); host.schedule();
    return true;
  }

  function setEditing(on) {
    const P = host.getP(), rig = host.getRig();
    if (!P) return;
    edit.on = on; edit.drag = null; edit.hover = null; edit.touches.clear();
    $('#rigPose').hidden = !on;
    $('#rigPose').classList.toggle('full', edit.full);
    $('#rigPoseFull').classList.toggle('on', edit.full); $('#rigPoseFull').setAttribute('aria-pressed', String(edit.full));
    const b = $('#rigPoseBtn'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    if (on) { host.setPlaying(false); rig.t = host.keyIndex() / host.clipObj().fps; host.clearShadeSee(); edit.view = null; }
    sync(); host.schedule();
  }

  function bind() {
    const P = host.getP(), rig = host.getRig();
    const cv = $('#rigPoseCv'), sel = $('#rigPoseClip');
    sel.replaceChildren(...Object.keys(P.clips).map(k => { const o = document.createElement('option'); o.value = k; o.textContent = k; return o; }));
    sel.addEventListener('change', () => {
      const main = $('#rigClip'); main.value = sel.value; main.dispatchEvent(new Event('change'));
      host.setPlaying(false); edit.sel = null; sync();
    });
    $('#rigPoseGroups').replaceChildren(...GROUPS.map(([id, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn tiny'; b.dataset.group = id; b.textContent = label;
      b.title = id === 'all' ? 'Hiện chấm của mọi bộ phận' : 'Chỉ hiện và chỉ kéo được chấm của ' + label.toLowerCase();
      b.addEventListener('click', () => setGroup(id));
      return b;
    }));
    $('#rigPoseBtn').addEventListener('click', () => setEditing(!edit.on));
    $('#rigPoseClose').addEventListener('click', () => setEditing(false));
    const go = d => { host.step(d); sync(); };
    $('#rigPosePrev').addEventListener('click', () => go(-1));
    $('#rigPoseNext').addEventListener('click', () => go(1));
    const play = () => { if (rig.playing) { host.setPlaying(false); rig.t = host.keyIndex() / host.clipObj().fps; } else host.setPlaying(true); sync(); };
    $('#rigPosePlay').addEventListener('click', play);
    for (const [id, key] of [['#rigPosePin', 'pin'], ['#rigPoseOnion', 'onion'], ['#rigPoseBones', 'bones']])
      $(id).addEventListener('click', () => { edit[key] = !edit[key]; $(id).classList.toggle('on', edit[key]); $(id).setAttribute('aria-pressed', String(edit[key])); host.schedule(); });
    $('#rigPoseZoomIn').addEventListener('click', () => zoomStep(1));
    $('#rigPoseZoomOut').addEventListener('click', () => zoomStep(-1));
    $('#rigPoseFit').addEventListener('click', () => { edit.view = null; host.schedule(); requestAnimationFrame(sync); });
    $('#rigPoseFull').addEventListener('click', () => {
      edit.full = !edit.full; $('#rigPose').classList.toggle('full', edit.full); $('#rigPoseFull').classList.toggle('on', edit.full);
      $('#rigPoseFull').setAttribute('aria-pressed', String(edit.full)); edit.view = null; host.schedule(); requestAnimationFrame(sync);
    });
    const undo = () => { if (edit.undo.length) commitPoses(JSON.parse(edit.undo.pop())); };
    $('#rigPoseUndo').addEventListener('click', undo);
    $('#rigPoseReset').addEventListener('click', () => {
      const i = host.keyIndex(), c = { ...(poses[rig.clip] || {}) }; if (!c[i]) return;
      pushPoseUndo(); delete c[i];
      const next = { ...poses, [rig.clip]: c }; if (!Object.keys(c).length) delete next[rig.clip];
      commitPoses(next);
    });
    $('#rigPoseResetClip').addEventListener('click', () => {
      if (!poses[rig.clip] || !confirm('Bỏ mọi chỗ sửa của động tác “' + rig.clip + '”? (Hoàn tác được.)')) return;
      pushPoseUndo(); const next = { ...poses }; delete next[rig.clip]; commitPoses(next);
    });
    $('#rigPoseSave').addEventListener('click', () => {
      if (!editedCount()) { toast('Chưa sửa khung nào để lưu.'); return; }
      offerDownload(new TextEncoder().encode(JSON.stringify(posesJson(P0, poses), null, 1)), 'genesis.poses.json', 'application/json', $('#rigPoseFile'));
      toast('Đã lưu ' + editedCount() + ' khung đã sửa.');
    });
    $('#rigPoseOpen').addEventListener('change', async e => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      let next;
      try { next = parsePoses(P0, JSON.parse(await file.text())); }
      catch (err) { toast('Không mở được file dáng: ' + err.message, 5000); return; }
      if (editedCount() && !confirm('Thay ' + editedCount() + ' khung đang sửa bằng dáng trong file? (Hoàn tác được.)')) return;
      pushPoseUndo(); commitPoses(next);
      toast('Đã mở dáng: ' + editedCount() + ' khung.');
    });

    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomStep(e.deltaY < 0 ? 1 : -1, pointerAt(e).c); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      if (rig.playing) { host.setPlaying(false); rig.t = host.keyIndex() / host.clipObj().fps; sync(); return; }
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const { c, p } = pointerAt(e), curP = host.getP();
      edit.touches.set(e.pointerId, c);
      if (edit.touches.size === 2) {
        if (edit.drag?.h && edit.drag.moved) finish(); else if (edit.drag?.h) edit.undo.pop();
        const [a, b] = [...edit.touches.values()];
        edit.drag = { pinch: { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: edit.view.z, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } };
        return;
      }
      const h = e.button === 0 ? handleAt(shown(), p[0], p[1], grabRadius()) : null;
      if (h) {
        pushPoseUndo();
        edit.sel = h.id;
        edit.drag = { h, off: [h.x - p[0], h.y - p[1]], last: [h.x, h.y], moved: false, pins: ankles(curP, poseFrame()) };
        cv.classList.add('grabbing');
      } else edit.drag = { pan: c, start: c, p, moved: false };
      sync(); host.schedule();
    });
    cv.addEventListener('pointermove', e => {
      const { c, p } = pointerAt(e), D = edit.drag;
      if (edit.touches.has(e.pointerId)) edit.touches.set(e.pointerId, c);
      if (!D) {
        const h = handleAt(shown(), p[0], p[1], grabRadius()), id = h?.id || null;
        if (id !== edit.hover) { edit.hover = id; cv.classList.toggle('grab', !!id); sync(); host.schedule(); }
        return;
      }
      if (D.pinch) {
        if (edit.touches.size < 2) return;
        const [a, b] = [...edit.touches.values()], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let v = zoomAt(edit.view, mid[0], mid[1], D.pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / D.pinch.d);
        v = { ...v, ox: v.ox + Math.round(mid[0] - D.pinch.mid[0]), oy: v.oy + Math.round(mid[1] - D.pinch.mid[1]) };
        D.pinch.mid = mid; setView(v);
        return;
      }
      if (D.pan) {
        if (!D.moved && Math.hypot(c[0] - D.start[0], c[1] - D.start[1]) < 5 * dpr()) return;
        D.moved = true;
        setView({ ...edit.view, ox: edit.view.ox + Math.round(c[0] - D.pan[0]), oy: edit.view.oy + Math.round(c[1] - D.pan[1]) });
        D.pan = c;
        return;
      }
      const to = [p[0] + D.off[0], p[1] + D.off[1]];
      writeFrame(dragHandle(host.getP(), poseFrame(), D.h, D.last, to, { pin: edit.pin, pins: D.pins }));
      D.last = to; D.moved = true; host.schedule();
    });
    const finish = () => { rebuild(); storePoses(); };
    const drop = e => {
      edit.touches.delete(e.pointerId);
      const D = edit.drag; if (!D) return;
      if (D.pinch) { if (edit.touches.size < 2) edit.drag = null; return; }
      edit.drag = null; cv.classList.remove('grabbing');
      if (D.h) { if (D.moved) finish(); else edit.undo.pop(); }
      else if (!D.moved) {
        const b = boneNear(host.getP(), poseFrame(), D.p[0], D.p[1], Math.max(4, grabRadius()));
        edit.sel = null; setGroup(b ? groupOfBone(b) : 'all');
      }
      sync(); host.schedule();
    };
    cv.addEventListener('pointerup', drop);
    cv.addEventListener('pointercancel', drop);

    document.addEventListener('keydown', e => {
      if (!edit.on || e.target.closest?.('input,select,textarea')) return;
      const k = e.key, step_ = e.shiftKey ? 1 : 0.25, arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      let used = true;
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') undo();
      else if (e.ctrlKey || e.metaKey || e.altKey) used = false;
      else if (arrows[k]) used = nudge(arrows[k][0] * step_, arrows[k][1] * step_);
      else if (k === ',') go(-1);
      else if (k === '.') go(1);
      else if (k === ' ') play();
      else if (k === '+' || k === '=') zoomStep(1);
      else if (k === '-') zoomStep(-1);
      else if (k === '0') { edit.view = null; host.schedule(); requestAnimationFrame(sync); }
      else if (k >= '1' && k <= '6') setGroup(GROUPS[+k - 1][0]);
      else if (k === 'Escape') { if (edit.sel) { edit.sel = null; sync(); host.schedule(); } else if (edit.group !== 'all') setGroup('all'); else setEditing(false); }
      else used = false;
      e.stopPropagation();
      if (used) e.preventDefault();
    }, true);
  }

  function init(data) {
    P0 = data;
    box0 = frameBox(P0);
    try {
      const kept = localStorage.getItem(POSE_KEY);
      if (kept) poses = parsePoses(P0, JSON.parse(kept));
    } catch (err) {
      poses = {};
      toast('Bỏ qua dáng đã sửa lưu trong trình duyệt: ' + err.message, 5000);
    }
    rebuild();
    bind();
  }

  return { edit, init, rebuild, paint, sync };
}
