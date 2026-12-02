/* Thử tỉ lệ: co giãn từng bộ phận của rối (dài / rộng) ngay trong trình duyệt để xem dáng, không đụng tới rig.
   scaleRig(P, sheets, S) trả về {P, sheets} mới: xương dài ra / ngắn lại, nét vẽ của từng ô giãn theo (điểm ảnh gần
   nhất), các ô xếp lại trên một sheet tạm. Đưa cặp đó cho bakeAt như rối thật.
   ponytail: đây là bản XEM THỬ. Góc khớp của động tác giữ nguyên, hông nâng / hạ để chân chạm đất ở dáng đứng và
   độ nhún (_move) nhân theo chiều dài chân — động tác co chân sâu có thể lún / hổng 1–2 px. Áp thật thì đổi BUILD
   bên character-animation rồi dựng lại clip. */
import {joints, frameAt} from './puppet.js';

/* nhóm chỉnh: bên gần và bên xa dùng chung một cặp số. len: tên cột "dài" hay "cao" */
export const GROUPS=[
  {id:'head',      vi:'Đầu (cả tóc, nón)', len:'Cao', parts:['head','hair_back','hair_front','accessory'], bones:['head']},
  {id:'neck',      vi:'Cổ',        len:'Cao', parts:['neck'], bones:[]},
  {id:'chest',     vi:'Ngực',      len:'Cao', parts:['chest'], bones:['chest']},
  {id:'pelvis',    vi:'Hông',      len:'Cao', parts:['pelvis'], bones:['pelvis']},
  {id:'upper_arm', vi:'Bắp tay',   len:'Dài', parts:['upper_arm','far_upper_arm'], bones:['near_upper_arm','far_upper_arm']},
  {id:'forearm',   vi:'Cẳng tay',  len:'Dài', parts:['forearm','far_forearm'], bones:['near_forearm','far_forearm']},
  {id:'hand',      vi:'Bàn tay',   len:'Dài', parts:['hand','far_hand'], bones:['near_hand','far_hand']},
  {id:'thigh',     vi:'Đùi',       len:'Dài', parts:['thigh','far_thigh'], bones:['near_thigh','far_thigh']},
  {id:'shin',      vi:'Cẳng chân', len:'Dài', parts:['shin','far_shin'], bones:['near_shin','far_shin']},
  {id:'foot',      vi:'Bàn chân',  len:'Dài', parts:['foot','far_foot'], bones:['near_foot','far_foot']},
  {id:'flap',      vi:'Vạt áo',    len:'Dài', parts:['flap_left','flap_back','flap_right'], bones:[]},
];
const LIMBS=['upper_arm','forearm','hand','thigh','shin','foot'];
export const noScale=()=>Object.fromEntries([['all',{l:1,w:1}],...GROUPS.map(g=>[g.id,{l:1,w:1}])]);
const groupOfPart=Object.fromEntries(GROUPS.flatMap(g=>g.parts.map(p=>[p,g.id])));
const groupOfBone=Object.fromEntries(GROUPS.flatMap(g=>g.bones.map(b=>[b,g.id])));

const lowestFoot=(P,clip)=>{ const j=joints(P,frameAt(clip,0)); return Math.max(j.near_foot[1],j.near_foot[3],j.far_foot[1],j.far_foot[3]); };

export function scaleRig(P0,sheets0,S){
  const P=structuredClone(P0);
  const of=id=>({l:(S[id]?.l??1)*(S.all?.l??1), w:(S[id]?.w??1)*(S.all?.w??1)});
  const bone=Object.fromEntries(P.bones.map(b=>[b.name,b])), old=Object.fromEntries(P0.bones.map(b=>[b.name,b]));
  const legLen=B=>B.near_thigh.length+B.near_shin.length;

  /* ---- xương ---- */
  for(const b of P.bones){
    const g=groupOfBone[b.name]; if(g) b.length*=of(g).l;
    const pg=b.parent && groupOfBone[b.parent]; if(!pg) continue;
    const s=of(pg);
    // thân (hông, ngực) đứng thẳng: khớp con dời ngang theo bề rộng, dọc theo chiều cao. Tay chân: khớp con nằm ở mút xương cha
    b.pos = pg==='pelvis'||pg==='chest' ? [b.pos[0]*s.w, b.pos[1]*s.l] : [b.pos[0]*s.l, b.pos[1]*s.l];
  }
  const head=of('head'), pel=of('pelvis'), chest=of('chest'), flap=of('flap'), leg=legLen(bone)/legLen(old);
  for(const a of Object.values(P.anchors||{})){ a[0]*=head.w; a[1]*=head.l; }
  P.flaps.rest_length*=flap.l; P.flaps.short_length*=flap.l;
  for(const f of Object.values(P.flaps.parts)) f.hinge=[f.hinge[0]*pel.w, f.hinge[1]];
  for(const clip of Object.values(P.clips)) for(const f of clip.frames){
    if(f._move) f._move=[f._move[0]*leg, f._move[1]*leg];                       // nhún, bật nhảy: theo chiều dài chân
    for(const [n,v] of Object.entries(f._pos||{})){ const pg=groupOfBone[bone[n]?.parent]; if(pg==='chest'||pg==='pelvis'){ const s=of(pg); f._pos[n]=[v[0]*s.w, v[1]*s.l]; } }
  }
  // chân chạm đất ở dáng đứng: đế bàn chân dày theo bề rộng bàn chân
  const idle=P.clips.idle||Object.values(P.clips)[0], idle0=P0.clips.idle||Object.values(P0.clips)[0];
  bone.pelvis.pos[1]+=lowestFoot(P0,idle0)*of('foot').w-lowestFoot(P,idle);

  /* ---- nét vẽ: mỗi ô giãn quanh khớp của nó, xếp lại trên sheet tạm ---- */
  const sheets={};
  for(const kind of Object.keys(P.sheets)){
    const src=sheets0[kind], parts={}, cells=[];
    if(!src){ continue; }
    for(const [part,c] of Object.entries(P0.sheets[kind].parts)){
      const gid=groupOfPart[part]||'all', s=of(gid), a=(P0.part_angle?.[part]??90)*Math.PI/180, flat=Math.abs(Math.cos(a))>Math.abs(Math.sin(a));
      const sx=flat ? s.l : s.w, sy=flat ? s.w : s.l, [jx,jy]=c.joint, [x0,y0,x1,y1]=c.rect;
      // mỗi trục: hàm xuôi (sheet gốc → sheet tạm) và ngược. Thường: giãn quanh khớp.
      const lin=(j,k)=>({f:v=>j+k*(v-j), g:v=>j+(v-j)/k});
      let mx=lin(jx,sx), my=lin(jy,sy);
      if(LIMBS.includes(gid)){
        // tay chân: chỉ đoạn giữa hai khớp giãn; phần đầu tròn bên kia khớp giữ cỡ, không thì đế giày giãn theo mà lún xuống đất
        const L=old['near_'+gid].length, k=flat ? sx : sy;
        const limb=j=>({f:v=>{ const d=v-j; return j+(d<0 ? d : d<=L ? d*k : L*k+d-L); }, g:v=>{ const d=v-j; return j+(d<0 ? d : d<=L*k ? d/k : L+d-L*k); }});
        if(flat) mx=limb(jx); else my=limb(jy);
      }
      if(part==='neck'){                    // gốc cổ (giữa đáy ô) đi theo ngực, cổ giãn quanh gốc đó
        const bx=(x0+x1)/2, by=y1, Ax=jx+chest.w*(bx-jx)-sx*bx, Ay=jy+chest.l*(by-jy)-sy*by;
        mx={f:v=>Ax+sx*v, g:v=>(v-Ax)/sx}; my={f:v=>Ay+sy*v, g:v=>(v-Ay)/sy};
      }
      const X0=Math.floor(mx.f(x0)), Y0=Math.floor(my.f(y0)), X1=Math.ceil(mx.f(x1)), Y1=Math.ceil(my.f(y1));
      cells.push({part,c,mx,my,X0,Y0,w:X1-X0,h:Y1-Y0,rad:flat ? sy : sx});
    }
    // xếp kệ: trái sang phải, đầy hàng thì xuống hàng
    const W=Math.max(160,...cells.map(k=>k.w+2)); let x=1, y=1, rowH=0;
    for(const k of cells){ if(x+k.w+1>W){ x=1; y+=rowH+1; rowH=0; } k.x=x; k.y=y; x+=k.w+1; rowH=Math.max(rowH,k.h); }
    const H=y+rowH+1, px=new Uint32Array(W*H);
    for(const k of cells){
      const ox=k.x-k.X0, oy=k.y-k.Y0, [x0,y0,x1,y1]=k.c.rect;
      for(let Y=0;Y<k.h;Y++){
        const v=Math.floor(k.my.g(k.Y0+Y+0.5)); if(v<y0||v>=y1) continue;
        for(let X=0;X<k.w;X++){ const u=Math.floor(k.mx.g(k.X0+X+0.5)); if(u>=x0&&u<x1) px[(k.y+Y)*W+k.x+X]=src.px[v*src.w+u]; }
      }
      parts[k.part]={rect:[k.x,k.y,k.x+k.w,k.y+k.h], joint:[k.c.joint[0]+ox, k.c.joint[1]+oy]};
      // khối mẫu (dùng cho ô chưa vẽ) giãn cùng phép đó
      if(P.shapes?.[k.part]) P.shapes[k.part]=P0.shapes[k.part].map(([ax,ay,bx,by,ra,rb,mat])=>{
        const [jx,jy]=k.c.joint, m=(px_,py_)=>[k.mx.f(jx+px_)-jx, k.my.f(jy+py_)-jy];
        return [...m(ax,ay),...m(bx,by),ra*k.rad,rb*k.rad,mat];
      });
    }
    P.sheets[kind]={...P0.sheets[kind], size:[W,H], parts};
    sheets[kind]={w:W,h:H,px};
  }
  return {P,sheets};
}
