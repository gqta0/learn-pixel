import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bakeAt, blockoutSheet, joints, frameAt} from '../js/puppet.js';
import {scaleRig, noScale, GROUPS} from '../js/buildlab.js';

const P=JSON.parse(readFileSync(new URL('../data/puppet.json',import.meta.url),'utf8'));
const sheets={head:blockoutSheet(P,'head'), body:blockoutSheet(P,'body')};
const box={w:140,h:170,fx:60,fy:150};
const bbox=px=>{ let x0=1e9,y0=1e9,x1=-1,y1=-1; px.forEach((v,i)=>{ if(v){ const x=i%box.w,y=(i-x)/box.w; x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); } }); return {w:x1-x0+1,h:y1-y0+1,bottom:y1-box.fy}; };

test('build lab: every part of both sheets belongs to a group',()=>{
  const known=new Set(GROUPS.flatMap(g=>g.parts));
  for(const kind of ['head','body']) for(const part of Object.keys(P.sheets[kind].parts)) assert.ok(known.has(part),part);
});
test('build lab: all factors 1 bakes the same pixels as the rig itself',()=>{
  const R=scaleRig(P,sheets,noScale());
  for(const [name,i] of [['idle',0],['run',3],['sit',5],['punch',4]]){
    const t=i/P.clips[name].fps;
    assert.deepEqual(bakeAt(R.P,R.sheets,R.P.clips[name],t,box,{outline:true}).px, bakeAt(P,sheets,P.clips[name],t,box,{outline:true}).px, name);
  }
});
test('build lab: longer legs make the figure taller with the feet still on the ground; wider chest makes it wider',()=>{
  const base=bbox(bakeAt(P,sheets,P.clips.idle,0,box,{outline:false}).px);
  const S=noScale(); S.thigh.l=1.5; S.shin.l=1.5;
  const R=scaleRig(P,sheets,S), tall=bbox(bakeAt(R.P,R.sheets,R.P.clips.idle,0,box,{outline:false}).px);
  assert.ok(tall.h>=base.h+6, tall.h+' vs '+base.h);
  assert.ok(Math.abs(tall.bottom-base.bottom)<=1, 'feet: '+tall.bottom+' vs '+base.bottom);
  const j=joints(R.P,frameAt(R.P.clips.idle,0)), j0=joints(P,frameAt(P.clips.idle,0));
  assert.ok(j.pelvis[1]<j0.pelvis[1]-6);
  const S2=noScale(); S2.chest.w=1.5; S2.all.w=1.2;
  const R2=scaleRig(P,sheets,S2), wide=bbox(bakeAt(R2.P,R2.sheets,R2.P.clips.idle,0,box,{outline:false}).px);
  assert.ok(wide.w>=base.w+4, wide.w+' vs '+base.w);
  assert.ok(Math.abs(wide.h-base.h)<=1);
});
