/* Ghép rối: dựng tư thế khung xương và ghép các miếng vẽ phẳng lên xương, như atlas của Spine.
   Bản chuyển từ project character-animation: frameAt/joints = tools/bones.py, bake = tools/character.py draw.
   Dữ liệu là data/puppet.json (genesis.puppet.v1): mọi độ dài tính bằng pixel game (nhân vật cao 64),
   góc độ (0 = sang phải, 90 = xuống), y hướng xuống, điểm chân giữa hai bàn chân ở (0, 0).
   Thuần tính toán — không DOM — để kiểm thử được bằng Node. */
import { rgba, hexToInt, intToHex, buildRamp } from './color.js';
import { groupColors } from './palgroups.js';
import { upscaledCell, sampleRotSprite, paintedJointRadius, fillJointBridge,
  frameAtSmooth, computeHairSway, sampleHairCoord,
  createPaletteStylist, eligibleFlatColors, shadePoseGroup, applyContactAO, computeSelOutPixel } from './puppet-fx.js';
export { createPaletteStylist };

const RAD=Math.PI/180;
export const OUTLINE_HEX='#251c24';
export const OUTLINE=hexToInt(OUTLINE_HEX);
export const FAR_SHADE=0.8;                     // tay, chân phía xa dùng lại miếng phía gần, tối đi
export const PART_VI={
  head:'Đầu', hair_back:'Tóc sau', hair_front:'Tóc trước', accessory:'Phụ kiện',
  chest:'Ngực', pelvis:'Hông', neck:'Cổ', upper_arm:'Bắp tay', forearm:'Cẳng tay', hand:'Bàn tay',
  thigh:'Đùi', shin:'Cẳng chân', foot:'Bàn chân',
  far_upper_arm:'Bắp tay xa', far_forearm:'Cẳng tay xa', far_hand:'Bàn tay xa', far_thigh:'Đùi xa', far_shin:'Cẳng chân xa', far_foot:'Bàn chân xa',
  flap_back:'Vạt sau', flap_right:'Vạt phải', flap_left:'Vạt trái'
};
export const SHEET_VI={head:'Đầu', body:'Thân'};

/* ---------------- tư thế ---------------- */
/* mọi kênh của clip ở thời điểm t (giây), nội suy tuyến tính (hoặc Monotone Hermite khi opt.smooth=true) */
export function frameAt(clip,t,opt={}){
  if(opt?.smooth) return frameAtSmooth(clip,t);
  const fr=clip.frames, n=fr.length, f=t*clip.fps, i=Math.floor(f), u=f-i;
  const a=fr[Math.min(i,n-1)], b=fr[clip.loop ? (i+1)%n : Math.min(i+1,n-1)];
  const mix=(x,y)=>Array.isArray(x) ? x.map((p,k)=>p+(y[k]-p)*u) : x+(y-x)*u;
  const out={};
  for(const [k,v] of Object.entries(a)) if(typeof v==='number' || Array.isArray(v)) out[k]=mix(v, b[k]??v);
  for(const [key,rest] of [['_pos',[0,0]],['_scale',1]]){
    const A=a[key]||{}, B=b[key]||{}, o={};
    for(const m of new Set([...Object.keys(A),...Object.keys(B)])) o[m]=mix(A[m]??rest, B[m]??rest);
    out[key]=o;
  }
  return out;
}
export const keyPose=(clip,i)=>frameAt(clip,i/clip.fps);
/* {xương: [khớp x, khớp y, mút x, mút y]} — điểm chân ở (0, 0) */
export function joints(P,f){
  const world={}, out={};
  for(const b of P.bones){
    const off = b.parent ? (f._pos?.[b.name]||[0,0]) : (f._move||[0,0]);
    const x=b.pos[0]+off[0], y=b.pos[1]+off[1];
    const [px,py,prot,ps] = b.parent ? world[b.parent] : [0,0,0,1];
    const c=Math.cos(prot*RAD), s=Math.sin(prot*RAD);
    const jx=px+(x*c-y*s)*ps, jy=py+(x*s+y*c)*ps;
    const rot=prot+(f[b.name]||0), sc=ps*(f._scale?.[b.name]??1);
    world[b.name]=[jx,jy,rot,sc];
    const a=(rot+b.angle)*RAD;
    out[b.name]=[jx,jy,jx+Math.cos(a)*b.length*sc,jy+Math.sin(a)*b.length*sc];
  }
  return out;
}
export const sheetOf=(P,part)=>P.sheets.head.parts[part] ? 'head' : 'body';
/* Tay, chân phía xa: ô far_* (far_parts: ô xa → miếng gần nó thay). Ô xa có pixel thì phía xa dùng đúng nét đó,
   không tối đi; ô xa trống thì như cũ: nét phía gần, tối đi (khối FAR cuối load_parts trong tools/character.py). */
export const isFarCell=(P,part)=>!!P.far_parts?.[part];
export const nearOf=(P,part)=>P.far_parts?.[part]||part;
export const farCellOf=(P,near)=>Object.keys(P.far_parts||{}).find(k=>P.far_parts[k]===near)||null;

/* ---------------- vạt áo ----------------
   Bản chuyển của tools/flaps.py points(): ba dải vải gài dưới thắt lưng, không có khung khoá. Mỗi vạt là chuỗi
   ba đoạn theo đùi (vạt trước theo đùi cùng phía, vạt sau theo đùi nào đưa ra sau nhất); khớp càng xa hông càng
   ăn ít độ vung (follow) và trễ hơn (lag mỗi khớp), nên gấu rủ về đất và kéo theo sau; nằm dọc đùi đang nhấc thì
   ngắn lại (short_length); khớp nào xuống quá mặt đất (ground) thì nằm lại trên đó.
   Vì có độ trễ nên vạt phụ thuộc thời gian: cần clip và thời điểm t, không chỉ một khung. */
export const isFlap=(P,part)=>!!P.flaps?.parts[part];
function thighAngle(pose,which){
  const a=b=>{ const [ax,ay,bx,by]=pose[b]; let v=((Math.atan2(by-ay,bx-ax)/RAD)%360+360)%360; return v>270 ? v-360 : v; };
  const near=a('near_thigh'), far=a('far_thigh');
  return which==='near' ? near : which==='far' ? far : Math.max(near,far);
}
/* {vạt: [[bản lề], [khớp], [khớp], [gấu]]} ở thời điểm t của clip */
export function flapPoints(P,clip,t,opt={}){
  const F=P.flaps; if(!F) return {};
  const dur=clip.frames.length/clip.fps;
  const at=dt=>joints(P,frameAt(clip, clip.loop ? (((t-dt)%dur)+dur)%dur : Math.max(0,t-dt), opt));
  const past=[1,2,3].map(i=>at(F.lag*i)), hip=at(0).pelvis;
  const out={};
  for(const [name,{follows,hinge}] of Object.entries(F.parts)){
    const away=Math.min(1,Math.abs(thighAngle(past[0],follows)-90)/75);
    const seg=(F.rest_length+(F.short_length-F.rest_length)*away)/3;
    const pts=[[hip[0]+hinge[0],hip[1]+hinge[1]]];
    for(let i=0;i<3;i++){
      const a=(90+F.follow[i]*(thighAngle(past[i],follows)-90))*RAD, [px,py]=pts[pts.length-1];
      let x=px+Math.cos(a)*seg, y=py+Math.sin(a)*seg;
      if(y>F.ground){
        y=Math.max(F.ground,py);
        const reach=Math.sqrt(Math.max(seg*seg-(y-py)**2,0));
        x=px+(Math.cos(a)>=0 ? reach : -reach);
      }
      pts.push([x,y]);
    }
    out[name]=pts;
  }
  return out;
}
export const FLAP_FLAT=0.2;                    // dải vạt áo dẹt tối đa còn chừng này chiều cao khi bay ngang
/* Nếp gấp của vạt: ở hai khớp giữa chuỗi, khi vạt gập đủ mạnh (hướng đổi quá FOLD_BEND đoạn trên mỗi đoạn), hàng
   pixel tại khớp đậm thêm một tông của chính màu nó — vải gập thì có bóng ở nếp. Gập mạnh (quá FOLD_DEEP) thì hai hàng.
   Nếp chỉ hiện khi vạt đang gập nên nó chạy theo chuyển động, mắt đọc ra vải mềm thay vì một tấm cứng bị xô. */
export const FOLD_BEND=0.12, FOLD_DEEP=0.5;
const foldMemo=new Map();
/* đậm thêm một bậc trên dải màu sinh theo chất liệu Vải (màu không có trong bảng thì vẫn ra màu cùng tông) */
export function clothDarker(v){
  if(!foldMemo.has(v)) foldMemo.set(v,hexToInt(buildRamp(intToHex(v),5,20,'Vải')[1],v>>>24));
  return foldMemo.get(v);
}
/* các hàng của ô vạt (toạ độ sheet) đang là nếp gấp, với chuỗi lệch ngang xs của tư thế này */
export function foldRows(xs,jointY,seg){
  const rows=new Set();
  for(const k of [1,2]){
    const bend=Math.abs((xs[k+1]-xs[k])-(xs[k]-xs[k-1]))/seg;
    if(bend<FOLD_BEND) continue;
    const r=Math.floor(jointY+k*seg);
    rows.add(r); if(bend>=FOLD_DEEP) rows.add(r+1);
  }
  return rows;
}
/* Nếp dọc theo thớ vải (anh, 2026-12-03: nếp ngang "nhìn bẩn mắt"). opt.foldStyle:
   'grain'  — nếp cố định: 1–2 đường dọc chia đều bề ngang từng hàng của ô vạt (nên xoè theo gấu), từ dưới bản lề
              PLEAT_FROM đoạn xuống gấu; đường tối 1 px, pixel kế bên phía đón sáng sáng lên một bậc (khi có stylist).
   'gather' — nếp theo độ dồn vải: mỗi dải của vạt đo mức dồn (vải nghiêng / dẹt lại + gập ở khớp trên nó), làm tròn
              thành 0 / 1 / 2 (không nhấp nháy). Mức 1: thêm nếp giữa các nếp cố định trong dải đó; mức 2: có cả sườn sáng.
   'both' (mặc định) — cả hai · 'rows' — nếp ngang cũ (foldRows) · 'none' — không nếp.
   Chỉ tô lên màu vải chính của ô (màu chiếm ≥ PLEAT_CLOTH diện tích): viền, gấu trắng, hoạ tiết giữ nguyên.
   Các nếp cách nhau ít nhất PLEAT_GAP px; nếp nào sát hơn thì bỏ. */
export const PLEAT_FROM=0.4, PLEAT_CLOTH=0.15, PLEAT_GAP=3, GATHER=0.25, GATHER_DEEP=0.6;
export function gatherLevels(xs,raw,seg){
  return [0,1,2].map(i=>{
    const bend=i ? Math.abs((xs[i+1]-xs[i])-(xs[i]-xs[i-1]))/seg : 0;
    const g=1-Math.max(0,Math.min(1,raw[i]/seg))+bend;
    return g>=GATHER_DEEP ? 2 : g>=GATHER ? 1 : 0;
  });
}
/* ô vạt trên sheet → {spans: hàng → [trái, phải] của phần đã vẽ, cloth: tập màu vải chính, n: số nếp cố định} */
function pleatInfo(sh,c){
  const [x0,y0,x1,y1]=c.rect, spans=new Map(), count=new Map(); let area=0, wide=0;
  for(let y=y0;y<y1;y++){ let l=Infinity, r=-1;
    for(let x=x0;x<x1;x++){ const v=sh.px[y*sh.w+x]; if(!(v>>>24)) continue; l=Math.min(l,x); r=x; area++; count.set(v,(count.get(v)||0)+1); }
    if(r>=0){ spans.set(y,[l,r]); wide=Math.max(wide,r-l+1); } }
  const cloth=new Set([...count].filter(([,n])=>n>=area*PLEAT_CLOTH).map(([v])=>v));
  return {spans,cloth,n:wide>=10 ? 2 : 1};
}
/* 0: không nếp · 1: rãnh tối · 2: sườn sáng — cho pixel (sx, sy) của ô vạt ở dải sway của tư thế này */
function pleatAt(info,sway,jy,sx,sy,style,lx){
  const d=(sy+0.5-jy)/sway.seg, span=info.spans.get(sy);
  if(d<PLEAT_FROM || !span) return 0;
  const [l,r]=span, w=r-l+1, n=info.n, lines=[];
  const add=(f,deep)=>{ const x=l+Math.floor(w*f); if(lines.every(q=>Math.abs(q.x-x)>=PLEAT_GAP)) lines.push({x,deep}); };
  const lvl=style==='grain' ? 0 : sway.gather[Math.min(2,Math.floor(d))];
  if(style!=='gather' || lvl) for(let k=1;k<=n;k++) add(k/(n+1),true);
  if(lvl) for(let k=0;k<=n;k++) add((k+0.5)/(n+1),lvl>=2);
  const side=lx>0 ? -1 : 1;                       // rãnh: thành bên kia rãnh quay về phía nguồn sáng
  for(const q of lines){ if(sx===q.x) return 1; if(q.deep && sx===q.x+side) return 2; }
  return 0;
}
/* Độ dời ngang của vạt ở độ sâu u (tính bằng số đoạn, 0 = bản lề, 3 = gấu): đường cong trơn (Hermite) qua bốn khớp
   của chuỗi, rời thắt lưng theo phương thẳng đứng. Ba đoạn thẳng nối nhau để lại hai nếp gãy trên vạt. */
export function swayX(xs,u){
  if(u<=0) return 0;
  const m=i=>i===0 ? 0 : i===3 ? xs[3]-xs[2] : (xs[i+1]-xs[i-1])/2;
  if(u>=3) return xs[3]+(u-3)*m(3);
  const k=Math.floor(u), s=u-k, s2=s*s, s3=s2*s;
  return (2*s3-3*s2+1)*xs[k]+(s3-2*s2+s)*m(k)+(-2*s3+3*s2)*xs[k+1]+(s3-s2)*m(k+1);
}
/* điểm (sx, sy) trên sheet của một dải vạt → chỗ của nó quanh điểm chân: từ bản lề trở lên thì đứng yên theo hông */
export function flapPoint(p,sx,sy){
  const {xs,i,vy,seg}=p.sway, d=sy-p.piv[1], t=d/seg;
  return i===0 && d<0 ? [p.x+sx-p.piv[0],p.y+d] : [p.x+sx-p.piv[0]+swayX(xs,i+t),p.y+t*vy];
}
/* Mỗi miếng đặt lên xương nào, quay bao nhiêu độ so với lúc nằm trên sheet; theo nhóm, sau ra trước.
   Vạt áo (bone null) cắt thành ba dải, mỗi dải xoay quanh khớp của nó (như load_parts/draw của character.py):
   dải i lấy các hàng từ bản lề + i·đoạn (trừ phần chồng) tới bản lề + (i+1)·đoạn (cộng phần chồng), dải đầu
   không chặn trên, dải cuối không chặn dưới. flaps: kết quả flapPoints — thiếu thì không vẽ vạt. */
export function placements(P,f,flaps=null){
  const pose=joints(P,f), out=[];
  P.draw_order.forEach((group,g)=>group.forEach(({part,bone,far,rows:which})=>{
    if(!bone){
      const pts=flaps?.[part], c=P.sheets.body.parts[part];
      if(!pts || !c) return;
      // Vạt không quay quanh khớp mà đung đưa như rèm: hàng pixel vẫn nằm ngang, hàng ở độ sâu d dưới bản lề dời ngang
      // theo đường cong trơn qua chuỗi khớp (swayX). Mép trên của vạt (hàng của bản lề trở lên) đứng yên trên thắt
      // lưng — vạt rộng mà quay cả tấm quanh một điểm thì đầu kia của mép trên vung ra, hở cả hông.
      // Vạt bay ngang (đùi nhấc cao, nằm trên đất) thì dẹt lại theo chiều đứng, nhưng không dưới FLAP_FLAT.
      // which: 'top' = chỉ mép trên (để vẽ ở một nhóm khác, dưới thân) · 'rest' = phần còn lại · không ghi = cả vạt.
      const seg=P.flaps.rest_length/3, [hx,hy]=pts[0], cut=Math.floor(c.joint[1])+1;     // cut: hàng đầu tiên dưới hàng bản lề
      if(which!=='rest') out.push({g,part,bone,far,x:hx,y:hy,kind:'body',turn:0,piv:[c.joint[0],c.joint[1]],rows:[-Infinity,cut]});
      if(which==='top') return;
      const xs=[0], vys=[], raw=[];
      for(let i=0;i<3;i++){ xs.push(pts[i+1][0]-hx); raw.push(pts[i+1][1]-pts[i][1]); vys.push(Math.max(raw[i],seg*FLAP_FLAT)); }
      const folds=foldRows(xs,c.joint[1],seg), gather=gatherLevels(xs,raw,seg);
      for(let i=0,y=hy;i<3;y+=vys[i++])
        out.push({g,part,bone,far,x:hx,y,kind:'body',turn:0,sway:{xs,i,vy:vys[i],seg,folds,gather,hy},
          piv:[c.joint[0],c.joint[1]+i*seg], rows:[i ? c.joint[1]+i*seg : cut, i<2 ? c.joint[1]+(i+1)*seg : Infinity]});
      return;
    }
    const [jx,jy,tx,ty]=pose[bone];
    out.push({g,part,bone,far,x:jx,y:jy,kind:sheetOf(P,part),
      turn:Math.atan2(ty-jy,tx-jx)/RAD-P.part_angle[part]});
  }));
  return out;
}
/* ô nguồn của một miếng đã đặt: khớp quay và khung chữ nhật (dải vạt áo chỉ lấy các hàng của nó) */
function source(P,p,cell=p.part){
  const c=P.sheets[p.kind].parts[cell], r=c.rect.slice();
  if(p.rows){ r[1]=Math.max(r[1],Math.floor(p.rows[0])); r[3]=Math.min(r[3],Math.ceil(p.rows[1])); }
  return {rect:r, joint:p.piv||c.joint, rows:p.rows};
}
/* Đặt miếng sao cho tâm pixel trên sheet rơi đúng tâm pixel của khung (khớp lệch nửa pixel làm mép sinh pixel lẻ).
   fx/fy của khổ khung là số nguyên nên làm trên toạ độ quanh điểm chân là đủ. */
const snap=(v,j)=>Math.round(v-j)+j;   // ≤ ½ px: frameBox không cần biết, test "ô tô kín không chạm mép" canh chuyện đó
/* Khâu khớp (opt.jointBridge): mọi miếng làm tròn theo cùng phần lẻ với miếng gần gốc nhất (hông, không ghép hông thì ngực). Cả rối nhích nửa pixel thì
   mọi miếng đi cùng nhau, không miếng nào lệch ±1 px so với miếng kề như khi làm tròn riêng; mỗi miếng vẫn cách chỗ thật ≤ 1 px.
   1e-7: số lẻ đúng nửa pixel cộng dồn sai số thì cha và con vẫn làm tròn cùng phía. */
function rootAnchor(P,list){
  const rank=new Map(P.bones.map((b,i)=>[b.name,i]));     // miếng gần gốc nhất đang ghép: hông, bỏ hông thì ngực
  const root=list.filter(p=>rank.has(p.bone)).sort((a,b)=>rank.get(a.bone)-rank.get(b.bone))[0]; if(!root) return null;
  const [jx,jy]=source(P,root).joint;
  return {x:root.x, y:root.y, jx, jy, nx:Math.round(root.x-jx+1e-7), ny:Math.round(root.y-jy+1e-7)};
}
const snapRel=(v,j,r,rj,rn)=>rj+rn+Math.round(v-r-(j-rj)+1e-7)+(j-rj);
// các dải của một vạt dời theo cùng một độ làm tròn với bản lề: làm tròn riêng từng dải thì giữa hai dải có thể hở một hàng
const snapXY=(p,jx,jy,a)=>{
  if(p.sway){ const [x,y]=snapXY({x:p.x,y:p.sway.hy},jx,jy-p.sway.i*p.sway.seg,a); return [x,y+p.y-p.sway.hy]; }
  return a ? [snapRel(p.x,jx,a.x,a.jx,a.nx), snapRel(p.y,jy,a.y,a.jy,a.ny)] : [snap(p.x,jx), snap(p.y,jy)];
};
/* chỗ đặt từng miếng trong khung (X, Y) như bake làm tròn */
export function snapPlacements(P,list,box=frameBox(P),opt={}){
  const a=opt.jointBridge ? rootAnchor(P,list) : null;
  return list.map(p=>{ const [jx,jy]=source(P,p).joint, [x,y]=snapXY(p,jx,jy,a); return {...p, X:box.fx+x, Y:box.fy+y}; });
}
/* RotSprite (opt.rotSprite): lệch dưới SNAP_TURN so với góc vuông thì quay đúng góc vuông — gần thẳng là chỗ phóng ×8
   rồi xoay dễ sinh bậc thang xấu nhất; góc vuông thì cos / sin đúng tuyệt đối, miếng giữ nguyên như vẽ. */
const SNAP_TURN=6;
function turnOf(deg){
  const a=((deg%360)+360)%360, k=Math.round(a/90)*90;
  if(Math.abs(a-k)<SNAP_TURN){ const q=(k/90)%4; return {right:true, co:[1,0,-1,0][q], si:[0,1,0,-1][q]}; }
  return {right:false, co:Math.cos(deg*RAD), si:Math.sin(deg*RAD)};
}
/* tư thế đủ cả vạt áo ở thời điểm t của clip */
export const poseAt=(P,clip,t,opt={})=>({f:frameAt(clip,t,opt), flaps:flapPoints(P,clip,t,opt)});

/* ---------------- khổ khung xuất ---------------- */
/* Một khổ cho mọi clip, tính từ khung xương và ô của từng miếng (không phụ thuộc nét vẽ): đổi tranh
   không làm đổi khổ, game giữ nguyên điểm chân. +1 px mỗi phía cho viền. */
export function frameBox(P){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const clip of Object.values(P.clips)) for(let i=0;i<clip.frames.length;i++)
    for(const p of placements(P,keyPose(clip,i),flapPoints(P,clip,i/clip.fps))){
      const c=source(P,p), [jx,jy]=c.joint, co=Math.cos(p.turn*RAD), si=Math.sin(p.turn*RAD);
      for(const [cx,cy] of [[c.rect[0],c.rect[1]],[c.rect[2],c.rect[1]],[c.rect[0],c.rect[3]],[c.rect[2],c.rect[3]]]){
        const dx=cx-jx, dy=cy-jy, [X,Y]=p.sway ? flapPoint(p,cx,cy) : [p.x+dx*co-dy*si, p.y+dx*si+dy*co];
        if(X<x0)x0=X; if(X>x1)x1=X; if(Y<y0)y0=Y; if(Y>y1)y1=Y;
      }
    }
  const fx=1-Math.floor(x0), fy=1-Math.floor(y0);
  return {w:fx+Math.ceil(x1)+1, h:fy+Math.ceil(y1)+1, fx, fy};
}

/* ---------------- ghép hình ---------------- */
const solid=v=>(v>>>24)>0;
const darken=(v,k)=>rgba(Math.round((v&255)*k),Math.round(((v>>8)&255)*k),Math.round(((v>>16)&255)*k),v>>>24);
/* sheets: {head:{w,h,px}, body:{w,h,px}} (px Uint32 ABGR như ImageData; thiếu = không vẽ).
   opt.only: chỉ ghép một miếng (cả phía gần lẫn xa) · opt.fill: {head,body} sheet thay cho ô còn trống ·
   opt.hide: các miếng không vẽ (cả phía gần lẫn xa) · opt.noShade: các miếng không đổ bóng động · opt.outline=false: bỏ viền · opt.flaps: điểm vạt áo (flapPoints) — dùng bakeAt cho gọn. Ô vạt áo trống nghĩa là
   nhân vật không mặc áo dài, nên không lấy khối mẫu thay vào. Trả về {px, who}: who[i] = 1 + chỉ số miếng trong PARTS_OF(P) ở pixel đó. */
export function partsOf(P){ return [...Object.keys(P.sheets.head.parts),...Object.keys(P.sheets.body.parts)]; }
/* Không kẻ viền ngang chỗ tay nối vào người: nhóm tay gần bỏ pixel viền cách khớp vai gần ≤ SHOULDER_GAP px (tâm pixel
   tới khớp) mà nằm trên chỗ nhóm trước đã vẽ; nhóm ngực cũng vậy quanh khớp vai xa (tay xa vẽ trước ngực). */
const SHOULDER_GAP=4;
/* Viền đáy ngực không kẻ vạch tối ngang hông: bỏ pixel viền của nhóm ngực nằm trên phần thân dưới (hông, chân, vạt áo)
   hoặc trên viền của nhóm trước, ở mọi chỗ từ khớp eo trở xuống dọc xương ngực (u ≤ WAIST_ABOVE, u đo từ khớp eo về phía
   cổ) — đáy ngực vẽ dài (vạt trước áo) cũng vậy. Trên nền trống và trên tay phía xa, ngực vẫn có viền. */
const WAIST_ABOVE=2;
const LOWER_BODY=new Set(['pelvis','thigh','shin','foot','far_thigh','far_shin','far_foot','flap_left','flap_back','flap_right']);
/* Cổ chỉ có viền hai bên: trên là đầu, dưới là thân, không kẻ vạch ngang (anh, 2026-12-03). Đầu và thân không kẻ
   viền đè lên cổ (chỗ nối liền da). Mép dưới đầu chỗ chạm thân cũng không: bỏ pixel viền của nhóm đầu nằm trên ngực
   hay viền cũ, ở mọi chỗ từ gốc xương đầu trở xuống (u ≤ HEAD_BELOW, u đo từ gốc đầu về phía đỉnh). Cằm trên nền
   trống, vai trên nền trống vẫn có viền. */
const HEAD_BELOW=1;
export function bake(P,sheets,f,box,opt={}){
  const W=box.w, H=box.h, out=new Uint32Array(W*H), who=new Uint8Array(W*H), names=partsOf(P);
  const gpx=new Uint32Array(W*H), gwho=new Uint8Array(W*H), gsrc=new Uint8Array(W*H), gfold=new Uint8Array(W*H), empty=cellEmptiness(P,sheets);
  const marks=new Map(), markOf=(sh,kind)=>{ if(!marks.has(sh)) marks.set(sh,drawnMarks(P,sh,kind)); return marks.get(sh); };
  const boneMap=new Map(P.bones.map(b=>[b.name,b]));
  const pose=joints(P,f), list=placements(P,f,opt.flaps), hide=new Set(opt.hide||[]), noShade=new Set(opt.noShade||[]);
  const neckId=names.indexOf('neck')+1, chestId=names.indexOf('chest')+1;
  const noShadeIds=noShade.size ? new Set([...noShade].map(n=>names.indexOf(n)+1).filter(Boolean)) : null;
  const anchor=opt.jointBridge ? rootAnchor(P,list) : null;
  const needStylist=!!(opt.stylist || opt.rampFar || opt.dynamicLight || opt.contactAO || opt.selOut);
  const stylist=needStylist ? (opt.stylist || createPaletteStylist(opt.palette||[],opt.tokens||{},OUTLINE_HEX)) : null;
  const lightVec=Array.isArray(opt.dynamicLight) ? opt.dynamicLight : (opt.lightVec || [-1,-1]);
  const tone=opt.fold || (stylist ? v=>stylist.darker(v,1) : clothDarker), ridge=stylist ? v=>stylist.lighter(v,1) : v=>v;
  const foldStyle=opt.foldStyle||'both', pleats=new Map(), pleatOf=(sh,cell)=>{
    const k=pleats.get(sh)||pleats.set(sh,new Map()).get(sh);
    if(!k.has(cell)) k.set(cell,pleatInfo(sh,P.sheets.body.parts[cell])); return k.get(cell); };
  const farShade=opt.farTone || (opt.rampFar && stylist ? v=>stylist.darker(v,1) : v=>darken(v,FAR_SHADE));
  const flatMaps=new Map();
  const getFlat=(sh,kind)=>{
    if(!flatMaps.has(sh)) flatMaps.set(sh,eligibleFlatColors(P,sh,kind,stylist));
    return flatMaps.get(sh);
  };
  for(let g=0, k=0; g<P.draw_order.length; g++){
    gpx.fill(0); gwho.fill(0); gsrc.fill(0);
    let any=false, tuck=null;                      // tuck: mép trên của phần vạt thò ra từ dưới thân (toạ độ khung)
    const chain=new Map(), allowById=opt.dynamicLight ? new Map() : null;
    for(; k<list.length && list[k].g===g; k++){
      const p=list[k], farCell=p.far && !p.rows ? farCellOf(P,p.part) : null;
      let sh=sheets[p.kind], cell=p.part, dark=p.far;
      if(farCell && sh && !empty[farCell]){ cell=farCell; dark=false; }          // phía xa đã vẽ riêng
      else if((!sh || empty[p.part]) && opt.fill && !p.rows) sh=opt.fill[p.kind];
      // cell là ô thật sự được vẽ: chọn/ẩn ô xa thì luôn trúng chi phía xa, chọn ô gần chỉ trúng chi dùng nét ô gần
      if((opt.only && opt.only!==cell && opt.only!==farCell) || hide.has(cell) || (farCell && hide.has(farCell))) continue;
      if(!sh) continue;
      const c=source(P,p,cell), [x0,y0,x1,y1]=c.rect, [jx,jy]=c.joint, rows=c.rows;
      const bMeta=p.bone ? boneMap.get(p.bone) : null, par=bMeta?.parent ? chain.get(bMeta.parent) : null;
      const [snapX,snapY]=snapXY(p,jx,jy,anchor), X=box.fx+snapX, Y=box.fy+snapY;
      const {right,co,si}=opt.rotSprite ? turnOf(p.turn) : {right:false, co:Math.cos(p.turn*RAD), si:Math.sin(p.turn*RAD)};
      const useRot=!!opt.rotSprite && !p.sway && !right;
      const up=useRot ? upscaledCell(sh,c.rect) : null;
      const hasHair=!!(opt.hair && p.kind==='head' && p.part!=='head');
      const r=Math.hypot(Math.max(jx-x0,x1-jx),Math.max(jy-y0,y1-jy))+1+(p.sway ? 2*Math.max(...p.sway.xs.map(Math.abs)) : 0)+(hasHair ? 4 : 0);
      const id=names.indexOf(cell)+1, mk=markOf(sh,p.kind);
      if(allowById && !allowById.has(id)) allowById.set(id,noShade.has(cell)||(farCell && noShade.has(farCell)) ? new Set() : getFlat(sh,p.kind).get(cell)||new Set());
      if(p.sway && p.sway.i===0 && Number.isFinite(p.rows[0])) tuck=Y+(p.rows[0]-jy)*p.sway.vy/p.sway.seg;
      for(let oy=Math.max(0,Math.floor(Y-r)); oy<Math.min(H,Math.ceil(Y+r)); oy++)
        for(let ox=Math.max(0,Math.floor(X-r)); ox<Math.min(W,Math.ceil(X+r)); ox++){
          const dx=ox+0.5-X, dy=oy+0.5-Y;
          let sx, sy, v;
          if(p.sway){                                                          // vạt áo: dời ngược theo đường cong về ô trên sheet
            const t=dy/p.sway.vy;
            sx=Math.floor(jx+dx-swayX(p.sway.xs,p.sway.i+t)); sy=Math.floor(jy+t*p.sway.seg);
            if(sx<x0||sy<y0||sx>=x1||sy>=y1 || (rows && (sy+0.5<rows[0]||sy+0.5>rows[1]))) continue;
            v=sh.px[sy*sh.w+sx];
          }else if(useRot){
            let ux=jx+dx*co+dy*si, uy=jy-dx*si+dy*co;
            if(hasHair) [ux,uy]=sampleHairCoord(p.part,ux,uy,jx,jy,c.rect,opt.hair);
            if(ux<x0||uy<y0||ux>=x1||uy>=y1) continue;
            sx=Math.min(x1-1,Math.max(x0,Math.floor(ux))); sy=Math.min(y1-1,Math.max(y0,Math.floor(uy)));
            if(rows && (sy+0.5<rows[0]||sy+0.5>rows[1])) continue;
            v=sampleRotSprite(up,ux,uy);
          }else{
            let ux=jx+dx*co+dy*si, uy=jy-dx*si+dy*co;                          // quay ngược về ô trên sheet
            if(hasHair) [ux,uy]=sampleHairCoord(p.part,ux,uy,jx,jy,c.rect,opt.hair);
            sx=Math.floor(ux); sy=Math.floor(uy);
            if(sx<x0||sy<y0||sx>=x1||sy>=y1 || (rows && (sy+0.5<rows[0]||sy+0.5>rows[1]))) continue;
            v=sh.px[sy*sh.w+sx];
          }
          const o=oy*W+ox, m=mk[sy*sh.w+sx];
          if(!solid(v)){ if(!gpx[o]) gsrc[o]|=m&NOTCH; continue; }
          // nếp gấp của vạt: đậm thêm một tông. Vạt dẹt lại thì có hàng trên sheet bị nhảy qua: hàng nếp nằm giữa hàng này
          // và hàng kế dưới cũng tính, không thì nếp biến mất ở đúng khung vạt gập (sit, khung 2 với chân dài).
          let fold=0;
          if(p.sway && foldStyle==='rows'){ if(p.sway.folds.size){ const nx=Math.max(sy+1,Math.floor(jy+(dy+1)/p.sway.vy*p.sway.seg)); for(let r=sy;r<nx;r++) if(p.sway.folds.has(r)) fold=1; } }
          else if(p.sway && foldStyle!=='none'){ const info=pleatOf(sh,cell); if(info.cloth.has(v)) fold=pleatAt(info,p.sway,P.sheets.body.parts[cell].joint[1],sx,sy,foldStyle,lightVec[0]); }
          // dải dưới của vạt vẽ sau, chồng lên hàng cuối của dải trên khi vạt dẹt: không được xoá hàng nếp vừa tô
          if(p.sway && gfold[o]===id && !fold) continue;
          if(fold) gfold[o]=id;
          const c0=fold===1 ? tone(v) : fold===2 ? ridge(v) : v;
          gpx[o]=dark ? farShade(c0) : c0; gwho[o]=id; gsrc[o]=m; any=true;
        }
      if(p.bone && !p.sway){
        if(par && opt.jointBridge){
          const parMeta=boneMap.get(bMeta.parent), pa=(P.part_angle[nearOf(P,par.cell)]??90)*RAD;
          const ptx=par.c.joint[0]+Math.cos(pa)*parMeta.length, pty=par.c.joint[1]+Math.sin(pa)*parMeta.length;
          const rPar=paintedJointRadius(par.sh,par.c.rect,ptx,pty,P.part_angle[nearOf(P,par.cell)]??90,-1);
          const rCur=paintedJointRadius(sh,c.rect,jx,jy,P.part_angle[nearOf(P,cell)]??90,1);
          const rFillet=Math.min(rPar.r,rCur.r)*0.9;
          const col=rCur.color || rPar.color;
          const kx=(X+par.tipX)*0.5, ky=(Y+par.tipY)*0.5;
          if(fillJointBridge(gpx,gwho,W,H,kx,ky,rFillet,dark ? farShade(col) : col,id)) any=true;
        }
        const [bjx,bjy,btx,bty]=pose[p.bone];
        chain.set(p.bone,{sh,cell,c,X,Y,tipX:X+(btx-bjx),tipY:Y+(bty-bjy)});
      }
    }
    if(!any) continue;
    cleanTurn(gpx,gwho,gsrc,W,H);
    if(opt.dynamicLight && stylist){
      const isGroupFar=P.draw_order[g].every(e=>e.far);
      shadePoseGroup(gpx,gwho,gsrc,W,H,lightVec,stylist,allowById,isGroupFar);
    }
    const wj=P.draw_order[g].some(e=>e.part==='chest') && joints(P,f).chest;
    // vai gần: nhóm tay gần vẽ đè lên ngực · vai xa: nhóm ngực vẽ đè lên tay xa
    const sj=(P.draw_order[g].some(e=>e.bone==='near_upper_arm') && joints(P,f).near_upper_arm) || (wj && joints(P,f).far_upper_arm);
    const sx=sj && box.fx+sj[0], sy=sj && box.fy+sj[1];
    // chỏm vai gần: viền cánh tay trên nằm từ khớp vai trở lên (dọc xương, phía nào cũng vậy) không vẽ đè lên thân
    const ua=P.draw_order[g].some(e=>e.bone==='near_upper_arm') && names.indexOf('upper_arm')+1;
    const al=ua && Math.hypot(sj[2]-sj[0],sj[3]-sj[1]), ax=ua && (sj[2]-sj[0])/al, ay=ua && (sj[3]-sj[1])/al;
    const wx=wj && box.fx+wj[0], wy=wj && box.fy+wj[1], wl=wj && Math.hypot(wj[2]-wj[0],wj[3]-wj[1]);
    const ux=wj && (wj[2]-wj[0])/wl, uy=wj && (wj[3]-wj[1])/wl;           // hướng eo → cổ
    // Vệt chém / đấm tốc độ cao (pixel dither 50%): lót ngay dưới nhóm cánh tay tiền cảnh trước khi đóng dấu nhóm
    if(opt.smearPose && P.draw_order[g].some(e=>e.bone==='near_upper_arm') && !opt.only){
      const keep=new Set(['forearm','hand']);
      const hideRest=names.filter(nm=>!keep.has(nm));
      const trail=bake(P,sheets,opt.smearPose,box,{...opt,smearPose:null,smear:false,outline:false,dynamicLight:null,contactAO:false,hide:[...(opt.hide||[]),...hideRest]}).px;
      const trailTone=opt.smearTone || (stylist ? v=>stylist.lighter(v,1) : v=>v);
      for(let y=1;y<H-1;y++) for(let x=1;x<W-1;x++){
        const i=y*W+x;
        if(trail[i] && !gpx[i] && ((x+y)&1)===0) out[i]=trailTone(trail[i]);
      }
    }
    const lined=opt.contactAO && stylist && opt.outline!==false ? new Uint8Array(W*H) : null;   // pixel nhóm này kẻ viền
    const isNeck=neckId && P.draw_order[g].some(e=>e.part==='neck');
    const hj=P.draw_order[g].some(e=>e.part==='head') && pose.head, hl=hj && Math.hypot(hj[2]-hj[0],hj[3]-hj[1]);
    const hx=hj && box.fx+hj[0], hy=hj && box.fy+hj[1], hdx=hj && (hj[2]-hj[0])/hl, hdy=hj && (hj[3]-hj[1])/hl;
    if(opt.outline!==false) for(let y=0;y<H;y++) for(let x=0;x<W;x++){   // viền cả nhóm nằm dưới mọi màu của nhóm
      const i=y*W+x;
      if(gpx[i]) continue;
      // phần vạt thò ra từ dưới thân: mép trên của nó là chỗ vải chui xuống dưới thân, không phải mép vải — không viền
      if(tuck!==null && y+0.5<tuck) continue;
      // một miếng vẽ ở hai nhóm (mép trên của vạt nằm dưới thân, phần còn lại nằm trên): không kẻ viền giữa hai phần
      if(who[i] && ((x>0&&gwho[i-1]===who[i])||(x<W-1&&gwho[i+1]===who[i])||(y>0&&gwho[i-W]===who[i])||(y<H-1&&gwho[i+W]===who[i]))) continue;
      if(isNeck && !((x>0&&gpx[i-1])||(x<W-1&&gpx[i+1]))) continue;       // cổ: chỉ viền hai bên
      // mép dưới đầu: không viền đè lên cổ (ở đâu cũng vậy), lên thân / viền cũ thì từ gốc đầu trở xuống
      if(hj && neckId && who[i]===neckId) continue;
      // hở một hàng giữa đầu và cổ (cổ vẽ thấp): hàng đó lấy màu cổ ngay dưới thay vì kẻ viền, đầu nối liền cổ
      if(hj && neckId && y>0 && y<H-1 && who[i+W]===neckId && gpx[i-W]){ out[i]=out[i+W]; who[i]=neckId; continue; }
      if(hj && out[i] && (who[i]===0||who[i]===chestId) && (x+0.5-hx)*hdx+(y+0.5-hy)*hdy<=HEAD_BELOW) continue;
      if(wj && neckId && who[i]===neckId) continue;                          // thân: không viền đè lên cổ chỗ nối
      if(sj && out[i] && Math.hypot(x+0.5-sx,y+0.5-sy)<=SHOULDER_GAP) continue;
      if(ua && out[i] && (x+0.5-sx)*ax+(y+0.5-sy)*ay<=0
        && [x>0&&i-1,x<W-1&&i+1,y>0&&i-W,y<H-1&&i+W].every(k=>k===false || !gpx[k] || gwho[k]===ua)) continue;
      if(wj && out[i] && (who[i]===0 || LOWER_BODY.has(names[who[i]-1]))){
        const u=(x+0.5-wx)*ux+(y+0.5-wy)*uy;
        if(u<=WAIST_ABOVE) continue;
      }
      if((x>0&&gpx[i-1])||(x<W-1&&gpx[i+1])||(y>0&&gpx[i-W])||(y<H-1&&gpx[i+W])){
        out[i]=opt.selOut && stylist ? computeSelOutPixel(x,y,W,H,gpx,gwho,out,who,names,lightVec,stylist) : OUTLINE;
        who[i]=0; if(lined) lined[i]=1;
      }
    }
    // bóng tiếp xúc sau khi kẻ viền: rơi xuống pixel ngay ngoài viền thay vì bị viền vẽ đè
    if(opt.contactAO && stylist) applyContactAO(out,who,gpx,gwho,W,H,lightVec,stylist,lined,noShadeIds);
    for(let i=0;i<W*H;i++) if(gpx[i]){ out[i]=gpx[i]; who[i]=gwho[i]; }
  }
  return {px:out, who};
}
export function bakeAt(P,sheets,clip,t,box,opt={}){
  const f=frameAt(clip,t,opt), flaps=flapPoints(P,clip,t,opt);
  const hair=opt.hairPhysics ? computeHairSway(P,joints,(c,tt)=>frameAt(c,tt,opt),clip,t) : null;
  let smearPose=null;
  if(opt.smear){
    const dur=clip.frames.length/clip.fps;
    const tPrev=clip.loop ? (((t-0.035)%dur)+dur)%dur : Math.max(0,t-0.035);
    if(Math.abs(tPrev-t)>1e-4){
      const fPrev=frameAt(clip,tPrev,opt), j0=joints(P,f).near_hand, j1=joints(P,fPrev).near_hand;
      if(j0 && j1 && j0[2]>=6 && (j0[2]-j1[2])>=2.0 && Math.hypot(j0[2]-j1[2],j0[3]-j1[3])>=4.4) {
        // giữa t và tPrev trên vòng thời gian của clip: ở chỗ nối vòng tPrev nằm cuối clip, lấy trung bình cộng thì ra giữa clip
        const tMid=clip.loop ? (((t-0.0175)%dur)+dur)%dur : Math.max(0,t-0.0175);
        smearPose=frameAt(clip,tMid,opt);
      }
    }
  }
  return bake(P,sheets,f,box,{...opt,flaps,hair,smearPose});
}
/* Dấu của từng pixel trên sheet, xét trong ô của nó: TIP = pixel có ≤ 1 hàng xóm (mũi nhọn vẽ cố ý),
   DOT = chấm màu lẻ (bốn hàng xóm cùng một màu khác nó), NOTCH = khe 1 px (pixel trống có ≥ 3 hàng xóm). */
const TIP=1, DOT=2, NOTCH=4, LINE=8;   // LINE: pixel của nét thẳng 1 px (hai hàng xóm đối nhau, hai phía kia trống)
function drawnMarks(P,sh,kind){
  const m=new Uint8Array(sh.w*sh.h);
  for(const c of Object.values(P.sheets[kind].parts)){
    const [x0,y0,x1,y1]=c.rect, at=(x,y)=>(x<x0||y<y0||x>=x1||y>=y1) ? 0 : sh.px[y*sh.w+x];
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){
      const v=at(x,y), ns=[at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1)], n=ns.filter(solid).length;
      if(!solid(v)){ if(n>=3) m[y*sh.w+x]=NOTCH; continue; }
      if(n<=1) m[y*sh.w+x]|=TIP;
      if(n===2 && ((solid(ns[0])&&solid(ns[1])) || (solid(ns[2])&&solid(ns[3])))) m[y*sh.w+x]|=LINE;
      if(n===4 && ns.every(q=>q===ns[0]) && ns[0]!==v) m[y*sh.w+x]|=DOT;
    }
  }
  return m;
}
/* Dọn những gì phép quay sinh ra trong một nhóm (trước khi viền), giữ mọi thứ có sẵn trong bản vẽ:
   pixel ≤ 1 hàng xóm → xoá (trừ mũi nhọn vẽ cố ý); pixel bị bốn hàng xóm cùng một màu khác bao quanh → lấy màu đó
   (trừ chấm vẽ cố ý); ô trống có ≥ 3 hàng xóm → lấp bằng màu hàng xóm (trừ khe vẽ cố ý). Quyết định từ trạng thái
   trước khi dọn rồi mới áp. ponytail: một lượt là đủ; quay miếng 3-4 px vẫn lệch diện tích vài %, đó là giới hạn chấp nhận. */
function cleanTurn(px,who,src,W,H){
  const set=[];                                     // [pixel, lấy từ pixel nào | -1 = xoá]
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const i=y*W+x, on=[];
    if(x>0&&px[i-1]) on.push(i-1); if(x<W-1&&px[i+1]) on.push(i+1);
    if(y>0&&px[i-W]) on.push(i-W); if(y<H-1&&px[i+W]) on.push(i+W);
    if(px[i]){
      if(on.length<=1 && !(src[i]&(TIP|LINE))) set.push([i,-1]);
      else if(on.length===4 && !(src[i]&DOT) && px[on[0]]!==px[i] && on.every(j=>px[j]===px[on[0]])) set.push([i,on[0]]);
    } else if(on.length>=3 && !(src[i]&NOTCH)) set.push([i,on[0]]);
  }
  const from=set.map(([,j])=>j<0 ? [0,0] : [px[j],who[j]]);
  set.forEach(([i],k)=>{ [px[i],who[i]]=from[k]; });
}
/* ô nào chưa có pixel nào — để xem trước thay bằng khối mẫu */
function cellEmptiness(P,sheets){
  const out={};
  for(const kind of ['head','body']){
    const sh=sheets[kind];
    for(const [part,c] of Object.entries(P.sheets[kind].parts)){
      let has=false;
      if(sh) for(let y=c.rect[1];y<c.rect[3]&&!has;y++) for(let x=c.rect[0];x<c.rect[2];x++) if(solid(sh.px[y*sh.w+x])){ has=true; break; }
      out[part]=!has;
    }
  }
  return out;
}

/* ---------------- bố cục sheet cũ ---------------- */
/* Khổ sheet cũ → khổ mới, và ô nào dời đi bao nhiêu (nguyên pixel, giữ đúng chỗ nét so với khớp).
   Pixel ngoài các ô dời giữ nguyên chỗ. Thêm một dòng mỗi lần bên rig đổi bố cục mà muốn bản vẽ cũ đi theo.
   Bố cục chỉ dời ô thì thêm được; đổi cả tỉ lệ (như khung chibi) thì không: nét vẽ cho tỉ lệ khác, phải vẽ lại.
   (Dòng Thân 69×112 → 76×112 của bản vạt áo rộng đã bỏ khi đổi sang khung chibi.)
   Mỗi ô: [ô cũ, dx, dy, ô mới] — pixel dời ra ngoài ô mới thì bỏ (chốt an toàn; các dòng hiện tại đều vừa trọn).
   ponytail: mỗi khổ cũ một dòng thẳng tới khổ hiện tại; khổ cũ hơn nữa thì báo vẽ lại. */
export const OLD_LAYOUTS=[                  // mọi khổ Thân cũ còn dời được, mỗi khổ một dòng thẳng tới khổ hiện tại (94×121)
  {kind:'body', from:[76,103], to:[94,121], move:[   // 76x103
    [[4,1,14,17],11,3,[2,1,30,29]],   // upper_arm
    [[4,18,13,33],11,15,[2,30,30,56]],   // forearm
    [[4,34,14,44],-1,47,[2,80,14,92]],   // hand
    [[16,1,27,18],-12,57,[3,57,16,79]],   // thigh
    [[16,19,26,35],2,39,[17,57,29,78]],   // shin
    [[15,36,28,44],1,45,[15,80,30,90]],   // foot
    [[34,1,43,15],5,1,[38,1,49,18]],   // neck
    [[29,16,47,61],6,5,[31,18,57,70]],   // chest
    [[32,62,45,79],5,10,[36,71,51,90]],   // pelvis
    [[49,1,60,18],24,57,[72,57,85,79]],   // far_thigh
    [[50,19,60,35],10,39,[59,57,71,78]],   // far_shin
    [[48,36,61,44],11,45,[58,80,73,90]],   // far_foot
    [[62,1,72,17],0,3,[58,1,86,29]],   // far_upper_arm
    [[62,18,71,33],0,15,[58,30,86,56]],   // far_forearm
    [[62,34,72,44],13,47,[74,80,86,92]],   // far_hand
    [[1,80,25,102],14,14,[1,94,33,120]],   // flap_left
    [[26,80,50,102],9,14,[34,94,60,120]],   // flap_back
    [[51,80,75,102],4,14,[64,94,93,120]],   // flap_right
  ]},
  {kind:'body', from:[82,109], to:[94,121], move:[   // 82x109
    [[2,1,14,19],12,2,[2,1,30,29]],   // upper_arm
    [[2,20,13,37],12,12,[2,30,30,56]],   // forearm
    [[2,38,14,50],0,42,[2,80,14,92]],   // hand
    [[16,1,29,20],-13,56,[3,57,16,79]],   // thigh
    [[16,21,28,39],1,36,[17,57,29,78]],   // shin
    [[15,40,30,50],0,40,[15,80,30,90]],   // foot
    [[36,1,47,17],2,0,[38,1,49,18]],   // neck
    [[31,18,51,65],3,2,[31,18,57,70]],   // chest
    [[34,66,49,85],2,5,[36,71,51,90]],   // pelvis
    [[53,1,66,20],19,56,[72,57,85,79]],   // far_thigh
    [[54,21,66,39],5,36,[59,57,71,78]],   // far_shin
    [[52,40,67,50],6,40,[58,80,73,90]],   // far_foot
    [[68,1,80,19],-7,2,[58,1,86,29]],   // far_upper_arm
    [[68,20,79,37],-7,12,[58,30,86,56]],   // far_forearm
    [[68,38,80,50],6,42,[74,80,86,92]],   // far_hand
    [[1,86,27,108],9,8,[1,94,33,120]],   // flap_left
    [[28,86,54,108],6,8,[34,94,60,120]],   // flap_back
    [[55,86,81,108],3,8,[64,94,93,120]],   // flap_right
  ]},
  {kind:'body', from:[88,109], to:[94,121], move:[   // 88x109: ô tay rộng hết bề ngang mỗi bên, ngực nới; đùi + cẳng chân, bàn tay + bàn chân thành hai hàng; vạt trượt ra ngoài
    [[2,1,14,19],12,2,[2,1,30,29]],   // upper_arm
    [[2,20,13,37],12,12,[2,30,30,56]],   // forearm
    [[2,38,14,50],0,42,[2,80,14,92]],   // hand
    [[16,1,29,20],-13,56,[3,57,16,79]],   // thigh
    [[16,21,28,39],1,36,[17,57,29,78]],   // shin
    [[15,40,30,50],0,40,[15,80,30,90]],   // foot
    [[36,1,47,17],2,0,[38,1,49,18]],   // neck
    [[31,18,51,65],3,2,[31,18,57,70]],   // chest
    [[34,66,49,85],2,5,[36,71,51,90]],   // pelvis
    [[53,1,66,20],19,56,[72,57,85,79]],   // far_thigh
    [[54,21,66,39],5,36,[59,57,71,78]],   // far_shin
    [[52,40,67,50],6,40,[58,80,73,90]],   // far_foot
    [[68,1,80,19],-7,2,[58,1,86,29]],   // far_upper_arm
    [[68,20,79,37],-7,12,[58,30,86,56]],   // far_forearm
    [[68,38,80,50],6,42,[74,80,86,92]],   // far_hand
    [[1,86,30,108],9,8,[1,94,33,120]],   // flap_left
    [[31,86,57,108],3,8,[34,94,60,120]],   // flap_back
    [[58,86,87,108],-3,8,[64,94,93,120]],   // flap_right
  ]},
  {kind:'body', from:[88,113], to:[94,121], move:[   // 88x113: bản xếp thử ngày 2026-11-29 (ô tay 19 / 17 px)
    [[6,1,25,29],5,0,[2,1,30,29]],   // upper_arm
    [[7,30,24,56],4,0,[2,30,30,56]],   // forearm
    [[2,77,14,89],0,3,[2,80,14,92]],   // hand
    [[3,57,16,76],0,0,[3,57,16,79]],   // thigh
    [[17,57,29,75],0,0,[17,57,29,78]],   // shin
    [[15,77,30,87],0,3,[15,80,30,90]],   // foot
    [[38,1,49,17],0,0,[38,1,49,18]],   // neck
    [[31,18,57,69],0,0,[31,18,57,70]],   // chest
    [[36,70,51,89],0,1,[36,71,51,90]],   // pelvis
    [[72,57,85,76],0,0,[72,57,85,79]],   // far_thigh
    [[59,57,71,75],0,0,[59,57,71,78]],   // far_shin
    [[58,77,73,87],0,3,[58,80,73,90]],   // far_foot
    [[62,1,81,29],-4,0,[58,1,86,29]],   // far_upper_arm
    [[63,30,80,56],-5,0,[58,30,86,56]],   // far_forearm
    [[74,77,86,89],0,3,[74,80,86,92]],   // far_hand
    [[1,90,30,112],0,4,[1,94,33,120]],   // flap_left
    [[31,90,57,112],3,4,[34,94,60,120]],   // flap_back
    [[58,90,87,112],6,4,[64,94,93,120]],   // flap_right
  ]},
  {kind:'body', from:[88,114], to:[94,121], move:[   // 88x114
    [[2,1,30,29],0,0,[2,1,30,29]],   // upper_arm
    [[2,30,30,56],0,0,[2,30,30,56]],   // forearm
    [[2,77,14,89],0,3,[2,80,14,92]],   // hand
    [[3,57,16,76],0,0,[3,57,16,79]],   // thigh
    [[17,57,29,75],0,0,[17,57,29,78]],   // shin
    [[15,77,30,87],0,3,[15,80,30,90]],   // foot
    [[38,1,49,17],0,0,[38,1,49,18]],   // neck
    [[31,18,57,70],0,0,[31,18,57,70]],   // chest
    [[36,71,51,90],0,0,[36,71,51,90]],   // pelvis
    [[72,57,85,76],0,0,[72,57,85,79]],   // far_thigh
    [[59,57,71,75],0,0,[59,57,71,78]],   // far_shin
    [[58,77,73,87],0,3,[58,80,73,90]],   // far_foot
    [[58,1,86,29],0,0,[58,1,86,29]],   // far_upper_arm
    [[58,30,86,56],0,0,[58,30,86,56]],   // far_forearm
    [[74,77,86,89],0,3,[74,80,86,92]],   // far_hand
    [[1,91,30,113],0,3,[1,94,33,120]],   // flap_left
    [[31,91,57,113],3,3,[34,94,60,120]],   // flap_back
    [[58,91,87,113],6,3,[64,94,93,120]],   // flap_right
  ]},
  {kind:'body', from:[88,121], to:[94,121], move:[   // 88x121
    [[2,1,30,29],0,0,[2,1,30,29]],   // upper_arm
    [[2,30,30,56],0,0,[2,30,30,56]],   // forearm
    [[2,80,14,92],0,0,[2,80,14,92]],   // hand
    [[3,57,16,79],0,0,[3,57,16,79]],   // thigh
    [[17,57,29,78],0,0,[17,57,29,78]],   // shin
    [[15,80,30,90],0,0,[15,80,30,90]],   // foot
    [[38,1,49,17],0,0,[38,1,49,18]],   // neck
    [[31,18,57,70],0,0,[31,18,57,70]],   // chest
    [[36,71,51,90],0,0,[36,71,51,90]],   // pelvis
    [[72,57,85,79],0,0,[72,57,85,79]],   // far_thigh
    [[59,57,71,78],0,0,[59,57,71,78]],   // far_shin
    [[58,80,73,90],0,0,[58,80,73,90]],   // far_foot
    [[58,1,86,29],0,0,[58,1,86,29]],   // far_upper_arm
    [[58,30,86,56],0,0,[58,30,86,56]],   // far_forearm
    [[74,80,86,92],0,0,[74,80,86,92]],   // far_hand
    [[1,94,30,120],0,0,[1,94,33,120]],   // flap_left
    [[31,94,57,120],3,0,[34,94,60,120]],   // flap_back
    [[58,94,87,120],6,0,[64,94,93,120]],   // flap_right
  ]},
];
export const oldLayout=(kind,w,h)=>OLD_LAYOUTS.find(l=>l.kind===kind && l.from[0]===w && l.from[1]===h)||null;
/* một mảng pixel theo bố cục cũ → mảng theo bố cục mới (đổi khổ rồi dời ô) */
export function upgradeLayer(L,px){
  const [w,h]=L.from, [W,H]=L.to, out=new Uint32Array(W*H);
  const moved=(x,y)=>L.move.some(([r])=>x>=r[0]&&y>=r[1]&&x<r[2]&&y<r[3]);
  for(let y=0;y<Math.min(h,H);y++) for(let x=0;x<Math.min(w,W);x++) if(!moved(x,y)) out[y*W+x]=px[y*w+x];
  for(const [r,dx,dy,to=[0,0,W,H]] of L.move) for(let y=r[1];y<r[3];y++) for(let x=r[0];x<r[2];x++){
    const v=px[y*w+x], X=x+dx, Y=y+dy;
    if(v && X>=to[0]&&Y>=to[1]&&X<to[2]&&Y<to[3]) out[Y*W+X]=v;
  }
  return out;
}

/* ---------------- khối mẫu (blockout) ---------------- */
export const BLOCK_COLORS={skin:hexToInt('#f3bfa2'), cloth:hexToInt('#806f95')};
/* các viên nhộng của từng miếng, vẽ thành pixel trên sheet — làm lớp mờ hướng dẫn và làm "bóng ma" trên rối.
   Ô xa mặc định để trống: khối mẫu này còn dùng thay ô chưa vẽ trên rối, mà ô xa trống nghĩa là "dùng nét phía gần
   tối đi". opt.far=true (lớp mờ hướng dẫn trên sheet) thì ô xa cũng có dáng mẫu, tối hơn một bậc như phía xa. */
export function blockoutSheet(P,kind,{far=false}={}){
  const S=P.sheets[kind], [w,h]=S.size, px=new Uint32Array(w*h);
  for(const [part,c] of Object.entries(S.parts)){
    const isFar=isFarCell(P,part);
    if(isFar && !far) continue;
    const caps=P.shapes[part]?.length ? P.shapes[part] : [];
    for(const [ax,ay,bx,by,ra,rb,mat] of caps){
      const Ax=c.joint[0]+ax, Ay=c.joint[1]+ay, Bx=c.joint[0]+bx, By=c.joint[1]+by;
      const vx=Bx-Ax, vy=By-Ay, L2=vx*vx+vy*vy||1;
      for(let y=c.rect[1];y<c.rect[3];y++) for(let x=c.rect[0];x<c.rect[2];x++){
        const t=Math.max(0,Math.min(1,((x+0.5-Ax)*vx+(y+0.5-Ay)*vy)/L2));
        const d=Math.hypot(x+0.5-Ax-vx*t,y+0.5-Ay-vy*t);
        if(d<=ra+(rb-ra)*t){ const v=BLOCK_COLORS[mat]||BLOCK_COLORS.cloth; px[y*w+x]=isFar ? darken(v,FAR_SHADE) : v; }
      }
    }
  }
  return {w,h,px};
}

/* ---------------- hướng dẫn trên sheet ---------------- */
/* miếng có được ghép lên rối không (ô xa theo ô gần của nó) — ô Hông còn trên sheet nhưng không ghép: ngực mọc thẳng từ hông */
export const isDrawn=(P,part)=>P.draw_order.some(g=>g.some(e=>e.part===nearOf(P,part)));
export function cellAt(P,kind,x,y){
  for(const [part,c] of Object.entries(P.sheets[kind].parts))
    if(x>=c.rect[0]&&y>=c.rect[1]&&x<c.rect[2]&&y<c.rect[3]) return part;
  return null;
}
const KIDS={chest:['head','near_upper_arm','far_upper_arm'], pelvis:['chest','near_thigh','far_thigh']};
/* chỗ miếng kế tiếp gắn vào (so với khớp của miếng), như dấu xanh của sheet_guide.png */
export function attachPoints(P,part){
  const bone=n=>P.bones.find(b=>b.name===n);
  part=nearOf(P,part);
  if(isFlap(P,part)){ const seg=P.flaps.rest_length/3; return [[0,seg],[0,2*seg]]; }   // hai khớp gập của vạt
  if(KIDS[part]) return KIDS[part].map(k=>bone(k).pos.slice());
  const b=bone('near_'+part);
  if(!b || part==='hand' || part==='foot') return [];
  const a=P.part_angle[part]*RAD;
  return [[Math.cos(a)*b.length, Math.sin(a)*b.length]];
}
/* tâm sọ so với khớp đầu: tâm của viên nhộng "head" */
export const skullCentre=P=>[P.shapes.head[0][0],P.shapes.head[0][1]];
/* vùng nên vẽ của từng ô gắn trên đầu, tính từ tâm sọ — số gốc (pixel nguồn) trong tools/character.py, ×64/1058 */
const ZK=64/1058;
export const SLOT_ZONES=Object.fromEntries(Object.entries({
  hair_back:[-300,-250,40,330], hair_front:[-260,-300,250,10], accessory:[-200,-340,220,-120]
}).map(([k,v])=>[k,v.map(n=>Math.round(n*ZK*100)/100)]));

/* ---------------- đổ bóng gợi ý ---------------- */
export const LIGHTS={'↖':[-1,-1],'↑':[0,-1],'↗':[1,-1],'←':[-1,0],'→':[1,0],'↙':[-1,1],'↓':[0,1],'↘':[1,1]};
const lum=v=>0.299*(v&255)+0.587*((v>>8)&255)+0.114*((v>>16)&255);
const dist2=(a,b)=>{ const dr=(a&255)-(b&255), dg=((a>>8)&255)-((b>>8)&255), db=((a>>16)&255)-((b>>16)&255); return 2*dr*dr+4*dg*dg+3*db*db; };
/* màu nền hay gặp nhất trong ô */
export function baseColour(px,w,rect){
  const n=new Map();
  for(let y=rect[1];y<rect[3];y++) for(let x=rect[0];x<rect[2];x++){ const v=px[y*w+x]; if(solid(v)) n.set(v,(n.get(v)||0)+1); }
  let best=0, bn=0; n.forEach((c,v)=>{ if(c>bn){ bn=c; best=v; } });
  return best;
}
/* dải 3 bậc cho một màu: bậc kề trong nhóm màu của bảng (nhóm xếp tối → sáng), không có thì sinh
   dải lệch tông rồi bắt về màu gần nhất của bảng (bắt trùng màu nền thì giữ màu sinh ra). */
export function shadeRamp(base,palette,tokens={},mat){
  const hex=intToHex(base), a=base>>>24;
  const g=groupColors(palette,tokens).find(g=>g.group!=='Khác' && g.colors.includes(hex));
  const i=g ? g.colors.indexOf(hex) : -1;
  const gen=buildRamp(hex,5,20,mat);
  const snap=(h,darker)=>{
    const raw=hexToInt(h,a);
    let best=raw, bd=Infinity;
    for(const p of palette){
      const v=hexToInt(p,a);
      if(v===base || (darker ? lum(v)>=lum(base) : lum(v)<=lum(base))) continue;
      const d=dist2(v,raw); if(d<bd){ bd=d; best=v; }
    }
    return bd<2400 ? best : raw;          // quá xa mọi màu trong bảng thì dùng màu sinh ra
  };
  return {
    shadow: i>0 ? hexToInt(g.colors[i-1],a) : snap(gen[1],true),
    base,
    light: g && i<g.colors.length-1 ? hexToInt(g.colors[i+1],a) : snap(gen[3],false)
  };
}
/* Gợi ý sáng tối trong hình bóng của một ô: pixel cách mép phía khuất ánh sáng ≤ ~1/3 bề dày thành
   bóng, viền 1 px phía hướng ánh sáng thành chỗ sáng. Chỉ đổi pixel mang màu nền — chi tiết khác giữ nguyên.
   ponytail: bước theo một hướng cố định trên sheet, không theo góc miếng khi chạy clip — đủ làm điểm khởi đầu. */
export function shadeCell(px,w,rect,light,ramp){
  const [x0,y0,x1,y1]=rect, [lx,ly]=light, out=px.slice();
  const on=(x,y)=>x>=x0&&y>=y0&&x<x1&&y<y1&&solid(px[y*w+x]);
  const run=(x,y,dx,dy)=>{ let n=0; do{ x+=dx; y+=dy; n++; }while(on(x,y)); return n; };
  let n=0;
  for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){
    if(px[y*w+x]!==ramp.base) continue;
    const away=run(x,y,-lx,-ly), toward=run(x,y,lx,ly), T=away+toward-1;
    if(away<=Math.max(1,Math.round(T*0.34))){ out[y*w+x]=ramp.shadow; n++; }
    else if(toward===1 && T>=4){ out[y*w+x]=ramp.light; n++; }
  }
  return {px:out, changed:n};
}

/* ---------------- soi miếng ---------------- */
const JOINT_CHECK=['chest','pelvis','upper_arm','forearm','hand','thigh','shin','foot'];
/* [['ok'|'warn', html]] cho một sheet: pixel ngoài ô, khớp trống, nhiều màu, màu ngoài bảng, viền vẽ tay */
export function lintSheet(P,kind,px,palette){
  const S=P.sheets[kind], [w,h]=S.size, rows=[], ok=t=>rows.push(['ok',t]), warn=t=>rows.push(['warn',t]);
  let outside=0, total=0;
  const used=new Set();
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const v=px[y*w+x]; if(!solid(v)) continue;
    total++; used.add(v&0xffffff);
    if(!cellAt(P,kind,x,y)) outside++;
  }
  if(!total){ rows.push(['ok','Sheet '+SHEET_VI[kind]+' còn trống — chọn một miếng rồi vẽ vào ô của nó.']); return rows; }
  if(outside) warn('<b>'+outside+' pixel</b> nằm ngoài mọi ô — rối không dùng tới, xoá đi cho gọn.');
  else ok('Mọi pixel đều nằm trong ô của một miếng.');
  const gaps=[], dark=[], many=[];
  for(const [part,c] of Object.entries(S.parts)){
    const [x0,y0,x1,y1]=c.rect, cols=new Set();
    let has=false, edgeDark=0;
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){
      const v=px[y*w+x]; if(!solid(v)) continue;
      has=true; cols.add(v&0xffffff);
      const edge=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{ const X=x+dx, Y=y+dy; return X<x0||Y<y0||X>=x1||Y>=y1||!solid(px[Y*w+X]); });
      if(edge && lum(v)<48) edgeDark++;
    }
    if(!has) continue;
    if(cols.size>6) many.push(PART_VI[part]+' ('+cols.size+')');
    if(edgeDark>=3) dark.push(PART_VI[part]);
    if(JOINT_CHECK.includes(nearOf(P,part)) && isDrawn(P,part)){
      const [jx,jy]=c.joint;
      let near=false;
      for(let y=Math.floor(jy-1.5);y<=Math.ceil(jy+1.5)&&!near;y++) for(let x=Math.floor(jx-1.5);x<=Math.ceil(jx+1.5);x++)
        if(x>=x0&&y>=y0&&x<x1&&y<y1&&Math.hypot(x+0.5-jx,y+0.5-jy)<=2 && solid(px[y*w+x])){ near=true; break; }
      if(!near) gaps.push(PART_VI[part]);
    }
  }
  if(gaps.length) warn('<b>Khớp trống</b> ở '+gaps.join(', ')+' — chỗ chấm đỏ chưa có màu, gập khớp sẽ hở một khe.');
  else ok('Khớp của mọi miếng đã vẽ đều có màu.');
  if(used.size>16) warn('Cả sheet dùng <b>'+used.size+' màu</b> — miếng phẳng chỉ cần 2–4 màu mỗi miếng.');
  if(many.length) warn('Miếng nhiều màu: '+many.join(', ')+'. Vẽ phẳng, để bóng cho bước Đổ bóng.');
  if(used.size<=16 && !many.length) ok('Số màu gọn: '+used.size+' màu.');
  const pal=new Set(palette.map(h=>h.toLowerCase()));
  const off=[...used].filter(v=>!pal.has(intToHex(v)));
  if(off.length) warn('<b>'+off.length+' màu</b> nằm ngoài bảng màu đang chọn: '+off.slice(0,6).map(v=>
    '<i style="display:inline-block;width:11px;height:11px;border:1px solid var(--line);background:'+intToHex(v)+'"></i>').join(' ')+(off.length>6?' …':''));
  else ok('Mọi màu đều nằm trong bảng màu đang chọn.');
  if(dark.length) warn('Có vẻ đã <b>vẽ viền tay</b> ở '+dark.join(', ')+' — không cần: máy tự thêm viền 1 px '+OUTLINE_HEX+' sau khi ghép.');
  return rows;
}

/* ---------------- xuất ---------------- */
export const sheetFileName=(clip,box,n)=>clip+'_'+box.w+'x'+box.h+'_'+n+'f.png';
/* mọi clip, mỗi clip một hàng khung khoá: [{clip, n, fps, loop, w, h, px}] */
/* opt.outline=false: không thêm viền máy (người vẽ tự vẽ viền vào miếng) */
export function bakeClips(P,sheets,box=frameBox(P),opt={}){
  const sub=Math.max(1,Math.round(opt.subframes||1));
  const passOpts={...opt};
  if(sub>1 && passOpts.smooth===undefined) passOpts.smooth=true;
  return Object.entries(P.clips).map(([name,clip])=>{
    const n=clip.frames.length*sub, fps=clip.fps*sub, W=box.w*n, px=new Uint32Array(W*box.h);
    for(let i=0;i<n;i++){
      const f=bakeAt(P,sheets,clip,i/fps,box,passOpts).px;
      for(let y=0;y<box.h;y++) px.set(f.subarray(y*box.w,(y+1)*box.w), y*W+i*box.w);
    }
    return {clip:name, n, fps, sub, loop:!!clip.loop, w:W, h:box.h, px, file:sheetFileName(name,box,n)};
  });
}
export function bakeManifest(P,box,baked,names={},opt={}){
  return {format:'genesis.puppet.bake.v1', source:P.format, head:names.head||null, body:names.body||null,
    frame:{w:box.w,h:box.h}, feet:{x:box.fx,y:box.fy}, height:P.height,
    outline:opt.outline===false ? null : (opt.selOut ? 'selective' : OUTLINE_HEX),
    // subframes: mỗi khung khoá của rig ứng với bấy nhiêu khung trong file. Mốc của game (takeoff, peak…) đánh theo khung
    // khoá: bên đọc nhân chỉ số mốc với số này. 1 = đúng số khung của rig (bộ đóng gói game hiện chỉ nhận trường hợp này).
    subframes:baked[0]?.sub||1,
    note:'feet: điểm chân trong khung (pixel, gốc trên-trái, y là mặt đất). Mỗi file một clip, một hàng khung.',
    clips:Object.fromEntries(baked.map(b=>[b.clip,{file:b.file,frames:b.n,fps:b.fps,loop:b.loop}]))};
}

/* ---------------- chép phía gần sang ô xa ----------------
   Chép nét ô gần vào ô xa (cùng khổ, cùng chỗ khớp) và tối đi một bậc: bậc tối kề trong nhóm màu của bảng
   nếu màu đó nằm trong một nhóm, không thì nhân FAR_SHADE. src: sheet nhìn thấy (các lớp đang hiện),
   dst: dữ liệu lớp sẽ ghi. Ô xa bị thay hẳn. Trả về {px (bản chép của dst), n: số pixel chép}. */
export function copyNearToFar(P,src,dst,w,far,palette,tokens={}){
  const S=P.sheets.body.parts, a=S[nearOf(P,far)], b=S[far], out=dst.slice();
  // dời theo khớp, không theo góc ô: ô gần và ô xa cùng cỡ nhưng khớp lệch về hai phía ngược nhau (đều về phía thân)
  const dx=Math.round(b.joint[0]-a.joint[0]), dy=Math.round(b.joint[1]-a.joint[1]);
  const groups=groupColors(palette,tokens).filter(g=>g.group!=='Khác'), memo=new Map();
  const darker=v=>{
    if(memo.has(v)) return memo.get(v);
    const hex=intToHex(v), g=groups.find(g=>g.colors.includes(hex)), i=g ? g.colors.indexOf(hex) : -1;
    const r=i>0 ? hexToInt(g.colors[i-1],v>>>24) : darken(v,FAR_SHADE);
    memo.set(v,r); return r;
  };
  for(let y=b.rect[1];y<b.rect[3];y++) for(let x=b.rect[0];x<b.rect[2];x++) out[y*w+x]=0;
  let n=0;
  for(let y=a.rect[1];y<a.rect[3];y++) for(let x=a.rect[0];x<a.rect[2];x++){
    const v=src[y*w+x]; if(!solid(v)) continue;
    const X=x+dx, Y=y+dy;
    if(X<b.rect[0]||Y<b.rect[1]||X>=b.rect[2]||Y>=b.rect[3]) continue;     // nét vượt phía ngoài của ô gần không có chỗ ở ô xa
    out[Y*w+X]=darker(v); n++;
  }
  return {px:out, n};
}
