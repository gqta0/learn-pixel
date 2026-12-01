/* Chỉnh dáng bằng tay: sửa từng khung khoá của một động tác ngay trên rối, không đụng data/puppet.json.
   Mỗi chỗ sửa là một "ghi đè" — chỉ những kênh đã đổi của khung đó (góc xương, _move) — chồng lên dữ liệu gốc
   lúc dùng. File dáng (lo-pixel.poses.v1) mang các ghi đè đó sang project character-animation, nơi
   tools/make_clips.py áp lại sau khi sinh động tác, nên làm mới puppet.json không xoá mất chỗ đã sửa.
   Thuần tính toán — không DOM — để kiểm thử được bằng Node. Đơn vị như puppet.js: pixel game, độ, y xuống. */
import { joints } from './puppet.js';

const RAD=Math.PI/180;
export const POSES_SCHEMA='lo-pixel.poses.v1';
const boneOf=(P,name)=>P.bones.find(b=>b.name===name);
/* góc quay thế giới của một xương: tổng góc khung của nó và mọi xương cha */
export function worldRot(P,f,bone){
  let r=0;
  for(let b=boneOf(P,bone); b; b=boneOf(P,b.parent)) r+=f[b.name]||0;
  return r;
}
/* giữ góc mới trong ±180° quanh góc cũ: frameAt nội suy thẳng trên số, một góc bị quấn vòng sẽ làm tay chân
   (và vạt áo, vốn lấy mẫu giữa hai khung khoá) quay ngược một vòng */
export const unwrap=(v,near)=>near+(((v-near+180)%360)+360)%360-180;
const round2=v=>Math.round(v*100)/100;

/* ---------------- các phép sửa một khung (trả về khung mới, không sửa khung cũ) ---------------- */
/* quay xương quanh khớp của nó để điểm `from` đi về phía `to`; xương con quay theo */
export function turn(P,f,bone,from,to){
  const [jx,jy]=joints(P,f)[bone];
  const d=(Math.atan2(to[1]-jy,to[0]-jx)-Math.atan2(from[1]-jy,from[0]-jx))/RAD;
  return {...f,[bone]:round2(unwrap((f[bone]||0)+d,f[bone]||0))};
}
/* với hai xương (bắp + cẳng): đưa khớp cuối (cổ tay, cổ chân) tới `target`, giữ phía gập hiện có của khuỷu / gối;
   quá tầm thì duỗi thẳng về phía đó. Xương con của cẳng (bàn tay, bàn chân) giữ nguyên hướng thế giới */
export function reach(P,f,upper,lower,end,target){
  // khớp thật của ba xương (khớp con không nhất thiết nằm đúng mút xương cha), nên sửa bằng độ lệch góc
  const J=joints(P,f), [ax,ay]=J[upper], [bx,by]=J[lower], [cx,cy]=J[end];
  const l1=Math.hypot(bx-ax,by-ay), l2=Math.hypot(cx-bx,cy-by);
  const side=Math.sign((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))||1;        // khuỷu đang nằm bên nào của đường vai → cổ tay
  const dx=target[0]-ax, dy=target[1]-ay;
  const d=Math.min(Math.max(Math.hypot(dx,dy),Math.abs(l1-l2)+0.01),l1+l2-0.01);
  const base=Math.atan2(dy,dx), a1=base-side*Math.acos((l1*l1+d*d-l2*l2)/(2*l1*d));
  const kx=ax+Math.cos(a1)*l1, ky=ay+Math.sin(a1)*l1;
  const a2=Math.atan2(ay+Math.sin(base)*d-ky, ax+Math.cos(base)*d-kx);
  const d1=(a1-Math.atan2(by-ay,bx-ax))/RAD, d2=(a2-Math.atan2(cy-by,cx-bx))/RAD;
  const keep=worldRot(P,f,end), out={...f};
  out[upper]=round2(unwrap((f[upper]||0)+d1, f[upper]||0));
  out[lower]=round2(unwrap((f[lower]||0)+d2-d1, f[lower]||0));
  out[end]=round2(unwrap(keep-worldRot(P,out,lower), f[end]||0));
  return out;
}
/* Các chi: [bắp, cẳng, bàn] */
export const LIMBS=[['near_upper_arm','near_forearm','near_hand'],['far_upper_arm','far_forearm','far_hand'],
  ['near_thigh','near_shin','near_foot'],['far_thigh','far_shin','far_foot']];
const LEGS=LIMBS.slice(2);
/* hai cổ chân của một khung: chỗ ghim cho moveHips / leanHips */
export const ankles=(P,f)=>{ const J=joints(P,f); return LEGS.map(([,,foot])=>[J[foot][0],J[foot][1]]); };
const pinFeet=(P,f,pins)=>LEGS.reduce((g,[u,l,foot],i)=>reach(P,g,u,l,foot,pins[i]),f);
/* dời hông (dx, dy). pin: hai cổ chân ở lại chỗ cũ (gối gập theo) — hạ người, đẩy hông mà chân không trượt.
   pins: chỗ ghim (ankles() lúc bắt đầu kéo). Chân đứng thẳng gần như hết tầm, nên ghim theo khung liền trước thì mỗi
   lần chân với không tới sẽ lệch đi một chút và không bao giờ về lại; ghim theo lúc bắt đầu thì kéo ngược lại là về */
export function moveHips(P,f,dx,dy,pin=true,pins=null){
  const at=pins||ankles(P,f), m=f._move||[0,0];
  const out={...f,_move:[Math.round((m[0]+dx)*1000)/1000,Math.round((m[1]+dy)*1000)/1000]};
  return pin ? pinFeet(P,out,at) : out;
}
/* nghiêng thân quanh hông như turn(), cũng giữ được hai cổ chân */
export function leanHips(P,f,from,to,pin=true,pins=null){
  const at=pins||ankles(P,f), out=turn(P,f,'pelvis',from,to);
  return pin ? pinFeet(P,out,at) : out;
}

/* ---------------- tay nắm trên rối ---------------- */
/* [{id, x, y, kind, bone, upper?, lower?, label}] — chỗ chạm được trên một khung.
   ik: kéo cổ tay / cổ chân · fk: quay một xương bằng cách kéo mút của nó · hips: dời hông · lean: nghiêng thân */
export function handles(P,f){
  const J=joints(P,f), out=[];
  const tip=(bone,label)=>out.push({id:'fk:'+bone,kind:'fk',bone,x:J[bone][2],y:J[bone][3],label});
  out.push({id:'hips',kind:'hips',bone:'pelvis',x:J.pelvis[0],y:J.pelvis[1],label:'Hông (dời cả người)'});
  out.push({id:'lean',kind:'lean',bone:'pelvis',x:J.pelvis[2],y:J.pelvis[3],label:'Eo (nghiêng thân)'});   // mút xương hông: ngực mọc ngay từ khớp hông nên khớp ngực trùng tay nắm Hông
  out.push({id:'fk:chest',kind:'fk',bone:'chest',x:J.head[0],y:J.head[1],label:'Cổ (gập ngực)'});
  tip('head','Đỉnh đầu (nghiêng đầu)');
  for(const [u,l,end] of LIMBS){
    const arm=u.includes('arm'), side=u.startsWith('near')?'gần':'xa';
    out.push({id:'fk:'+u,kind:'fk',bone:u,x:J[l][0],y:J[l][1],label:(arm?'Khuỷu tay ':'Gối ')+side});
    out.push({id:'ik:'+end,kind:'ik',bone:end,upper:u,lower:l,x:J[end][0],y:J[end][1],label:(arm?'Cổ tay ':'Cổ chân ')+side});
    tip(end,(arm?'Bàn tay ':'Mũi chân ')+side+' (xoay)');
  }
  return out;
}
/* tay nắm gần điểm (x, y) nhất trong bán kính r; cùng khoảng cách thì ưu tiên cổ tay / cổ chân */
export function handleAt(list,x,y,r){
  let best=null, bd=r;
  for(const h of list){
    const d=Math.hypot(h.x-x,h.y-y)-(h.kind==='ik'?0.01:0);
    if(d<=bd){ bd=d; best=h; }
  }
  return best;
}
/* kéo tay nắm `h` từ điểm `from` tới `to` trên khung f */
export function dragHandle(P,f,h,from,to,{pin=true,pins=null}={}){
  if(h.kind==='ik') return reach(P,f,h.upper,h.lower,h.bone,to);
  if(h.kind==='hips') return moveHips(P,f,to[0]-from[0],to[1]-from[1],pin,pins);
  if(h.kind==='lean') return leanHips(P,f,from,to,pin,pins);
  return turn(P,f,h.bone,from,to);
}

/* ---------------- ghi đè ---------------- */
const CHANNEL=(P,k)=>k==='_move' || P.bones.some(b=>b.name===k);
const same=(a,b)=>Array.isArray(a) ? Array.isArray(b) && a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<1e-9) : Math.abs(a-b)<1e-9;
/* khung đã sửa so với khung gốc → {set: kênh đổi, base: giá trị gốc của đúng các kênh đó}; không đổi gì thì null */
export function diffFrame(P,base,edited){
  const set={}, was={};
  for(const k of Object.keys(edited)){
    if(!CHANNEL(P,k)) continue;
    const b=base[k]??(k==='_move'?[0,0]:0);
    // góc giữ trong nửa vòng quanh giá trị gốc: kéo một chi quay trọn vòng quanh khớp vẫn là dáng cũ, không phải +360°
    // (frameAt và vạt áo nội suy thẳng trên số, +360° là quay một vòng giữa hai khung khoá)
    const v=k==='_move' ? edited[k] : round2(unwrap(edited[k],b));
    if(!same(v,b)){ set[k]=v; was[k]=b; }
  }
  return Object.keys(set).length ? {set,base:was} : null;
}
/* P gốc + ghi đè {clip:{chỉ số khung:{set,base}}} → P mới (chỉ các clip có ghi đè được chép lại) */
export function applyPoses(P,poses){
  const clips={...P.clips};
  for(const [name,frames] of Object.entries(poses||{})){
    const c=P.clips[name]; if(!c) continue;
    const fr=c.frames.slice();
    for(const [i,o] of Object.entries(frames)) if(fr[i] && o?.set) fr[i]={...fr[i],...o.set};
    clips[name]={...c,frames:fr};
  }
  return {...P,clips};
}
/* ghi đè nào được làm trên một khung gốc nay đã khác (puppet.json vừa làm mới): [[clip, khung]] */
export function stalePoses(P,poses){
  const out=[];
  for(const [name,frames] of Object.entries(poses||{})) for(const [i,o] of Object.entries(frames)){
    const f=P.clips[name]?.frames[i];
    if(!f || Object.entries(o.base||{}).some(([k,v])=>!same(f[k]??(k==='_move'?[0,0]:0),v))) out.push([name,+i]);
  }
  return out;
}
/* khung khoá gốc nào trùng thế đứng (khung đầu của idle): sửa nó thì chỗ nối với idle bị giật */
export function joinsIdle(P,clip,i){
  const idle=P.clips.idle?.frames[0], f=P.clips[clip]?.frames[i];
  if(!idle || !f || (clip==='idle' && i===0)) return false;
  return Object.keys(idle).every(k=>!CHANNEL(P,k) || same(f[k]??(k==='_move'?[0,0]:0),idle[k]));
}

/* ---------------- file dáng ---------------- */
export function posesJson(P,poses,name=''){
  const clips={};
  for(const [clip,frames] of Object.entries(poses||{})){
    const keep=Object.fromEntries(Object.entries(frames).filter(([,o])=>o?.set && Object.keys(o.set).length));
    if(Object.keys(keep).length) clips[clip]={frames:keep};
  }
  return {schema:POSES_SCHEMA, rig:P.format, name:String(name||''), clips};
}
/* đối tượng đọc từ file → ghi đè; ném lỗi tiếng Việt nếu không phải file dáng hoặc không khớp khung xương */
export function parsePoses(P,obj){
  if(!obj || obj.schema!==POSES_SCHEMA) throw new Error('không phải file dáng của Lò Pixel');
  if(obj.rig!==P.format) throw new Error('file dáng cho khung xương '+obj.rig+', trang đang dùng '+P.format);
  const out={};
  for(const [clip,c] of Object.entries(obj.clips||{})){
    if(!P.clips[clip]) throw new Error('không có động tác “'+clip+'”');
    for(const [i,o] of Object.entries(c?.frames||{})){
      if(!/^\d+$/.test(i) || +i>=P.clips[clip].frames.length) throw new Error(clip+': không có khung '+i);
      const set={}, base={};
      for(const [k,v] of Object.entries(o?.set||{})){
        const ok=k==='_move' ? Array.isArray(v) && v.length===2 && v.every(Number.isFinite) : Number.isFinite(v);
        if(!CHANNEL(P,k) || !ok) throw new Error(clip+' khung '+i+': kênh “'+k+'” không hợp lệ');
        set[k]=v;
        if(o.base && k in o.base) base[k]=o.base[k];
      }
      if(Object.keys(set).length) (out[clip]??={})[+i]={set,base};
    }
  }
  return out;
}

/* ---------------- nhóm bộ phận ----------------
   Tay nắm chồng lên nhau khi tay chân chụm lại (cổ tay xa nằm ngay sau bàn tay gần). Như các trình rối khác, chọn một
   bộ phận trước rồi chỉ tay nắm của bộ phận đó hiện và chạm được. */
export const GROUPS=[['all','Tất cả'],['body','Thân, đầu'],['near_arm','Tay gần'],['far_arm','Tay xa'],['near_leg','Chân gần'],['far_leg','Chân xa']];
export function groupOfBone(bone){
  const side=bone.startsWith('near_') ? 'near' : bone.startsWith('far_') ? 'far' : null;
  if(!side) return 'body';
  return side+(/arm|hand/.test(bone) ? '_arm' : '_leg');
}
export const inGroup=(h,group)=>group==='all' || groupOfBone(h.bone)===group;
/* xương gần điểm (x, y) nhất (khoảng cách tới đoạn khớp → mút) trong bán kính r; không có thì null */
export function boneNear(P,f,x,y,r){
  const J=joints(P,f);
  let best=null, bd=r;
  for(const b of P.bones){
    const [ax,ay,bx,by]=J[b.name], vx=bx-ax, vy=by-ay, len=vx*vx+vy*vy;
    const t=len ? Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/len)) : 0;
    const d=Math.hypot(x-ax-vx*t,y-ay-vy*t);
    if(d<=bd){ bd=d; best=b.name; }
  }
  return best;
}

/* ---------------- khung nhìn ----------------
   view = {z, ox, oy}: z pixel màn hình cho mỗi pixel rối (số nguyên, để nét không nhoè), (ox, oy) là chỗ điểm chân
   của rối trên canvas. */
export const ZOOM_MIN=2, ZOOM_MAX=48;
/* vừa khít một khung chữ nhật của rối [x0, y0, x1, y1] vào canvas W×H, canh giữa */
export function fitView(W,H,[x0,y0,x1,y1],margin=2){
  const z=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.floor(Math.min(W/(x1-x0+2*margin),H/(y1-y0+2*margin)))));
  return {z, ox:Math.round((W-(x1-x0)*z)/2-x0*z), oy:Math.round((H-(y1-y0)*z)/2-y0*z)};
}
/* đổi mức phóng, giữ nguyên điểm của rối đang nằm dưới (cx, cy) */
export function zoomAt(view,cx,cy,z){
  z=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.round(z)));
  const fx=(cx-view.ox)/view.z, fy=(cy-view.oy)/view.z;
  return {z, ox:Math.round(cx-fx*z), oy:Math.round(cy-fy*z)};
}
export const toFigure=(view,cx,cy)=>[(cx-view.ox)/view.z,(cy-view.oy)/view.z];
