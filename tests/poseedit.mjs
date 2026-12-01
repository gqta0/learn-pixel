import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {joints, keyPose, frameAt, frameBox} from '../js/puppet.js';
import {worldRot, unwrap, turn, reach, moveHips, leanHips, ankles, handles, handleAt, dragHandle, diffFrame, applyPoses, stalePoses,
  joinsIdle, posesJson, parsePoses, POSES_SCHEMA, LIMBS} from '../js/poseedit.js';

const P=JSON.parse(readFileSync(new URL('../data/puppet.json',import.meta.url),'utf8'));
const near=(a,b,eps=0.02)=>Math.abs(a-b)<=eps;
const key=(clip,i)=>P.clips[clip].frames[i];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('unwrap keeps an angle within half a turn of its neighbour',()=>{
  assert.equal(unwrap(350,0),-10);
  assert.equal(unwrap(-170,170),190);
  assert.equal(unwrap(30,20),30);
});

test('reach puts the wrist and the ankle on the target, keeps the bend side and the hand\'s direction',()=>{
  for(const [clip,i] of [['idle',0],['run',2],['jump',4],['punch',4],['sit',6]]){
    const f=key(clip,i), J=joints(P,f);
    for(const [u,l,end] of LIMBS){
      // a target inside the limb's reach: a quarter of the way back to the shoulder / hip, and a little aside
      const target=[J[end][0]+(J[u][0]-J[end][0])*0.25+0.8,J[end][1]+(J[u][1]-J[end][1])*0.25-0.6];
      const g=reach(P,f,u,l,end,target), K=joints(P,g);
      assert.ok(dist(K[end],target)<0.05, clip+' '+i+' '+end+': '+K[end].slice(0,2)+' ≠ '+target);
      const side=j=>Math.sign((j[l][0]-j[u][0])*(j[end][1]-j[u][1])-(j[l][1]-j[u][1])*(j[end][0]-j[u][0]));
      assert.equal(side(K),side(J),clip+' '+i+' '+u+': the elbow / knee flipped');
      assert.ok(near(((worldRot(P,g,end)-worldRot(P,f,end))%360+540)%360-180,0,0.05), end+' turned with the limb');
      // only that limb changed
      for(const b of P.bones) if(![u,l,end].includes(b.name)) assert.equal(g[b.name],f[b.name],b.name);
    }
  }
});

test('reach beyond the limb\'s length stretches it straight towards the target',()=>{
  const f=key('idle',0), J=joints(P,f), [u,l,end]=LIMBS[0];
  const g=reach(P,f,u,l,end,[J[u][0]+200,J[u][1]]), K=joints(P,g);
  assert.ok(near(K[end][1],J[u][1],0.6) && K[end][0]>J[u][0]);
  for(const k of [u,l,end]) assert.ok(Number.isFinite(g[k]));
});

test('turn rotates one bone about its joint and carries its children',()=>{
  const f=key('idle',0), J=joints(P,f), b='near_upper_arm';
  const elbow=[J.near_forearm[0],J.near_forearm[1]], to=[J[b][0]+5,J[b][1]];        // point the upper arm forward
  const K=joints(P,turn(P,f,b,elbow,to));
  assert.ok(near(K.near_forearm[1],J[b][1],0.05) && K.near_forearm[0]>J[b][0]);
  assert.ok(near(dist(K.near_hand,K.near_forearm),dist(J.near_hand,J.near_forearm),0.01));   // the forearm kept its length
  assert.deepEqual(K.far_hand,J.far_hand);
});

test('moving or leaning the hips with the feet pinned leaves both ankles where they were',()=>{
  const f=key('punch',4), J=joints(P,f);
  const low=moveHips(P,f,1.5,5), L=joints(P,low);       // sink first: a straight leg has no slack to give a lean
  const lean=leanHips(P,low,[L.pelvis[2],L.pelvis[3]],[L.pelvis[2]+1.5,L.pelvis[3]]), K=joints(P,lean);
  for(const foot of ['near_foot','far_foot']){
    assert.ok(dist(L[foot],J[foot])<0.05, foot+' slid '+dist(L[foot],J[foot])+' when the hips moved');
    assert.ok(dist(K[foot],J[foot])<0.05, foot+' slid '+dist(K[foot],J[foot])+' when the body leaned');
  }
  assert.ok(near(L.pelvis[0],J.pelvis[0]+1.5) && near(L.pelvis[1],J.pelvis[1]+5));
  assert.ok(K.pelvis[2]>L.pelvis[2]+0.3 && K.head[0]>L.head[0]+0.3);
  const free=joints(P,moveHips(P,f,2,3,false));
  assert.ok(near(free.near_foot[0],J.near_foot[0]+2) && near(free.near_foot[1],J.near_foot[1]+3));
});

test('every handle sits on a joint, and dragging it moves that joint with the pointer',()=>{
  const f=key('run',1), J=joints(P,f), hs=handles(P,f);
  assert.equal(new Set(hs.map(h=>h.id)).size,hs.length);
  assert.equal(hs.length,4+LIMBS.length*3);
  const wrist=hs.find(h=>h.id==='ik:near_hand');
  assert.deepEqual([wrist.x,wrist.y],[J.near_hand[0],J.near_hand[1]]);
  assert.equal(handleAt(hs,wrist.x+0.4,wrist.y,2).id,'ik:near_hand');
  assert.equal(handleAt(hs,wrist.x+500,wrist.y,2),null);
  for(const h of hs){
    // fk handles go round their joint, the others follow the pointer freely
    const [jx,jy]=J[h.bone], c=Math.cos(0.4), s=Math.sin(0.4), from=[h.x,h.y];
    const to=h.kind==='fk'||h.kind==='lean' ? [jx+(h.x-jx)*c-(h.y-jy)*s, jy+(h.x-jx)*s+(h.y-jy)*c] : [h.x+(jx-h.x)*0.2+0.7,h.y+(jy-h.y)*0.2-0.5];
    const g=dragHandle(P,f,h,from,to,{pin:false}), now=handles(P,g).find(x=>x.id===h.id);
    if(h.kind==='ik' && dist(to,[J[h.upper][0],J[h.upper][1]])<0.5) continue;
    assert.ok(dist([now.x,now.y],to)<0.1, h.id+' did not follow: '+[now.x,now.y]+' vs '+to);
  }
});

test('an edit is stored as the channels it changed, and applying it leaves everything else as shipped',()=>{
  const base=key('jump',3), J=joints(P,base);
  const edited=reach(P,base,'near_upper_arm','near_forearm','near_hand',[J.near_hand[0]-3,J.near_hand[1]+2]);
  const d=diffFrame(P,base,edited);
  assert.deepEqual(Object.keys(d.set).sort(),['near_forearm','near_hand','near_upper_arm']);
  assert.equal(d.base.near_forearm,base.near_forearm);
  assert.equal(diffFrame(P,base,{...base}),null);
  const Q=applyPoses(P,{jump:{3:d}});
  assert.deepEqual(Q.clips.jump.frames[3],edited);
  assert.equal(Q.clips.run,P.clips.run);                               // untouched clips are shared, not copied
  for(let i=0;i<P.clips.jump.frames.length;i++) if(i!==3) assert.equal(Q.clips.jump.frames[i],P.clips.jump.frames[i]);
  assert.deepEqual(key('jump',3),base);                                // the shipped data is not modified
  // frame count, fps and the frame box inputs other than the pose stay
  assert.equal(Q.clips.jump.frames.length,P.clips.jump.frames.length);
  assert.ok(frameBox(Q).w>=frameBox(P).w-1);
});

test('edited angles stay continuous with the neighbouring key frames (no spin when tweening)',()=>{
  const f=key('run',2), J=joints(P,f);
  let g=f;
  for(let k=0;k<24;k++){ const a=k*15*Math.PI/180; g=reach(P,g,'near_thigh','near_shin','near_foot',[J.near_thigh[0]+Math.cos(a)*9,J.near_thigh[1]+Math.sin(a)*9]); }
  for(const b of ['near_thigh','near_shin','near_foot']) assert.ok(Math.abs(g[b]-f[b])<=360, b+' wound up: '+g[b]+' from '+f[b]);
  const Q=applyPoses(P,{run:{2:diffFrame(P,f,reach(P,f,'near_thigh','near_shin','near_foot',[J.near_foot[0]+1,J.near_foot[1]]))}});
  const a=frameAt(Q.clips.run,2/15).near_thigh, mid=frameAt(Q.clips.run,2.5/15).near_thigh, b=frameAt(Q.clips.run,3/15).near_thigh;
  assert.ok(Math.min(a,b)-1e-9<=mid && mid<=Math.max(a,b)+1e-9);
});

test('a limb dragged once round its joint and back is the shipped pose again: no override, no extra turn',()=>{
  const f=key('run',2), J=joints(P,f), hip=J.near_thigh, r=dist(J.near_foot,hip), a0=Math.atan2(J.near_foot[1]-hip[1],J.near_foot[0]-hip[0]);
  let g=f;
  for(let k=1;k<=36;k++){ const a=a0+k*10*Math.PI/180; g=reach(P,g,'near_thigh','near_shin','near_foot',[hip[0]+Math.cos(a)*r,hip[1]+Math.sin(a)*r]); }
  assert.ok(Math.abs(g.near_thigh-f.near_thigh)>300, 'the raw drag did wind up: '+g.near_thigh+' from '+f.near_thigh);
  const d=diffFrame(P,f,g);
  for(const [k,v] of Object.entries(d?.set||{})) assert.ok(Math.abs(v-f[k])<0.1, k+' kept a turn: '+v+' from '+f[k]);
  // half way round it is a real change, stored within half a turn of the shipped angle
  let h=f;
  for(let k=1;k<=18;k++){ const a=a0+k*10*Math.PI/180; h=reach(P,h,'near_thigh','near_shin','near_foot',[hip[0]+Math.cos(a)*r,hip[1]+Math.sin(a)*r]); }
  const half=diffFrame(P,f,h);
  assert.ok(half.set.near_thigh!==undefined && Math.abs(half.set.near_thigh-f.near_thigh)<=180);
});

test('pinned feet come back: hips dragged away and back to the start leave the ankles where they began',()=>{
  const f=key('idle',0), start=ankles(P,f), J=joints(P,f);
  let g=f, at=[J.pelvis[0],J.pelvis[1]];
  const path=[[2,0],[4,-2],[6,-3],[3,-4],[0,-2],[-3,0],[0,0]];           // out sideways and up (legs run out of reach), then home
  for(const [x,y] of path){ const to=[J.pelvis[0]+x,J.pelvis[1]+y]; g=moveHips(P,g,to[0]-at[0],to[1]-at[1],true,start); at=to; }
  const K=joints(P,g);
  assert.ok(dist(K.pelvis,J.pelvis)<0.01);
  for(const foot of ['near_foot','far_foot']) assert.ok(dist(K[foot],J[foot])<0.05, foot+' drifted '+dist(K[foot],J[foot]));
});

test('a pose file round-trips, and a bad one is refused in plain words',()=>{
  const base=key('punch',4), edited=moveHips(P,base,1,2);
  const poses={punch:{4:diffFrame(P,base,edited)}};
  const file=JSON.parse(JSON.stringify(posesJson(P,poses,'thử')));
  assert.equal(file.schema,POSES_SCHEMA);
  assert.equal(file.rig,'genesis.puppet.v1');
  assert.deepEqual(parsePoses(P,file),poses);
  assert.deepEqual(applyPoses(P,parsePoses(P,file)).clips.punch.frames[4],edited);
  assert.throws(()=>parsePoses(P,{schema:'x'}),/không phải file dáng/);
  assert.throws(()=>parsePoses(P,{...file,rig:'other'}),/khung xương/);
  assert.throws(()=>parsePoses(P,{...file,clips:{nope:{frames:{}}}}),/không có động tác/);
  assert.throws(()=>parsePoses(P,{...file,clips:{punch:{frames:{99:{set:{chest:1}}}}}}),/không có khung/);
  assert.throws(()=>parsePoses(P,{...file,clips:{punch:{frames:{1:{set:{ponytail:1}}}}}}),/không hợp lệ/);
  assert.throws(()=>parsePoses(P,{...file,clips:{punch:{frames:{1:{set:{chest:'a'}}}}}}),/không hợp lệ/);
});

test('an override made on a frame that has since changed is reported as stale',()=>{
  const base=key('sit',2), poses={sit:{2:diffFrame(P,base,moveHips(P,base,0,1))}};
  assert.deepEqual(stalePoses(P,poses),[]);
  const Q={...P,clips:{...P.clips,sit:{...P.clips.sit,frames:P.clips.sit.frames.map((f,i)=>i===2?{...f,_move:[9,9]}:f)}}};
  assert.deepEqual(stalePoses(Q,poses),[['sit',2]]);
});

test('frames that are idle\'s standing pose are flagged: editing them breaks the join with idle',()=>{
  assert.equal(joinsIdle(P,'punch',0),true);
  assert.equal(joinsIdle(P,'punch',P.clips.punch.frames.length-1),true);
  assert.equal(joinsIdle(P,'punch',4),false);
  assert.equal(joinsIdle(P,'idle',0),false);
  assert.equal(joinsIdle(P,'run',0),false);
});

import {GROUPS, groupOfBone, inGroup, boneNear, fitView, zoomAt, toFigure, ZOOM_MAX} from '../js/poseedit.js';

test('every handle belongs to exactly one part group, and a group shows only its own handles',()=>{
  const hs=handles(P,key('idle',0));
  const names=GROUPS.map(g=>g[0]).filter(g=>g!=='all');
  for(const h of hs) assert.ok(names.includes(groupOfBone(h.bone)), h.id);
  assert.equal(hs.filter(h=>inGroup(h,'all')).length,hs.length);
  assert.deepEqual(hs.filter(h=>inGroup(h,'far_arm')).map(h=>h.id),['fk:far_upper_arm','ik:far_hand','fk:far_hand']);
  assert.deepEqual(hs.filter(h=>inGroup(h,'body')).map(h=>h.id),['hips','lean','fk:chest','fk:head']);
  // idle: the two hands sit together in front of the belly, so in "all" the nearest handle is a coin toss, in a group it is not
  const far=hs.find(h=>h.id==='ik:far_hand');
  assert.equal(handleAt(hs.filter(h=>inGroup(h,'far_arm')),far.x,far.y,3).id,'ik:far_hand');
});

test('a touch on the figure finds the bone under it',()=>{
  const f=key('idle',0), J=joints(P,f);
  const mid=b=>[(J[b][0]+J[b][2])/2,(J[b][1]+J[b][3])/2];
  for(const b of ['head','near_thigh','far_shin']) assert.equal(boneNear(P,f,...mid(b),1.5),b);
  assert.equal(boneNear(P,f,J.head[2]+40,J.head[3],3),null);
});

test('fit centres the frame, and zooming keeps the point under the cursor',()=>{
  const v=fitView(800,600,[-28,-79,47,11]);
  assert.equal(v.z,6);                                                   // 600 / (90 + 4)
  const [l,t]=[v.ox-28*v.z,v.oy-79*v.z];
  assert.ok(Math.abs(l-(800-75*v.z)/2)<=1 && Math.abs(t-(600-90*v.z)/2)<=1);
  const p=toFigure(v,300,200), w=zoomAt(v,300,200,v.z*2), q=toFigure(w,300,200);
  assert.equal(w.z,12);
  assert.ok(Math.abs(p[0]-q[0])<0.1 && Math.abs(p[1]-q[1])<0.1);
  assert.equal(zoomAt(v,0,0,999).z,ZOOM_MAX);
  assert.equal(zoomAt(v,0,0,0).z,2);
});
