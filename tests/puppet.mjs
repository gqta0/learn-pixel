import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frameAt, keyPose, joints, placements, snapPlacements, isDrawn, frameBox, bake, bakeAt, flapPoints, isFlap, blockoutSheet, cellAt, attachPoints, shadeRamp, shadeCell,
  gatherLevels, lintSheet, bakeClips, bakeManifest, sheetFileName, partsOf, clothDarker, foldRows, isFarCell, nearOf, farCellOf, copyNearToFar, OUTLINE, FAR_SHADE, BLOCK_COLORS, oldLayout, upgradeLayer, LIGHTS, SLOT_ZONES} from '../js/puppet.js';
import {GENESIS_FAMILIES, GENESIS_COLORS, GENESIS_TOKENS} from '../js/genesis.js';

const P=JSON.parse(readFileSync(new URL('../data/puppet.json',import.meta.url),'utf8'));
const rgba=(r,g,b,a=255)=>((a<<24)|(b<<16)|(g<<8)|r)>>>0;
const hex=h=>rgba(parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16));
const blank=kind=>{ const [w,h]=P.sheets[kind].size; return {w,h,px:new Uint32Array(w*h)}; };
const fillCell=(sh,rect,v)=>{ for(let y=rect[1];y<rect[3];y++) for(let x=rect[0];x<rect[2];x++) sh.px[y*sh.w+x]=v; };

/* Giá trị tính bằng bản Python gốc (character-animation/tools/bones.py: joints(frame_at(clip, t)))
   chạy trên chính data/puppet.json: B.BONES = puppet["bones"]. [khớp x, khớp y, mút x, mút y]. */
const REF=[
  {"clip":"idle","t":0,"joints":{"pelvis":[2.534,-20.933,2.534,-24.529],"head":[0.961,-36.517,-0.028142,-50.018816],"near_hand":[-1.108717,-21.8373,2.051487,-21.465502],"far_hand":[4.64806,-21.230495,1.990005,-20.728731],"near_shin":[-0.920203,-12.124184,-3.794802,-2.721796],"far_foot":[3.794855,-2.72275,8.416996,-2.391431]}},
  {"clip":"idle","t":0.5,"joints":{"pelvis":[2.534,-20.742,2.565381,-24.337863],"head":[1.097054,-36.339133,-0.245185,-49.81043],"near_hand":[-1.386349,-21.401597,1.740221,-20.81026],"far_hand":[4.949004,-20.746811,2.320852,-20.106623],"near_shin":[-0.440438,-11.961157,-3.795923,-2.719461],"far_foot":[3.79658,-2.720156,8.41872,-2.388837]}},
  {"clip":"fly_down","t":0,"joints":{"pelvis":[2.534,-33.098,3.158439,-36.639369],"head":[9.659189,-46.833814,20.151881,-55.388396],"near_hand":[-5.595837,-36.894292,-5.579731,-33.712333],"far_hand":[16.449364,-26.857631,16.293182,-24.157143],"near_shin":[-0.668748,-24.871653,-1.866967,-15.11294],"far_foot":[3.449598,-13.506589,8.083591,-13.498501]}},
  {"clip":"fly_down","t":0.18181818181818182,"joints":{"pelvis":[2.534,-15.924,2.220588,-19.506316],"head":[4.636198,-31.353312,9.66597,-43.922275],"near_hand":[-13.62152,-26.661652,-15.567838,-24.144318],"far_hand":[18.245843,-15.874957,19.785355,-13.650789],"near_shin":[-1.256061,-6.876854,-10.16688,-2.721671],"far_foot":[4.888148,-2.722002,9.510288,-2.390682]}},
  {"clip":"run","t":0,"joints":{"pelvis":[-1.331,-23.453,-0.706561,-26.994369],"head":[1.91544,-38.797402,4.944709,-51.992134],"near_hand":[1.765207,-27.140003,4.786453,-28.1386],"far_hand":[2.002057,-26.525793,2.410751,-23.851846],"near_shin":[-8.865621,-16.509646,-17.625997,-12.046012],"far_foot":[5.373177,-5.418374,10.00717,-5.410286]}},
  {"clip":"run","t":0.2,"joints":{"pelvis":[-1.331,-22.149,-0.58335,-25.666419],"head":[2.038651,-37.469452,4.938815,-50.693161],"near_hand":[-6.307737,-24.051125,-3.465279,-22.620896],"far_hand":[9.423384,-24.515111,11.709565,-23.069289],"near_shin":[0.940513,-16.974259,-6.479792,-10.523886],"far_foot":[-10.198463,-6.705898,-7.416116,-3.000159]}},
  {"clip":"run","t":0.27,"joints":{"pelvis":[-1.331,-23.37695,-0.709652,-26.918862],"head":[1.88144,-38.728719,5.675549,-51.724187],"near_hand":[-9.246461,-25.288109,-6.975342,-23.059401],"far_hand":[9.854615,-26.936052,12.372086,-25.946424],"near_shin":[0.305127,-17.281566,-0.807887,-7.512767],"far_foot":[-12.363008,-11.113105,-11.403501,-6.57953]}},
  {"clip":"jump","t":0.8333333333333334,"joints":{"pelvis":[0.484,-22.534,0.484,-26.13],"head":[-1.089,-38.118,-2.548746,-51.577071],"near_hand":[-15.484047,-41.72866,-18.440341,-42.90571],"far_hand":[14.167549,-42.944591,16.562758,-44.201571],"near_shin":[4.105105,-18.821869,-2.22004,-11.294534],"far_foot":[5.558933,-10.971966,9.788676,-9.079024]}},
  {"clip":"skill_02","t":1.234,"joints":{"pelvis":[0.484,-21.88431,0.788158,-25.467424],"head":[0.476862,-37.554176,0.09508,-51.086791],"near_hand":[-5.400486,-22.856391,-2.582957,-21.377657],"far_hand":[18.847382,-28.139011,20.903912,-26.381824],"near_shin":[-3.645872,-13.392608,-9.143857,-5.24151],"far_foot":[5.381337,-2.723333,10.003477,-2.392014]}},
  {"clip":"fly","t":1.5,"joints":{"pelvis":[0.484,-25.3705,1.063889,-28.919436],"head":[1.444653,-41.004199,1.163497,-54.539279],"near_hand":[-3.673692,-26.48228,-0.737105,-25.256889],"far_hand":[2.054131,-25.22798,-0.649774,-25.151036],"near_shin":[-5.353391,-17.513329,-10.930779,-9.416356],"far_foot":[-3.607382,-7.136373,-0.890132,-3.38264]}},
];

test('the shipped puppet.json is the genesis.puppet.v1 export with both sheets and 33 clips',()=>{
  assert.equal(P.format,'genesis.puppet.v1');
  assert.deepEqual(P.sheets.head.size,[109,73]);                  // đầu 42%, rộng hơn cao (nhân vật buộc tóc)
  assert.deepEqual(P.sheets.body.size,[94,121]);                   // mỗi bên: tay rộng hết bề ngang, hàng đùi + cẳng chân, hàng bàn tay + bàn chân
  assert.deepEqual(P.sheets.body.parts.chest.rect,[31,18,57,70]);
  // thứ tự vẽ phía gần (anh, 2026-12-03 "đưa vạt áo xuống dưới thân"): chân gần < vạt trái < thân (ngực), vạt vẽ một lần
  const order=P.draw_order.map(g=>g.map(e=>e.part+(e.far?'~':'')).join('+'));
  assert.ok(order.indexOf('thigh+shin+foot')<order.indexOf('flap_left'), order.join(' '));
  assert.equal(order.indexOf('flap_left'),order.indexOf('chest')-1);
  assert.deepEqual(P.draw_order.flat().filter(e=>e.part==='flap_left').map(e=>e.rows),[undefined]);
  assert.ok(order.indexOf('flap_right~')<order.indexOf('chest'));
  // không ghép hông (ô Hông còn trên sheet; xương hông vẫn là gốc cho clip, tay nắm). Chiều dài thân lấy từ rig (khung buộc tóc)
  assert.equal(order.indexOf('pelvis'),-1);
  assert.ok(!isDrawn(P,'pelvis') && isDrawn(P,'chest') && isDrawn(P,'far_thigh'));
  // bố cục có nghĩa: tay, chân gần ở bên trái thân, ô xa ở bên phải, đối xứng qua cột giữa
  const S=P.sheets.body.parts;
  for(const [far,near] of Object.entries(P.far_parts)) assert.ok(S[near].rect[2]<=S.chest.rect[0] && S[far].rect[0]>=S.chest.rect[2], far);              // ô ngực cao tới gần mắt cá: vẽ được áo dài
  assert.equal(Object.keys(P.clips).length,33);         // 14 + 19 blockout clips asked for on 2026-12-04 (walk ... hammer)
  assert.equal(P.bones.length,15);
});

test('the foot is drawn above the shin in both legs (character.py GROUPS: thigh, shin, foot)',()=>{
  for(const g of P.draw_order){
    const parts=g.map(e=>e.part);
    if(parts.includes('foot')) assert.ok(parts.indexOf('foot')>parts.indexOf('shin'), JSON.stringify(parts));
  }
});

test('joint positions match the Python reference (frame_at + joints), tweened and looping',()=>{
  for(const r of REF){
    const j=joints(P,frameAt(P.clips[r.clip],r.t));
    for(const [bone,want] of Object.entries(r.joints))
      want.forEach((v,k)=>assert.ok(Math.abs(j[bone][k]-v)<1e-5, r.clip+' t='+r.t+' '+bone+'['+k+']: '+j[bone][k]+' ≠ '+v));
  }
});

test('every part turns so its sheet direction lines up with its bone',()=>{
  const f=keyPose(P.clips.run,2), pose=joints(P,f);
  for(const p of placements(P,f)){
    const [jx,jy,tx,ty]=pose[p.bone], a=Math.atan2(ty-jy,tx-jx)*180/Math.PI;
    const d=((p.turn+P.part_angle[p.part]-a)%360+540)%360-180;
    assert.ok(Math.abs(d)<1e-9, p.part+' on '+p.bone);
  }
  // ở tư thế nghỉ (idle không xoay gì) thân và hông nằm đúng hướng trên sheet: không quay
  const idle={_move:[0,0],_pos:{},_scale:{}};
  const chest=placements(P,idle).find(p=>p.part==='chest');
  assert.ok(Math.abs(chest.turn)<1e-9);
});

test('one frame box fits every part of every clip, with the feet inside it',()=>{
  const box=frameBox(P);
  assert.ok(box.w>=40 && box.w<=128 && box.h>=64 && box.h<=128, JSON.stringify(box));
  assert.ok(box.fx>0 && box.fx<box.w && box.fy>0 && box.fy<=box.h);
  // ô tô kín (trường hợp xấu nhất, kể cả miếng dời ½ px khi snap): không pixel màu nào chạm mép, viền còn chỗ
  const full={};
  for(const k of ['head','body']){ full[k]=blank(k); for(const c of Object.values(P.sheets[k].parts)) fillCell(full[k],c.rect,rgba(128,128,128)); }
  for(const clip of Object.values(P.clips)) for(let i=0;i<clip.frames.length;i++){
    const {px}=bakeAt(P,full,clip,i/clip.fps,box), W=box.w, inner=v=>v && v!==OUTLINE;
    for(let y=0;y<box.h;y++){ assert.ok(!inner(px[y*W])); assert.ok(!inner(px[y*W+W-1])); }
    for(let x=0;x<W;x++){ assert.ok(!inner(px[x])); assert.ok(!inner(px[(box.h-1)*W+x])); }
  }
});

test('a colour in the thigh cell shows on both legs: near as drawn, far darkened, outlined per group',()=>{
  const body=blank('body'), red=rgba(200,40,40);
  fillCell(body,P.sheets.body.parts.thigh.rect,red);
  const box=frameBox(P), {px,who}=bake(P,{body},keyPose(P.clips.run,0),box);
  const colours=new Map(); px.forEach(v=>{ if(v) colours.set(v,(colours.get(v)||0)+1); });
  const far=rgba(Math.round(200*FAR_SHADE),Math.round(40*FAR_SHADE),Math.round(40*FAR_SHADE));
  assert.deepEqual([...colours.keys()].sort(),[red,far,OUTLINE].sort());   // xoay láng giềng gần: không sinh màu mới
  assert.ok(colours.get(red)>40 && colours.get(far)>40);
  // pixel nào của đùi cũng được viền: không có ô màu nào chạm ô trống
  const W=box.w;
  px.forEach((v,i)=>{ if(v===red||v===far) for(const j of [i-1,i+1,i-W,i+W]) assert.notEqual(px[j],0); });
  const ids=new Set(who); ids.delete(0);
  assert.equal(ids.size,1);
  // khác khung thì chân ở chỗ khác
  const other=bake(P,{body},keyPose(P.clips.run,4),box).px;
  assert.notDeepEqual(other,px);
});

test('only-this-part, blockout fill for empty cells, and no outline on request',()=>{
  const body=blank('body'), box=frameBox(P), f=keyPose(P.clips.idle,0);
  fillCell(body,P.sheets.body.parts.thigh.rect,rgba(10,200,10));
  const fill={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')};
  const all=bake(P,{body},f,box,{fill}).px, solo=bake(P,{body},f,box,{fill,only:'shin'}).px;
  const n=a=>a.reduce((s,v)=>s+(v?1:0),0);
  assert.ok(n(all)>n(solo) && n(solo)>0);
  assert.ok(!solo.includes(rgba(10,200,10)));                     // đùi đã vẽ không hiện khi chỉ xem cẳng chân
  assert.ok(all.includes(rgba(10,200,10)) && all.some(v=>v===fill.body.px.find(Boolean)));
  assert.ok(!bake(P,{body},f,box,{outline:false}).px.includes(OUTLINE));
});

test('hidden parts are left out on both sides; the rest of the figure is unchanged',()=>{
  const body=blank('body'), box=frameBox(P), f=keyPose(P.clips.run,2), green=rgba(10,200,10), blue=rgba(20,20,220);
  fillCell(body,P.sheets.body.parts.thigh.rect,green);
  fillCell(body,P.sheets.body.parts.shin.rect,blue);
  const all=bake(P,{body},f,box,{outline:false}).px, noThigh=bake(P,{body},f,box,{outline:false,hide:['thigh']}).px;
  const far=v=>rgba(Math.round((v&255)*FAR_SHADE),Math.round(((v>>8)&255)*FAR_SHADE),Math.round(((v>>16)&255)*FAR_SHADE));
  assert.ok(all.includes(green) && all.includes(far(green)));
  assert.ok(!noThigh.includes(green) && !noThigh.includes(far(green)));      // cả đùi gần lẫn đùi xa
  assert.ok(noThigh.includes(blue) && noThigh.includes(far(blue)));          // cẳng chân vẫn còn
  assert.deepEqual(bake(P,{body},f,box,{hide:[]}).px,bake(P,{body},f,box).px);
  // ẩn miếng thì chạm vào rối không trúng nó
  assert.ok(!bake(P,{body},f,box,{hide:['thigh']}).who.includes(partsOf(P).indexOf('thigh')+1));
});

test('a part at 0 degrees is copied pixel for pixel, whatever the fraction of its joint',()=>{
  const body=blank('body'), c=P.sheets.body.parts.chest, box=frameBox(P);
  for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++) body.px[y*body.w+x]=rgba(x*8,y*8,100);
  const idle={_move:[0,0],_pos:{},_scale:{}};
  const {px}=bake(P,{body},idle,box,{only:'chest',outline:false});
  const got=new Set(px.filter(Boolean)), want=new Set();
  for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++) want.add(rgba(x*8,y*8,100));
  assert.deepEqual(got,want);
  assert.equal(px.filter(Boolean).length,want.size);
});

test('guides: cells, joints, child attachments and slot zones line up with the sheet',()=>{
  const t=P.sheets.body.parts.thigh;
  assert.equal(cellAt(P,'body',t.rect[0],t.rect[1]),'thigh');
  assert.equal(cellAt(P,'body',0,0),null);
  assert.equal(cellAt(P,'head',50,50),'accessory');
  const [k]=attachPoints(P,'thigh');                               // đầu gối: thẳng xuống, cách khớp đúng chiều dài xương đùi
  assert.ok(Math.abs(k[0])<1e-9 && Math.abs(k[1]-P.bones.find(b=>b.name==='near_thigh').length)<1e-9);
  assert.equal(attachPoints(P,'chest').length,3);
  assert.deepEqual(Object.keys(SLOT_ZONES),['hair_back','hair_front','accessory']);
  const bo=blockoutSheet(P,'body');
  assert.ok(bo.px[Math.floor(t.joint[1]+3)*bo.w+Math.floor(t.joint[0])]);   // khối mờ phủ thân đùi
  assert.equal(bo.px[0],0);
});

test('shading takes the neighbouring steps of the base colour\'s ramp and lights the upper-left side',()=>{
  const skin=GENESIS_FAMILIES.skin.ramp, base=hex(skin[2]);
  const r=shadeRamp(base,GENESIS_COLORS,GENESIS_TOKENS);
  assert.equal(r.shadow,hex(skin[1])); assert.equal(r.light,hex(skin[3]));
  // màu không có trong bảng: vẫn ra một bậc tối hơn và một bậc sáng hơn
  const odd=shadeRamp(rgba(120,60,200),GENESIS_COLORS,GENESIS_TOKENS), L=v=>0.299*(v&255)+0.587*((v>>8)&255)+0.114*((v>>16)&255);
  assert.ok(L(odd.shadow)<L(rgba(120,60,200)) && L(odd.light)>L(rgba(120,60,200)));
  const body=blank('body'), c=P.sheets.body.parts.thigh;
  const capsule=blockoutSheet(P,'body').px.map(v=>v?base:0);
  const {px,changed}=shadeCell(capsule,body.w,c.rect,LIGHTS['↖'],r);
  assert.ok(changed>0);
  let sx=0,sn=0,lx=0,ln=0;
  for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++){
    const v=px[y*body.w+x];
    if(v===r.shadow){ sx+=x; sn++; } if(v===r.light){ lx+=x; ln++; }
  }
  assert.ok(sn>0 && ln>0 && sx/sn>lx/ln, 'bóng nằm bên phải, sáng bên trái');
  // ngoài ô không đổi
  assert.equal(px.filter((v,i)=>v!==capsule[i] && cellAt(P,'body',i%body.w,Math.floor(i/body.w))!=='thigh').length,0);
});

test('lint names the problems of a body sheet',()=>{
  const body=blank('body'), c=P.sheets.body.parts.thigh;
  const ok=()=>lintSheet(P,'body',body.px,GENESIS_COLORS).filter(r=>r[0]==='warn').map(r=>r[1]).join('\n');
  assert.equal(ok(),'');
  fillCell(body,[c.rect[0]+2,c.rect[1]+9,c.rect[2]-2,c.rect[3]-1],hex('#806f95'));     // đùi mà khớp hông trống
  assert.match(ok(),/Khớp trống.*Đùi/);
  fillCell(body,c.rect,hex('#806f95'));
  assert.doesNotMatch(ok(),/Khớp trống/);
  body.px[0]=hex('#806f95');
  assert.match(ok(),/1 pixel<\/b> nằm ngoài/);
  body.px[0]=0;
  for(let y=c.rect[1];y<c.rect[3];y++){ body.px[y*body.w+c.rect[0]]=hex('#251c24'); }
  assert.match(ok(),/viền tay.*Đùi/);
  body.px[c.rect[1]*body.w+c.rect[0]+3]=rgba(1,2,3);
  assert.match(ok(),/ngoài bảng màu/);
});

test('export bakes one row per clip, named the way the game reads sheets',()=>{
  const body=blank('body');
  fillCell(body,P.sheets.body.parts.thigh.rect,rgba(200,40,40));
  const box=frameBox(P), baked=bakeClips(P,{body},box);
  assert.equal(baked.length,33);
  const run=baked.find(b=>b.clip==='run');
  assert.equal(run.file,'run_'+box.w+'x'+box.h+'_8f.png');
  assert.equal(run.file,sheetFileName('run',box,8));
  assert.deepEqual([run.w,run.h,run.n,run.fps,run.loop],[box.w*8,box.h,8,15,true]);
  const m=bakeManifest(P,box,baked,{body:'Thân'});
  assert.deepEqual(m.feet,{x:box.fx,y:box.fy});
  assert.equal(m.height,P.height); assert.equal(m.height,64);
  assert.equal(m.clips.skill_02.frames,18);
  // marks and travel come through from the rig; the sword hand's place on every frame, on the near hand's bone
  assert.deepEqual(m.clips.slash_combo.marks,P.clips.slash_combo.marks);
  assert.equal(m.clips.walk.step,P.clips.walk.step);
  assert.equal(m.clips.run.grip.length,8);
  for(const [name,c] of Object.entries(m.clips)) c.grip.forEach(([x,y,a],i)=>{
    const [ax,ay,bx,by]=joints(P,frameAt(P.clips[name],i/c.fps)).near_hand;
    assert.ok(Math.abs(x-box.fx-(ax+bx)/2)<=0.05 && Math.abs(y-box.fy-(ay+by)/2)<=0.05 && x>=0 && x<box.w && y>=0 && y<box.h, name+' '+i);
    assert.ok(a>=-180 && a<=180);
  });
});

/* tools/flaps.py points(clip, t) chạy trên data/puppet.json: B.BONES = puppet["bones"], hằng số REST/SHORT/LAG/
   FOLLOW/GROUND/FLAPS lấy từ khối "flaps" (pixel game). [bản lề, khớp, khớp, gấu] của từng vạt. */
const FLAP_REF=[{"clip": "idle", "t": 0, "pts": {"flap_back": [[-0.188, -22.748], [-0.299957, -17.760468], [-0.348493, -12.771915], [-0.358467, -7.783137]], "flap_right": [[6.163, -22.143], [7.373904, -17.657411], [8.266037, -13.097708], [8.825084, -8.485305]], "flap_left": [[1.929, -22.748], [1.817043, -17.760468], [1.768507, -12.771915], [1.758533, -7.783137]]}}, {"clip": "run", "t": 0, "pts": {"flap_back": [[-4.053, -25.268], [-5.398381, -20.870202], [-5.205395, -16.275266], [-6.045072, -11.753583]], "flap_right": [[2.298, -24.663], [4.676453, -21.256103], [6.027816, -17.327005], [5.269202, -13.24185]], "flap_left": [[-1.936, -25.268], [-3.281381, -20.870202], [-3.088395, -16.275266], [-2.346765, -11.736471]]}}, {"clip": "run", "t": 0.27, "pts": {"flap_back": [[-4.053, -25.19195], [-6.592291, -22.022397], [-6.543915, -17.961396], [-7.17644, -13.949666]], "flap_right": [[2.298, -24.58695], [-0.241291, -21.417397], [-0.192915, -17.356396], [0.459208, -13.347805]], "flap_left": [[-1.936, -25.19195], [0.926324, -22.668472], [1.454917, -18.889394], [0.860615, -15.120092]]}}, {"clip": "sit", "t": 0.7777777777777778, "pts": {"flap_back": [[-2.238, -13.336], [-5.330533, -12.055031], [-6.442095, -8.897648], [-4.676351, -6.053919]], "flap_right": [[4.113, -12.731], [7.205533, -11.450031], [9.928505, -9.503222], [12.167413, -7.014864]], "flap_left": [[-0.121, -13.336], [-3.213533, -12.055031], [-4.325095, -8.897648], [-2.559351, -6.053919]]}}, {"clip": "jump", "t": 0.05, "pts": {"flap_back": [[-0.803, -21.3293], [-0.959301, -16.355711], [-1.072195, -11.380947], [-1.141671, -6.405388]], "flap_right": [[5.548, -20.7243], [6.742991, -16.228773], [7.610714, -11.658782], [8.14665, -7.038118]], "flap_left": [[1.314, -21.3293], [1.157699, -16.355711], [1.044805, -11.380947], [0.975329, -6.405388]]}}, {"clip": "fly", "t": 1.5, "pts": {"flap_back": [[-2.238, -27.1855], [-3.62064, -22.813276], [-4.607932, -18.335186], [-5.202811, -13.788302]], "flap_right": [[4.113, -26.5805], [2.98611, -22.043474], [2.187733, -17.437274], [1.71094, -12.786774]], "flap_left": [[-0.121, -27.1855], [-1.50364, -22.813276], [-2.490932, -18.335186], [-3.085811, -13.788302]]}}, {"clip": "skill_02", "t": 1.234, "pts": {"flap_back": [[-2.238, -23.69931], [-3.344914, -19.150423], [-4.188261, -14.545383], [-4.710117, -9.892932]], "flap_right": [[4.113, -23.09431], [5.272812, -18.577139], [6.114697, -13.990068], [7.317305, -9.484102]], "flap_left": [[-0.121, -23.69931], [-1.227914, -19.150423], [-2.071261, -14.545383], [-2.593117, -9.892932]]}}];

test('robe flap points match the Python reference (lag, follow, short length, ground)',()=>{
  for(const r of FLAP_REF){
    const got=flapPoints(P,P.clips[r.clip],r.t);
    for(const [flap,pts] of Object.entries(r.pts)) pts.forEach((pt,i)=>pt.forEach((v,k)=>
      assert.ok(Math.abs(got[flap][i][k]-v)<1e-5, r.clip+' t='+r.t+' '+flap+'['+i+']['+k+']: '+got[flap][i][k]+' ≠ '+v)));
  }
  // vạt phụ thuộc thời gian chứ không chỉ khung: ở khung đầu của clip lặp, độ trễ nhìn về cuối clip;
  // cùng khung đó mà clip không lặp thì nhìn về khung đầu — tư thế khung như nhau, vạt khác chỗ
  const run=P.clips.run, once={...run,loop:false};
  assert.deepEqual(joints(P,frameAt(run,0)),joints(P,frameAt(once,0)));
  assert.notDeepEqual(flapPoints(P,run,0).flap_left, flapPoints(P,once,0).flap_left);
  for(const pts of Object.values(flapPoints(P,P.clips.sit,7/9))) for(const [,y] of pts) assert.ok(y<=P.flaps.ground+1e-9);
});

test('flaps are drawn as three bands along their chain; an empty flap cell means no robe',()=>{
  const box=frameBox(P), body=blank('body'), c=P.sheets.body.parts.flap_left, cloth=rgba(230,225,210);
  assert.ok(isFlap(P,'flap_left') && !isFlap(P,'thigh'));
  const fill={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')};
  const bare=bakeAt(P,{body},P.clips.run,0,box,{fill}).px;
  assert.ok(!bare.includes(cloth));
  fillCell(body,c.rect,cloth);
  const flat={fold:v=>v};                                           // nếp gấp tô đậm có kiểm thử riêng; ở đây đếm vải một màu
  const a=bakeAt(P,{body},P.clips.run,0,box,flat), b=bakeAt(P,{body},P.clips.run,2/P.clips.run.fps,box,flat);
  const n=x=>x.px.filter(v=>v===cloth).length;
  assert.ok(n(a)>30, 'vạt trái hiện ra');
  assert.notDeepEqual(a.px,b.px);
  // vạt trái không bị tối; ba dải nối liền thành một mảnh (không hở giữa các dải)
  const W=box.w, seen=new Set(), st=[a.px.indexOf(cloth)];
  while(st.length){ const i=st.pop(); if(seen.has(i)||a.px[i]!==cloth) continue; seen.add(i); st.push(i-1,i+1,i-W,i+W); }
  assert.equal(seen.size,n(a));
  // mép trên đứng yên trên thắt lưng: hàng bản lề trở lên ở cùng một chỗ so với hông ở mọi khung, phần dưới thì đung đưa
  const cut=Math.floor(c.joint[1])+1-c.rect[1], hipAt=t=>joints(P,frameAt(P.clips.run,t)).pelvis;
  const rowsOf=(shot,t)=>{ const [hx,hy]=hipAt(t), out=new Map();
    shot.px.forEach((v,i)=>{ if(v===cloth){ const y=Math.floor(i/W)-box.fy-Math.round(hy), x=i%W-box.fx-Math.round(hx); (out.get(y)||out.set(y,[]).get(y)).push(x); } });
    return [...out.entries()].sort((p,q)=>p[0]-q[0]); };
  const ra=rowsOf(a,0), rb=rowsOf(b,2/P.clips.run.fps);
  for(let k=0;k<cut;k++) assert.ok(Math.abs(ra[k][1][0]-rb[k][1][0])<=1 && ra[k][1].length===rb[k][1].length, 'hàng '+k+' của mép trên xê dịch');
  assert.ok(ra.slice(cut).some((r,k)=>rb[cut+k] && r[1][0]!==rb[cut+k][1][0]), 'phần dưới của vạt không đung đưa');
  // chỉ xem vạt này
  const solo=bakeAt(P,{body},P.clips.run,0,box,{only:'flap_left',...flat}).px;
  assert.equal(solo.filter(v=>v===cloth).length,n(a));
  // vạt phải và vạt sau dùng chung kiểu tối đi như phía xa
  const right=blank('body'); fillCell(right,P.sheets.body.parts.flap_right.rect,cloth);
  const rp=bakeAt(P,{body:right},P.clips.idle,0,box).px;
  assert.ok(!rp.includes(cloth) && rp.includes(rgba(Math.round(230*0.8),Math.round(225*0.8),Math.round(210*0.8))));
  // không có điểm vạt (tư thế trần, không biết thời điểm) thì không vẽ vạt
  assert.ok(!bake(P,{body},keyPose(P.clips.run,0),box).px.includes(cloth));
});

test('a bent flap gets a fold: the row at the bend one tone darker; a flap hanging straight has none',()=>{
  const box=frameBox(P), body=blank('body'), c=P.sheets.body.parts.flap_left, cloth=hex('#806f95');
  fillCell(body,c.rect,cloth);
  const dark=clothDarker(cloth), seg=P.flaps.rest_length/3;
  assert.notEqual(dark,cloth);
  assert.equal(clothDarker(cloth),dark);
  assert.deepEqual([...foldRows([0,0,0,0],10,5)],[]);                       // thẳng: không nếp
  assert.deepEqual([...foldRows([0,0.2,0.5,0.8],10,5)],[]);                // cong nhẹ: chưa thành nếp
  assert.deepEqual([...foldRows([0,0,4,8],10.4,5)].sort((a,b)=>a-b),[15,16]); // gập mạnh ở khớp đầu: hai hàng
  assert.deepEqual([...foldRows([0,1,2,4],10.4,5)],[20]);                  // gập vừa ở khớp thứ hai: một hàng
  let bent=0, straight=0;
  for(const [name,clip] of Object.entries(P.clips)) for(let i=0;i<clip.frames.length;i++){
    const t=i/clip.fps, px=bakeAt(P,{body},clip,t,box,{outline:false,foldStyle:'rows'}).px, n=px.filter(v=>v===dark).length;
    const pts=flapPoints(P,clip,t).flap_left, xs=pts.map(p=>p[0]-pts[0][0]), rows=foldRows(xs,c.joint[1],seg);
    if(rows.size){ bent++; assert.ok(n>0, name+' '+i+': vạt gập mà không có nếp'); }
    else{ straight++; assert.equal(n,0, name+' '+i+': vạt không gập mà có nếp'); }
    assert.ok(n<px.filter(v=>v===cloth).length, name+' '+i+': nếp không được nhiều hơn vải');
  }
  assert.ok(bent>10 && straight>10, bent+' gập, '+straight+' thẳng');
  // trang vẽ đưa hàm tô riêng (bám bảng màu): dùng đúng hàm đó
  const mark=rgba(1,2,3), custom=bakeAt(P,{body},P.clips.run,2/P.clips.run.fps,box,{outline:false,foldStyle:'rows',fold:()=>mark}).px;
  assert.ok(custom.includes(mark) && !custom.includes(dark));
});

test('lint accepts empty flap cells and checks drawn flaps like any part',()=>{
  const body=blank('body');
  fillCell(body,P.sheets.body.parts.thigh.rect,hex('#806f95'));
  assert.equal(lintSheet(P,'body',body.px,GENESIS_COLORS).filter(r=>r[0]==='warn').length,0);
  fillCell(body,P.sheets.body.parts.flap_back.rect,hex('#806f95'));
  assert.equal(lintSheet(P,'body',body.px,GENESIS_COLORS).filter(r=>r[0]==='warn').length,0);
  assert.equal(cellAt(P,'body',P.sheets.body.parts.flap_back.rect[0],P.sheets.body.parts.flap_back.rect[1]),'flap_back');
});

test('far cells mirror the near layout and each maps to the near part it stands in for',()=>{
  const S=P.sheets.body.parts;
  assert.equal(Object.keys(P.far_parts).length,6);
  for(const [far,near] of Object.entries(P.far_parts)){
    assert.ok(isFarCell(P,far) && !isFarCell(P,near) && nearOf(P,far)===near && farCellOf(P,near)===far);
    const a=S[near], b=S[far];
    assert.deepEqual([b.rect[2]-b.rect[0],b.rect[3]-b.rect[1]],[a.rect[2]-a.rect[0],a.rect[3]-a.rect[1]]);
    // cùng cỡ, cùng độ cao khớp; khớp ô gần lệch phải, khớp ô xa lệch trái (đều về phía thân) hoặc nằm cùng chỗ
    assert.ok(Math.abs((b.joint[1]-b.rect[1])-(a.joint[1]-a.rect[1]))<1e-9);
    assert.ok((b.joint[0]-b.rect[0])<=(a.joint[0]-a.rect[0])+1e-9, far);
    assert.deepEqual(attachPoints(P,far),attachPoints(P,near));
  }
  const bo=blockoutSheet(P,'body'), t=S.far_thigh;                 // ô xa không có khối mờ: hiện như khung trống
  for(let y=t.rect[1];y<t.rect[3];y++) for(let x=t.rect[0];x<t.rect[2];x++) assert.equal(bo.px[y*bo.w+x],0);
});

test('the sheet guide shows the blockout in far cells too, a step darker, mirroring the near cells',()=>{
  const S=P.sheets.body.parts, plain=blockoutSheet(P,'body'), guide=blockoutSheet(P,'body',{far:true}), w=guide.w;
  const dark=v=>rgba(Math.round((v&255)*FAR_SHADE),Math.round(((v>>8)&255)*FAR_SHADE),Math.round(((v>>16)&255)*FAR_SHADE));
  for(const [far,near] of Object.entries(P.far_parts)){
    const a=S[near].rect, b=S[far].rect;
    let n=0;
    for(let y=0;y<a[3]-a[1];y++) for(let x=0;x<a[2]-a[0];x++){
      const X=a[0]+x+Math.round(S[far].joint[0]-S[near].joint[0]), Y=a[1]+y+Math.round(S[far].joint[1]-S[near].joint[1]);   // so theo khớp
      if(X<b[0]||Y<b[1]||X>=b[2]||Y>=b[3]){ assert.equal(plain.px[(a[1]+y)*w+a[0]+x],0,far+': khối mẫu vượt ô xa'); continue; }
      const v=plain.px[(a[1]+y)*w+a[0]+x], u=guide.px[Y*w+X];
      assert.equal(u, v ? dark(v) : 0, far+' '+x+','+y);          // cùng dáng với ô gần, tối hơn một bậc
      if(u) n++;
    }
    assert.ok(n>10, far+' has a blockout');
  }
  for(let i=0;i<w*guide.h;i++) if(!Object.keys(P.far_parts).some(f=>{ const r=S[f].rect, x=i%w, y=Math.floor(i/w); return x>=r[0]&&y>=r[1]&&x<r[2]&&y<r[3]; }))
    assert.equal(guide.px[i],plain.px[i]);                      // ngoài ô xa: y như khối mẫu thường
});

test('a painted far cell replaces the darkened near art; an empty one falls back to it',()=>{
  const box=frameBox(P), red=rgba(200,40,40), blue=rgba(40,60,200), f=keyPose(P.clips.run,0);
  const darkRed=rgba(Math.round(200*FAR_SHADE),Math.round(40*FAR_SHADE),Math.round(40*FAR_SHADE));
  const body=blank('body');
  fillCell(body,P.sheets.body.parts.thigh.rect,red);
  const before=bake(P,{body},f,box).px;
  assert.ok(before.includes(red) && before.includes(darkRed));        // ô xa trống: đùi xa = đùi gần tối đi
  fillCell(body,P.sheets.body.parts.far_thigh.rect,blue);
  const {px,who}=bake(P,{body},f,box);
  assert.ok(px.includes(red) && px.includes(blue) && !px.includes(darkRed));   // ô xa đã vẽ: dùng y nguyên, không tối
  const names=partsOf(P), ids=new Set([...who].filter(Boolean).map(i=>names[i-1]));
  assert.deepEqual([...ids].sort(),['far_thigh','thigh']);
  // chỉ xem ô xa: chỉ chi phía xa · chỉ xem ô gần: chỉ chi phía gần (phía xa đã có nét riêng)
  const farOnly=bake(P,{body},f,box,{only:'far_thigh'}).px, nearOnly=bake(P,{body},f,box,{only:'thigh'}).px;
  assert.ok(farOnly.includes(blue) && !farOnly.includes(red));
  assert.ok(nearOnly.includes(red) && !nearOnly.includes(blue));
  // ô xa còn trống mà chọn nó: vẫn thấy chi phía xa (nét gần tối đi)
  const only2=bake(P,{body:(()=>{ const b=blank('body'); fillCell(b,P.sheets.body.parts.thigh.rect,red); return b; })()},f,box,{only:'far_thigh'}).px;
  assert.ok(only2.includes(darkRed) && !only2.includes(red));
  assert.ok(!bake(P,{body},f,box,{hide:['far_thigh']}).px.includes(blue));
});

test('copy near to far darkens one ramp step, replaces the far cell, and lint is quiet on empty far cells',()=>{
  const S=P.sheets.body.parts, body=blank('body'), skin=GENESIS_FAMILIES.skin.ramp;
  assert.equal(lintSheet(P,'body',(()=>{ const b=blank('body'); fillCell(b,S.thigh.rect,hex('#806f95')); return b.px; })(),GENESIS_COLORS).filter(r=>r[0]==='warn').length,0);
  fillCell(body,S.thigh.rect,hex(skin[2]));
  body.px[S.thigh.rect[1]*body.w+S.thigh.rect[0]]=rgba(10,200,250);     // màu ngoài bảng: tối đi kiểu thường
  body.px[S.far_thigh.rect[1]*body.w+S.far_thigh.rect[2]-1]=rgba(1,1,1); // nét cũ trong ô xa bị thay
  const {px,n}=copyNearToFar(P,body.px,body.px,body.w,'far_thigh',GENESIS_COLORS,GENESIS_TOKENS);
  const cnt=v=>px.filter(x=>x===v).length, area=(S.thigh.rect[2]-S.thigh.rect[0])*(S.thigh.rect[3]-S.thigh.rect[1]);
  assert.equal(n,area);
  assert.equal(cnt(hex(skin[1])),area-1);
  assert.equal(cnt(rgba(8,160,200)),1);
  assert.equal(cnt(rgba(1,1,1)),0);
  assert.equal(px[S.thigh.rect[1]*body.w+S.thigh.rect[0]+1],hex(skin[2]));   // ô gần không đổi
});

test('turning parts keeps what is drawn: a 1-px tip, a lone dot and a 1-px notch survive at rest',()=>{
  const body=blank('body'), A=rgba(120,90,160), B=rgba(240,220,90), box=frameBox(P);
  const [x0,y0]=P.sheets.body.parts.chest.rect;
  fillCell(body,[x0+3,y0+15,x0+15,y0+35],A);
  body.px[(y0+14)*body.w+x0+9]=A;          // mũi nhọn: một hàng xóm
  body.px[(y0+25)*body.w+x0+8]=B;          // chấm lẻ
  body.px[(y0+25)*body.w+x0+3]=0;          // khe 1 px ở mép trái: ba hàng xóm
  const rest={_move:[0,0],_pos:{},_scale:{}};   // thân không quay ở tư thế nghỉ
  const {px,who}=bake(P,{body},rest,box,{only:'chest',outline:false});
  const shape=(arr,w,h)=>{ const pts=[]; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(arr[y*w+x]) pts.push([x,y,arr[y*w+x]]);
    const mx=Math.min(...pts.map(p=>p[0])), my=Math.min(...pts.map(p=>p[1])); return pts.map(([x,y,v])=>`${x-mx},${y-my},${v}`).sort(); };
  assert.deepEqual(shape(px,box.w,box.h),shape(body.px,body.w,body.h));
  px.forEach((v,i)=>assert.equal(!!v,!!who[i]));                // who khớp với pixel
});

test('turned parts leave few stray pixels: spikes per frame over every key frame stay low',()=>{
  const ramps=[{base:BLOCK_COLORS.skin,shadow:rgba(214,150,128),light:rgba(255,222,200)},{base:BLOCK_COLORS.cloth,shadow:rgba(92,78,112),light:rgba(170,156,190)}];
  const sheets={};
  for(const kind of ['head','body']){
    const sh=blockoutSheet(P,kind);
    for(const c of Object.values(P.sheets[kind].parts)){
      for(const r of ramps) sh.px=shadeCell(sh.px,sh.w,c.rect,[-1,-1],r).px;
      // tỉa mũi nhọn 1 px có sẵn trong khối mẫu (bake giữ chúng vì nằm trong bản vẽ): chỉ đếm gai do phép quay sinh ra
      const [x0,y0,x1,y1]=c.rect, on=(x,y)=>x>=x0&&y>=y0&&x<x1&&y<y1&&sh.px[y*sh.w+x];
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) if(on(x,y) && [on(x-1,y),on(x+1,y),on(x,y-1),on(x,y+1)].filter(Boolean).length<=1) sh.px[y*sh.w+x]=0;
    }
    sheets[kind]=sh;
  }
  const box=frameBox(P), W=box.w; let spikes=0, frames=0;
  for(const clip of Object.values(P.clips)) for(let i=0;i<clip.frames.length;i++){
    const {px,who}=bakeAt(P,sheets,clip,i/clip.fps,box); frames++;
    px.forEach((v,k)=>{ if(!v) assert.equal(who[k],0); });
    for(let y=1;y<box.h-1;y++) for(let x=1;x<W-1;x++){
      const k=y*W+x; if(!px[k]) continue;
      if([px[k-1],px[k+1],px[k-W],px[k+W]].filter(Boolean).length<=1) spikes++;   // gai: chỉ chạm một pixel khác
    }
  }
  assert.ok(spikes/frames<0.5, 'spikes per frame '+(spikes/frames).toFixed(2));    // trước khi snap + dọn: 2.5
});

for(const [from,n] of [[[76,103],18],[[82,109],18],[[88,109],18],[[88,113],18],[[88,114],18],[[88,121],18]]) test('a body sheet drawn on '+from.join('x')+' carries over to the current body sheet: every cell moves by its offset; only the side flaps, slid outwards under their hinge, drop what falls past the inner edge',()=>{
  const L=oldLayout('body',...from);
  assert.ok(L); assert.deepEqual(L.to,P.sheets.body.size); assert.equal(L.move.length,n);
  const [w,h]=from, cells=P.sheets.body.parts, name=Object.keys(cells), W=L.to[0];
  L.move.forEach(([,,,to],i)=>assert.deepEqual(to,cells[name[i]].rect,name[i]));      // ô đích là ô hiện tại
  // một pixel ở tâm và một ở bốn góc của mỗi ô cũ: tất cả tới đúng chỗ cũ + độ dời, không mất pixel nào
  const px=new Uint32Array(w*h), want=[];
  const cut=[];
  L.move.forEach(([r,dx,dy,to],i)=>{
    for(const [x,y] of [[Math.floor((r[0]+r[2])/2),Math.floor((r[1]+r[3])/2)],[r[0],r[1]],[r[2]-1,r[1]],[r[0],r[3]-1],[r[2]-1,r[3]-1]]){
      const v=rgba(10+i,20+want.length%200,30), X=x+dx, Y=y+dy; px[y*w+x]=v;
      if(X>=to[0]&&Y>=to[1]&&X<to[2]&&Y<to[3]) want.push([X,Y,v]); else cut.push(name[i]);
    }
  });
  // ô vạt trái / phải giữ nguyên cỡ nhưng trượt ra ngoài dưới bản lề: chỉ hai ô đó được mất pixel (mép trong)
  for(const part of cut) assert.ok(part==='flap_left' || part==='flap_right', part+' lost pixels');
  px[0]=rgba(9,9,9); want.push([0,0,rgba(9,9,9)]);                                      // góc sheet, ngoài mọi ô: giữ chỗ
  const out=upgradeLayer(L,px);
  assert.equal(out.length,L.to[0]*L.to[1]);
  for(const [x,y,v] of want) assert.equal(out[y*W+x],v,x+','+y);
  assert.equal(out.filter(Boolean).length,want.length);
});

test('old builds are not migrated; upgradeLayer still grows a sheet and moves listed cells by whole pixels',()=>{
  // khung 2,3 đầu (chibi) đổi hết tỉ lệ: bản vẽ cho khung cũ (Thân 69×112 / 76×112, Đầu 103×69) không dời vào ô mới
  for(const [k,w,h] of [['body',69,112],['body',76,112],['head',103,69],['head',118,79],['body',76,99]]) assert.equal(oldLayout(k,w,h),null,k+' '+w+'x'+h);
  const L={kind:'body', from:[69,112], to:[76,112], move:[[[14,81,27,111],-8,0],[[28,81,41,111],3,0],[[42,81,55,111],14,0]]};
  const w=69, px=new Uint32Array(w*112), put=(x,y,v)=>{ px[y*w+x]=v; }, C=rgba(1,2,3);
  put(30,20,C);                                                      // ngoài các ô dời: giữ chỗ
  L.move.forEach(([r],i)=>put(r[0]+5,r[1]+7,rgba(10+i,20,30)));
  const out=upgradeLayer(L,px), W=L.to[0];
  assert.equal(out.length,76*112);
  assert.equal(out[20*W+30],C);
  L.move.forEach(([r,dx],i)=>{
    assert.equal(out[(r[1]+7)*W+r[0]+5+dx],rgba(10+i,20,30));
    assert.equal(out[(r[1]+7)*W+r[0]+5],0,'không còn ở chỗ cũ');
  });
  assert.equal(out.filter(Boolean).length,4);
});

test('auto outline off: baked clips add no outline pixel and the manifest says outline null',()=>{
  const body=blank('body'), box=frameBox(P), cloth=rgba(120,90,160);
  for(const part of ['thigh','shin','chest','pelvis']) fillCell(body,P.sheets.body.parts[part].rect,cloth);
  const off=bakeClips(P,{body},box,{outline:false}), on=bakeClips(P,{body},box);
  assert.ok(off.every(b=>!b.px.includes(OUTLINE)), 'không có pixel viền khi tắt');
  assert.ok(off.some(b=>b.px.includes(cloth)), 'vẫn có nét vẽ');
  assert.ok(on.some(b=>b.px.includes(OUTLINE)), 'mặc định của bakeClips vẫn có viền');
  assert.equal(bakeManifest(P,box,off,{},{outline:false}).outline,null);
  assert.equal(bakeManifest(P,box,on).outline,'#251c24');
});

test('auto outline: no dark line on the near shoulder cap over the chest, every frame; the arm keeps its outline below the shoulder',()=>{
  // anh khoanh ở idle khung 0: đoạn viền từ đỉnh vai xuống tới ngang khớp vai — bỏ đoạn đó, giữ phần dưới
  const body=blockoutSheet(P,'body'), box=frameBox(P), W=box.w, arm=['upper_arm','forearm','hand'], names=partsOf(P);
  const solid=v=>v && v!==OUTLINE, keeps=new Set(['idle0','run1','run5','jump3','punch4','cast5','slash4']);
  let kept=0;
  for(const [clip,c] of Object.entries(P.clips)) for(let i=0;i<c.frames.length;i++){
    const f=keyPose(c,i), [jx,jy,ex,ey]=joints(P,f).near_upper_arm, sx=box.fx+jx, sy=box.fy+jy;
    const al=Math.hypot(ex-jx,ey-jy), ax=(ex-jx)/al, ay=(ey-jy)/al;
    const base=bake(P,{body},f,box,{hide:arm}).px, F=bake(P,{body},f,box);
    let below=0;
    F.px.forEach((v,k)=>{
      if(!solid(base[k]) || v!==OUTLINE) return;                 // viền nhóm tay nằm trên chỗ thân đã vẽ
      const x=k%W+0.5-sx, y=Math.floor(k/W)+0.5-sy;
      if(Math.hypot(x,y)<=4) assert.fail(clip+' '+i+': viền tay đè lên thân sát vai ('+(k%W)+','+Math.floor(k/W)+')');
      const by=[k-1,k+1,k-W,k+W].map(n=>names[F.who[n]-1]).filter(p=>arm.includes(p));
      if(!by.length || !by.every(p=>p==='upper_arm')) return;   // viền cẳng tay, bàn tay: giữ
      if(x*ax+y*ay<=0) assert.fail(clip+' '+i+': chỏm vai gần còn viền ('+(k%W)+','+Math.floor(k/W)+')');
      below++;
    });
    if(keeps.has(clip+i)) assert.ok(below>0, clip+' '+i+': mất cả viền cánh tay dưới vai');
    kept+=below;
  }
  assert.ok(kept>0);
  assert.ok(!bake(P,{body},keyPose(P.clips.idle,0),box,{outline:false}).px.includes(OUTLINE));
});

test('auto outline: the chest adds no dark line over the far arm at the far shoulder (cast 5)',()=>{
  // tay xa vẽ riêng ở ô xa, ô tay gần để trống; nhóm đầu vẽ sau ngực: ẩn
  const body=blockoutSheet(P,'body'), box=frameBox(P), W=box.w, arm=['upper_arm','forearm','hand'], later=['head','hair_front','accessory'];
  for(const p of arm){ body.px=copyNearToFar(P,body.px,body.px,body.w,'far_'+p,GENESIS_COLORS,GENESIS_TOKENS).px; fillCell(body,P.sheets.body.parts[p].rect,0); }
  for(const [clip,i] of [['cast',5],['cast',6],['jab',8]]){
    const f=keyPose(P.clips[clip],i), [jx,jy]=joints(P,f).far_upper_arm, sx=box.fx+jx, sy=box.fy+jy;
    const base=bake(P,{body},f,box,{hide:[...later,'chest']}).px, full=bake(P,{body},f,box,{hide:later}).px;
    let seam=0;
    full.forEach((v,k)=>{
      if(v!==OUTLINE || !base[k] || base[k]===OUTLINE) return;      // viền ngực nằm trên tay xa
      if(Math.hypot(k%W+0.5-sx,Math.floor(k/W)+0.5-sy)<=4) seam++;
    });
    assert.equal(seam,0,clip+' '+i+': viền ngực cắt ngang vai tay xa');
  }
});

test('auto outline: the chest draws no dark line across the hips, keeps its outline elsewhere',()=>{
  // tay xa vẽ riêng ở ô xa, ô tay gần để trống: tay gần (vẽ sau ngực) không có nét nào, chỉ còn viền của ngực
  const body=blockoutSheet(P,'body'), box=frameBox(P), W=box.w, names=partsOf(P), arm=['upper_arm','forearm','hand'];
  for(const p of arm){ body.px=copyNearToFar(P,body.px,body.px,body.w,'far_'+p,GENESIS_COLORS,GENESIS_TOKENS).px; fillCell(body,P.sheets.body.parts[p].rect,0); }
  const later=['head','hair_front','accessory'];                    // nhóm đầu vẽ sau ngực: ẩn
  const lower=new Set(['pelvis','thigh','shin','foot','far_thigh','far_shin','far_foot','flap_left','flap_back','flap_right']);
  let above=0, overFar=0;
  for(const [clip,i] of [['idle',0],['idle',2],['run',2],['jump',0]]){
    const f=keyPose(P.clips[clip],i), fl=flapPoints(P,P.clips[clip],i/P.clips[clip].fps), [wx,wy,nx,ny]=joints(P,f).chest;
    const L=Math.hypot(nx-wx,ny-wy), u=k=>((k%W+0.5-box.fx-wx)*(nx-wx)+(Math.floor(k/W)+0.5-box.fy-wy)*(ny-wy))/L;
    const base=bake(P,{body},f,box,{flaps:fl,hide:[...later,'chest']}), full=bake(P,{body},f,box,{flaps:fl,hide:later}).px;
    full.forEach((v,k)=>{
      if(v!==OUTLINE) return;
      if(base.px[k]===v) return;                                  // viền này có sẵn từ nhóm trước, không phải của ngực
      const id=base.who[k], under=base.px[k] ? (id ? names[id-1] : 'outline') : null;
      const inBand=u(k)<=2;                                       // từ khớp eo trở xuống
      if(inBand && (under==='outline' || lower.has(under))) assert.fail(clip+' '+i+': viền ngực kẻ ngang hông ('+(k%W)+','+Math.floor(k/W)+')');
      if(!under && u(k)>2) above++;
      if(['far_upper_arm','far_forearm','far_hand'].includes(under)) overFar++;   // tay phía xa
    });
    assert.ok(!bake(P,{body},f,box,{flaps:fl,outline:false}).px.includes(OUTLINE));
  }
  assert.ok(above>0,'phía trên dải, ngực vẫn có viền');
  assert.ok(overFar>0,'ngực vẫn có viền đè lên tay phía xa');
});

test('rotSprite + jointBridge: preserves exact palette, reduces area jitter across angles, and bridges bent elbow/knee gaps',()=>{
  const body=blank('body'), box=frameBox(P), S=P.sheets.body.parts;
  const cBase=hex('#5b98e6'), cShadow=hex('#4271ba'), cTrim=hex('#ffd900');
  // Vẽ cẳng tay có viền trang trí chéo 1 px dễ bị vỡ khi xoay láng giềng gần
  const fa=S.forearm, fx0=Math.round(fa.joint[0]), fy0=Math.round(fa.joint[1]);
  for(let y=fy0-1;y<=fy0+6;y++) for(let x=fx0-2;x<=fx0+2;x++){
    body.px[y*body.w+x] = x===fx0+2 ? cShadow : (x-fx0===Math.floor((y-fy0)/2) ? cTrim : cBase);
  }
  const restArea=bake(P,{body},{_move:[0,0],near_upper_arm:-26.83,near_forearm:-19.54},box,{only:'forearm',hide:['far_forearm'],outline:false}).px.filter(Boolean).length;
  let maxErrRaw=0, maxErrRot=0;
  const allowed=new Set([cBase,cShadow,cTrim]);
  for(let deg=0;deg<360;deg+=13){
    const pose={_move:[0,0],near_upper_arm:deg,near_forearm:0};
    const raw=bake(P,{body},pose,box,{only:'forearm',hide:['far_forearm'],outline:false}).px;
    const rot=bake(P,{body},pose,box,{only:'forearm',hide:['far_forearm'],outline:false,rotSprite:true}).px;
    for(const v of rot) if(v) assert.ok(allowed.has(v),'RotSprite không được sinh màu lạ: '+v);
    maxErrRaw=Math.max(maxErrRaw,Math.abs(raw.filter(Boolean).length-restArea));
    maxErrRot=Math.max(maxErrRot,Math.abs(rot.filter(Boolean).length-restArea));
  }
  assert.ok(maxErrRot<=maxErrRaw,'RotSprite giữ thể tích ổn định hơn hoặc bằng xoay thô ('+maxErrRot+' vs '+maxErrRaw+')');

  // Cầu bù khớp: vẽ đùi chỉ phủ từ hông tới đúng đầu gối (không có mũ tròn dư) và cẳng chân từ đầu gối trở xuống;
  // khi gập gối 105° (run khung 2), không có jointBridge thì hở khe hoặc lõm chữ V ở gối, bật jointBridge thì liền mạch
  const legBody=blank('body'), th=S.thigh, sh=S.shin;
  const tjx=Math.round(th.joint[0]), tjy=Math.round(th.joint[1]), tLen=Math.floor(P.bones.find(b=>b.name==='near_thigh').length);
  const sjx=Math.round(sh.joint[0]), sjy=Math.round(sh.joint[1]), sLen=Math.floor(P.bones.find(b=>b.name==='near_shin').length);
  for(let y=tjy;y<=tjy+tLen;y++) for(let x=tjx-3;x<=tjx+3;x++) legBody.px[y*legBody.w+x]=cBase;
  for(let y=sjy;y<=sjy+sLen;y++) for(let x=sjx-3;x<=sjx+3;x++) legBody.px[y*legBody.w+x]=cBase;
  const bent=keyPose(P.clips.run,2);
  const noBridge=bake(P,{body:legBody},bent,box,{outline:false,hide:['far_thigh','far_shin']}).px;
  const bridged=bake(P,{body:legBody},bent,box,{outline:false,hide:['far_thigh','far_shin'],rotSprite:true,jointBridge:true}).px;
  const nearPixels=arr=>arr.filter(v=>v===cBase).length;
  assert.ok(nearPixels(bridged)>nearPixels(noBridge),'jointBridge lấp khe chữ V tại đầu gối khi gập mạnh');
});

test('smooth motion: monotone Hermite unwraps angles, never overshoots bounds, animates ponytail/hair sway, smears fast strikes, and bakes ×2 subframes',()=>{
  // 1. Unwrap góc ngắn nhất và không vọt lố: từ -350° về 10° đi đúng qua 0° chứ không quay ngược 360°
  const spinClip={fps:10,loop:true,frames:[{_move:[0,0],near_forearm:-350},{_move:[0,0],near_forearm:10},{_move:[0,0],near_forearm:20},{_move:[0,0],near_forearm:-350}]};
  const mid=frameAt(spinClip,0.05,{smooth:true});
  assert.ok(mid.near_forearm>=-350 && mid.near_forearm<=-330,'unwrap đi cung ngắn 20° thay vì xoay 360°: '+mid.near_forearm);

  // Trên mọi clip thật, ở thời điểm khung khoá (i / fps) tư thế smooth trùng khít khung khoá gốc
  for(const [k,v] of Object.entries(keyPose(P.clips.run,3))){
    if(typeof v==='number') assert.ok(Math.abs(frameAt(P.clips.run,3/P.clips.run.fps,{smooth:true})[k]-v)<1e-6,k);
  }

  // 2. Vật lý tóc sau (hairPhysics): phần trên sọ giữ nguyên, phần đuôi tóc sau bay khác nhau giữa idle và run
  const head=blank('head'), hb=P.sheets.head.parts.hair_back, hairCol=hex('#423d52');
  const hjx=Math.round(hb.joint[0]), hjy=Math.round(hb.joint[1]);
  // Vẽ dải đuôi tóc kéo dài ra phía sau (x nhỏ hơn joint) và rủ xuống gáy
  for(let y=hjy-18;y<=hjy+3;y++) for(let x=hb.rect[0]+3;x<=hjx-4;x++) head.px[y*head.w+x]=hairCol;
  const box=frameBox(P);
  const noSway=bakeAt(P,{head},P.clips.run,3/P.clips.run.fps,box,{outline:false,hairPhysics:false}).px;
  const swayed=bakeAt(P,{head},P.clips.run,3/P.clips.run.fps,box,{outline:false,hairPhysics:true}).px;
  assert.notDeepEqual(swayed,noSway,'đuôi tóc bay theo quán tính & kênh ponytail khi chạy');

  // 3. Vệt đòn đánh nhanh (smear): xuất hiện ở khung tung đấm punch (khung 4), không xuất hiện khi đứng idle
  const body=blockoutSheet(P,'body');
  const idleNoSmear=bakeAt(P,{body},P.clips.idle,1/P.clips.idle.fps,box,{outline:false,smear:false}).px;
  const idleSmear=bakeAt(P,{body},P.clips.idle,1/P.clips.idle.fps,box,{outline:false,smear:true}).px;
  assert.deepEqual(idleSmear,idleNoSmear,'đứng yên không sinh vệt chém/đấm');
  const punchPlain=bakeAt(P,{body},P.clips.punch,4/P.clips.punch.fps,box,{outline:false,smear:false}).px;
  const punchSmear=bakeAt(P,{body},P.clips.punch,4/P.clips.punch.fps,box,{outline:false,smear:true}).px;
  const countSolid=a=>a.reduce((s,v)=>s+(v?1:0),0);
  assert.ok(countSolid(punchSmear)>countSolid(punchPlain),'cú đấm tốc độ cao sinh vệt pixel phía sau nắm đấm');

  // 4. Xuất ×2 khung trung gian (subframes: 2): gấp đôi số khung và fps, giữ nguyên thời lượng động tác
  const baked2x=bakeClips(P,{body},box,{subframes:2,outline:false});
  const run2x=baked2x.find(b=>b.clip==='run');
  assert.equal(run2x.n,P.clips.run.frames.length*2);
  assert.equal(run2x.fps,P.clips.run.fps*2);
  assert.equal(run2x.w,box.w*run2x.n);
});

test('pose-space lighting, rampFar, contact AO and selective outline keep Genesis palette harmony and world-space light',()=>{
  const box=frameBox(P), W=box.w;
  const skinRamp=GENESIS_FAMILIES.skin.ramp, blueRamp=GENESIS_FAMILIES.blue.ramp, goldRamp=GENESIS_FAMILIES.gold.ramp;
  const palOpts={palette:GENESIS_COLORS, tokens:GENESIS_TOKENS};

  // 1. rampFar: chi xa lùi đúng 1 bậc trên dải màu Genesis thay vì nhân 0.8 sinh màu ngoài bảng
  const body=blank('body');
  fillCell(body,P.sheets.body.parts.thigh.rect,hex(blueRamp[2]));
  const farBaked=bake(P,{body},keyPose(P.clips.run,0),box,{...palOpts,rampFar:true,outline:false}).px;
  assert.ok(farBaked.includes(hex(blueRamp[2])) && farBaked.includes(hex(blueRamp[1])),'đùi xa lấy đúng bậc tối kế tiếp trong bảng màu');
  const palSet=new Set(GENESIS_COLORS.map(hex));
  for(const v of farBaked) if(v) assert.ok(palSet.has(v),'mọi pixel đều thuộc bảng Genesis');

  // 2. dynamicLight trong không gian thế giới: giơ ngược cánh tay lên trời (jump khung 5, bắp tay xoay > 90°),
  // vùng sáng vẫn nằm phía trên-trái (↖) và vùng tối nằm phía dưới-phải theo toạ độ khung xuất!
  const armBody=blank('body');
  const ua=P.sheets.body.parts.upper_arm;
  fillCell(armBody,[ua.rect[0]+8,ua.rect[1]+4,ua.rect[2]-8,ua.rect[3]-8],hex(blueRamp[2]));
  const raised=bake(P,{body:armBody},keyPose(P.clips.jump,5),box,{...palOpts,only:'upper_arm',hide:['far_upper_arm'],outline:false,dynamicLight:[-1,-1]}).px;
  let lx=0,ly=0,ln=0, sx=0,sy=0,sn=0;
  for(let y=0;y<box.h;y++) for(let x=0;x<W;x++){
    const v=raised[y*W+x];
    if(v===hex(blueRamp[3])){ lx+=x; ly+=y; ln++; }
    if(v===hex(blueRamp[1])){ sx+=x; sy+=y; sn++; }
  }
  assert.ok(ln>0 && sn>0,'cánh tay giơ ngược vẫn có đủ cả bậc sáng và bậc tối');
  assert.ok(lx/ln < sx/sn && ly/ly <= sy/sn + 1e9 && (lx/ln + ly/ln) < (sx/sn + sy/sn),'ánh sáng luôn giữ đúng hướng ↖ thế giới dù tay xoay ngược');

  // 3. contactAO + selOut: tóc mái (hair_front) đè lên mặt (head) tạo bóng da mềm `skin[1]` chứ không kẻ vạch đen `#251c24` cắt ngang mặt,
  // và viền ngoài phía đón sáng sáng hơn viền phía khuất sáng
  const head=blank('head');
  const hd=P.sheets.head.parts.head, hf=P.sheets.head.parts.hair_front;
  fillCell(head,[hd.rect[0]+8,hd.rect[1]+8,hd.rect[2]-8,hd.rect[3]-4],hex(skinRamp[2]));
  fillCell(head,[hf.rect[0]+8,hf.rect[1]+6,hf.rect[2]-8,hf.rect[1]+16],hex(goldRamp[2]));
  const styled=bake(P,{head},keyPose(P.clips.idle,0),box,{...palOpts,contactAO:true,selOut:true,outline:true,lightVec:[-1,-1]});
  // Tìm các pixel nằm ngay dưới ranh giới tóc mái đè lên khuôn mặt: không được là OUTLINE (#251c24) mà là bóng da skinRamp[1]
  const hfId=partsOf(P).indexOf('hair_front')+1, hdId=partsOf(P).indexOf('head')+1;
  let softFaceShadow=0, harshFaceLine=0;
  for(let y=1;y<box.h-1;y++) for(let x=1;x<W-1;x++){
    const i=y*W+x;
    if(styled.who[i-W]===hfId && styled.px[i] && styled.who[i]!==hfId){
      // Nếu bên dưới vẫn là vùng mặt (xung quanh có pixel head)
      const nearFace=[styled.who[i],styled.who[i+W],styled.who[i-1],styled.who[i+1]].includes(hdId);
      if(nearFace){
        if(styled.px[i]===OUTLINE) harshFaceLine++;
        if(styled.px[i]===hex(skinRamp[1])) softFaceShadow++;
      }
    }
  }
  assert.equal(harshFaceLine,0,'Sel-Out không kẻ viền đen #251c24 cắt ngang khuôn mặt dưới tóc mái');
  assert.ok(softFaceShadow>0,'tóc mái đổ bóng da mềm 1 bậc xuống trán');
});

/* ---- các lỗi tìm thấy khi soát nhánh puppet-smooth-art (2026-12-01) ---- */
import {eligibleFlatColors as flatColoursOf, createPaletteStylist} from '../js/puppet-fx.js';

test('review: the export manifest says how many frames stand for one key frame, and plain export keeps the rig\'s count',()=>{
  const box=frameBox(P), sheets={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')};
  const one=bakeClips(P,sheets,box,{outline:false}), two=bakeClips(P,sheets,box,{outline:false,subframes:2});
  const m1=bakeManifest(P,box,one,{},{outline:false}), m2=bakeManifest(P,box,two,{},{outline:false});
  assert.equal(m1.subframes,1); assert.equal(m2.subframes,2);
  for(const [name,clip] of Object.entries(P.clips)){
    assert.equal(m1.clips[name].frames,clip.frames.length,name);          // đúng số khung của rig: bộ đóng gói game đòi vậy
    assert.equal(m2.clips[name].frames,clip.frames.length*2,name);
    assert.equal(m2.clips[name].fps,clip.fps*2,name);
  }
});

test('review: shading and selective outline never leave the palette',()=>{
  const sty=createPaletteStylist(GENESIS_COLORS,GENESIS_TOKENS), box=frameBox(P), pal=new Set(GENESIS_COLORS.map(h=>hex(h)));
  const body=blank('body'), head=blank('head');
  // mỗi ô một màu của bảng (đủ cả màu sáng, tối, da) để darker / lighter / viền đi qua nhiều dải
  Object.values(P.sheets.body.parts).forEach((c,i)=>fillCell(body,c.rect,hex(GENESIS_COLORS[(i*13+7)%GENESIS_COLORS.length])));
  Object.values(P.sheets.head.parts).forEach((c,i)=>fillCell(head,c.rect,hex(GENESIS_COLORS[(i*29+3)%GENESIS_COLORS.length])));
  const opt={outline:true,stylist:sty,rampFar:true,dynamicLight:[-1,-1],contactAO:true,selOut:true,smooth:true,rotSprite:true,jointBridge:true};
  for(const [name,i] of [['run',1],['jump',5],['punch',4],['sit',6]]){
    const px=bakeAt(P,{head,body},P.clips[name],i/P.clips[name].fps,box,opt).px;
    for(const v of px) if(v>>>24) assert.ok(pal.has(v), name+' '+i+': màu ngoài bảng '+v.toString(16));
  }
  // màu tối nhất của bảng: không có bậc nào tối hơn, vẫn phải ra một màu của bảng
  for(const h of GENESIS_COLORS) for(const fn of ['darker','lighter']) for(const n of [1,2,3]) assert.ok(pal.has(sty[fn](hex(h),n)), h+' '+fn+' '+n);
});

test('review: the flat-colour cache sees every pixel edit and belongs to one palette',()=>{
  const sty=createPaletteStylist(GENESIS_COLORS,GENESIS_TOKENS), c=P.sheets.body.parts.chest.rect, body=blank('body');
  const a=hex(GENESIS_COLORS[40]), b=hex(GENESIS_COLORS[90]);
  fillCell(body,c,a);
  assert.ok(flatColoursOf(P,body,'body',sty).get('chest').has(a));
  for(let y=c[1];y<c[3];y++) for(let x=c[0];x<c[2];x++){ const i=y*body.w+x; if(i%3) body.px[i]=b; }      // chỉ sửa các pixel mà phép băm cách quãng cũ bỏ qua
  assert.ok(flatColoursOf(P,body,'body',sty).get('chest').has(b));
  const other=createPaletteStylist(GENESIS_COLORS.slice(0,40),GENESIS_TOKENS);
  assert.notEqual(flatColoursOf(P,body,'body',other),flatColoursOf(P,body,'body',sty));
});

test('review: contact shadow falls outside the machine outline instead of under it',()=>{
  const sty=createPaletteStylist(GENESIS_COLORS,GENESIS_TOKENS), box=frameBox(P), sheets={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')};
  const diff=(o)=>{ let n=0; for(const [name,clip] of Object.entries(P.clips)){ const t=1/clip.fps;
    const x=bakeAt(P,sheets,clip,t,box,{...o,stylist:sty}).px, y=bakeAt(P,sheets,clip,t,box,{...o,stylist:sty,contactAO:true}).px;
    for(let k=0;k<x.length;k++) if(x[k]!==y[k]) n++; } return n; };
  const lined=diff({outline:true}), bare=diff({outline:false});
  assert.ok(bare>0);
  assert.ok(lined>bare*0.5, 'có viền: '+lined+' pixel bóng, không viền: '+bare);        // trước khi sửa: dưới 30%
});

import {reach as reachTo} from '../js/poseedit.js';
test('review: the smear pose at a loop seam comes from just before the frame, not from mid-clip',()=>{
  // một clip lặp mà bàn tay lao nhanh về trước qua chỗ nối: khung cuối tay ở sau lưng, khung đầu tay vươn ra trước
  const base=P.clips.idle.frames[0], S=joints(P,base).near_upper_arm, arm=['near_upper_arm','near_forearm','near_hand'];
  // tay đi liền một mạch sau → giữa → trước qua chỗ nối (khung cuối → khung 0 → khung 1), nên ở khung 0 tay đang chạy nhanh
  const back=reachTo(P,base,...arm,[S[0]-6,S[1]+5]), half=reachTo(P,base,...arm,[S[0]+7,S[1]]), fwd=reachTo(P,base,...arm,[S[0]+13,S[1]-3]);
  const clip={fps:16,loop:true,frames:[half,fwd,base,base,base,base,base,back]};
  const box=frameBox(P), sheets={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')};
  // T = 0,02 s: vẫn trong 35 ms đầu clip, nên "thời điểm trước" quấn về cuối clip (0,485 s); trung bình cộng của hai mốc là 0,2525 s
  const T=0.02, plain=bakeAt(P,sheets,clip,T,box,{outline:false,smooth:true}).px, smear=bakeAt(P,sheets,clip,T,box,{outline:false,smooth:true,smear:true}).px;
  const tip=f=>joints(P,f).near_hand.slice(2), now=tip(frameAt(clip,T,{smooth:true})), mid=tip(frameAt(clip,0.2525,{smooth:true}));
  const trail=[];
  smear.forEach((v,k)=>{ if(v!==plain[k]) trail.push([k%box.w+0.5-box.fx,Math.floor(k/box.w)+0.5-box.fy]); });
  assert.ok(trail.length>0, 'bài thử phải sinh ra vệt');
  // vệt là cẳng tay + bàn tay ở tư thế ngay trước khung này (tay còn hơi lùi sau). Tư thế giữa clip là tay buông
  // xuống: nếu lấy nhầm nó, vệt nằm quanh bàn tay buông chứ không nằm trên đường tay vừa đi tới.
  const d=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  assert.ok(d(now,mid)>8, 'bài thử cần tay đi xa: '+d(now,mid));
  const nearNow=trail.filter(p=>d(p,now)<d(p,mid)).length;
  assert.ok(nearNow>trail.length*0.7, nearNow+' / '+trail.length+' pixel vệt nằm phía bàn tay của khung này');
});
test('xoay: nét 1 px vẽ dọc tay, chân vẫn liền một nét ở mọi khung khoá',()=>{
  const box=frameBox(P), W=box.w; let broken=0, total=0;
  const pieces=px=>{ const seen=new Uint8Array(px.length); let n=0;
    for(let k=0;k<px.length;k++) if(px[k]&&!seen[k]){ n++; const st=[k]; seen[k]=1;
      while(st.length){ const q=st.pop(), qx=q%W, qy=(q-qx)/W;
        for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const x=qx+dx, y=qy+dy, i=y*W+x; if(x>=0&&y>=0&&x<W&&y<box.h&&px[i]&&!seen[i]){ seen[i]=1; st.push(i); } } } }
    return n; };
  for(const part of ['upper_arm','forearm','thigh','shin']){
    const body=blank('body'), c=P.sheets.body.parts[part], [jx,jy]=c.joint, [x0,y0,x1,y1]=c.rect, a=P.part_angle[part]*Math.PI/180;
    for(let s=0;s<40;s++){ const x=Math.floor(jx+Math.cos(a)*s*.5), y=Math.floor(jy+Math.sin(a)*s*.5); if(x>=x0&&x<x1&&y>=y0&&y<y1) body.px[y*body.w+x]=rgba(200,40,40); }
    for(const clip of Object.values(P.clips)) for(let i=0;i<clip.frames.length;i++){
      const {px}=bakeAt(P,{body},clip,i/clip.fps,box,{only:part,outline:false,hide:['far_'+part],rotSprite:true,jointBridge:true});
      total++; if(pieces(px)>1) broken++;
    }
  }
  assert.ok(broken/total<=0.05, 'nét đứt ở '+broken+'/'+total+' khung');   // không có dấu LINE: 472/524
});
test('RotSprite: miếng lệch dưới 6° so với góc vuông giữ nguyên như vẽ, không sinh răng cưa',()=>{
  const body=blank('body'), c=P.sheets.body.parts.chest, box=frameBox(P);
  for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++) body.px[y*body.w+x]=rgba(x*8,y*8,100);
  const at=(deg,opt)=>bake(P,{body},{_move:[0,0],_pos:{},_scale:{},chest:deg},box,{only:'chest',outline:false,...opt}).px;
  const want=new Set(); for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++) want.add(rgba(x*8,y*8,100));
  for(const deg of [-5,-3,3,5]){ const px=at(deg,{rotSprite:true}); assert.deepEqual(new Set(px.filter(Boolean)),want,deg+'°'); assert.equal(px.filter(Boolean).length,want.size,deg+'°'); }
  assert.notEqual(at(5,{}).filter(Boolean).length, want.size, 'tắt RotSprite: vẫn xoay như bản gốc');
});
test('khâu khớp: dời cả rối theo phần lẻ pixel, miếng con vẫn đứng đúng chỗ so với miếng cha',()=>{
  const base=keyPose(P.clips.idle,0), box=frameBox(P), rel=new Map();
  let rawMoved=0;
  for(let s=0;s<10;s++){
    const f={...base,_move:[(base._move?.[0]||0)+s/10,(base._move?.[1]||0)+(s*0.37)%1]}, list=placements(P,f);
    const sp=snapPlacements(P,list,box,{jointBridge:true}), raw=snapPlacements(P,list,box);
    sp.forEach((q,k)=>{
      if(!q.bone) return;
      const parent=P.bones.find(b=>b.name===q.bone).parent, pi=sp.findIndex(o=>o.bone===parent);
      if(pi<0) return;
      const key=q.part+(q.far?'*':'')+'<'+sp[pi].part, v=(q.X-sp[pi].X).toFixed(6)+','+(q.Y-sp[pi].Y).toFixed(6);
      const r=(raw[k].X-raw[pi].X).toFixed(6)+','+(raw[k].Y-raw[pi].Y).toFixed(6);
      if(rel.has(key)){ assert.equal(v,rel.get(key).v,key+' lệch khi dời '+s/10); if(r!==rel.get(key).r) rawMoved++; } else rel.set(key,{v,r});
      assert.ok(Math.abs(q.X-(box.fx+q.x))<=1.5 && Math.abs(q.Y-(box.fy+q.y))<=1.5, key+' trôi quá xa vị trí thật');
    });
  }
  assert.ok(rel.size>10 && rawMoved>0, 'làm tròn từng miếng riêng thì có lệch: '+rawMoved);
});

test('anh 2026-12-03: no outline across the neck or under the head, dark cloth shades a small step, shading per part',()=>{
  const box=frameBox(P), sheets={head:blockoutSheet(P,'head'),body:blockoutSheet(P,'body')}, names=partsOf(P), neck=names.indexOf('neck')+1;
  // cổ: chỉ cổ thì viền chỉ nằm hai bên, không ở trên / dưới
  const {px}=bakeAt(P,sheets,P.clips.idle,0,box,{only:'neck'}), W=box.w;
  const lined=i=>px[i]===OUTLINE;
  for(let i=0;i<px.length;i++) if(lined(i)) assert.ok(px[i-1]&&!lined(i-1) || px[i+1]&&!lined(i+1), 'viền cổ trên / dưới ở '+(i%W)+','+Math.floor(i/W));
  // đầu: dưới gốc xương đầu, pixel đầu sát pixel ngực không có viền chen giữa
  const r=bakeAt(P,sheets,P.clips.idle,0,box,{}), hj=joints(P,frameAt(P.clips.idle,0)).head, hy=box.fy+hj[1];
  const chest=names.indexOf('chest')+1, head=names.indexOf('head')+1;
  let touch=0;
  for(let y=Math.floor(hy)-3;y<box.h-1;y++) for(let x=0;x<W;x++) if(r.who[y*W+x]===head && [chest,neck].includes(r.who[(y+1)*W+x])) touch++;
  assert.ok(touch>0, 'mép dưới đầu vẫn có viền');
  // màu tối: bóng không phải màu viền, sáng không nhảy quá 30 độ sáng
  const sty=createPaletteStylist(GENESIS_COLORS,GENESIS_TOKENS), L=v=>0.299*(v&255)+0.587*((v>>8)&255)+0.114*((v>>16)&255);
  for(const h of ['#3b2c3e','#423d52','#332637']){ const v=hex(h), d=sty.darker(v,1), l=sty.lighter(v,1);
    assert.notEqual(d,sty.outlineInt,h); assert.ok(L(d)<L(v) && L(l)>L(v) && L(l)-L(v)<=30, h); }
  // tắt bóng một miếng: miếng đó y như khi không có bóng động
  const opt={stylist:sty,dynamicLight:[-1,-1],outline:false}, cut=(o)=>bakeAt(P,sheets,P.clips.idle,0,box,o);
  const lit=cut(opt), off=cut({...opt,noShade:['chest']}), flat=cut({...opt,dynamicLight:null});
  let changed=0;
  for(let i=0;i<lit.px.length;i++) if(off.who[i]===chest){ assert.equal(off.px[i],flat.px[i]); if(lit.px[i]!==flat.px[i]) changed++; }
  assert.ok(changed>0, 'ngực vốn có bóng động');
  // tắt bóng là tắt cả bóng tiếp xúc rơi lên miếng đó
  const ao=cut({...opt,contactAO:true,noShade:['chest']});
  for(let i=0;i<ao.px.length;i++) if(ao.who[i]===chest) assert.equal(ao.px[i],flat.px[i]);
  // chi xa mượn nét ô gần: tắt bóng 'far_thigh' thì đùi xa phẳng, đùi gần vẫn có bóng
  const only=(o,part)=>cut({...o,only:part}).px, same=(a,b)=>a.every((v,i)=>v===b[i]);
  assert.ok(same(only({...opt,noShade:['far_thigh']},'far_thigh'),only({...opt,dynamicLight:null},'far_thigh')));
  assert.ok(!same(only({...opt,noShade:['far_thigh']},'thigh'),only({...opt,dynamicLight:null},'thigh')), 'đùi gần vẫn có bóng');
});

test('anh 2026-12-03: flap folds run down the grain (grain lines always, gather lines when the cloth bunches)',()=>{
  const s=5;
  assert.deepEqual(gatherLevels([0,0,0,0],[s,s,s],s),[0,0,0]);                 // buông thẳng: không dồn
  assert.deepEqual(gatherLevels([0,0,0,0],[s,s*0.6,0],s),[0,1,2]);             // càng dẹt càng dồn
  const box=frameBox(P), body=blank('body'), c=P.sheets.body.parts.flap_left, cloth=hex('#806f95');
  fillCell(body,c.rect,cloth);
  const dark=clothDarker(cloth), shot=o=>bakeAt(P,{body},P.clips.idle,0,box,{outline:false,only:'flap_left',...o}).px;
  const W=box.w, g=shot({foldStyle:'grain'}), cols=new Map();
  g.forEach((v,i)=>{ if(v===dark){ const x=i%W; cols.set(x,(cols.get(x)||0)+1); } });
  assert.ok(cols.size>=1 && cols.size<=4 && Math.max(...cols.values())>=3, 'nếp dọc: '+JSON.stringify([...cols]));
  assert.ok(!shot({foldStyle:'gather'}).includes(dark), 'vạt buông thẳng thì không có nếp dồn');
  assert.ok(!shot({foldStyle:'none'}).includes(dark));
});
