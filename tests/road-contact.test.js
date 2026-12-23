import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Race} from '../src/physics.js';
import {RoadSurface,surfaceTriangles,roadPoint} from '../src/road-surface.js';
import {guardrailSegments} from '../src/guardrails.js';
const ids=['orbita_rosa','serra_de_barro','costa_pastel','caldeira_neon'];
const load=id=>JSON.parse(readFileSync(new URL(`../public/assets/tracks/${id}/layout.json`,import.meta.url)));
function place(r,p,yaw=p.yaw,speed=0){Object.assign(r,{x:p.x,y:p.y,z:p.z,yaw,grounded:true,crashed:false,yawRate:0,steer:0,speed,vx:Math.sin(yaw)*speed,vz:Math.cos(yaw)*speed,previousS:p.s});}
test('every visible road triangle has collision at exactly the same height',()=>{
 for(const id of ids){const layout=load(id),floor=new RoadSurface(layout);for(const t of surfaceTriangles(layout).filter(t=>t.kind==='road')){
  const [a,b,c]=t.vertices,x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3,z=(a[2]+b[2]+c[2])/3;
  const hit=floor.sample(x,z,y);assert.ok(hit,`${id} missing floor at ${x},${z}`);assert.ok(Math.abs(hit.y-y)<1e-5,`${id} mismatched floor`);
 }}
});
test('the full visible width supports the car, including both edges and uphill/reverse travel',()=>{
 for(const id of ids){const layout=load(id);layout.guardrails.enabled=false;const r=new Race(layout);
  for(let s=20;s<r.route.length-20;s+=17)for(const fraction of [-.97,0,.97])for(const direction of [-1,1]){
   const p=r.route.at(s),offset=fraction*layout.road_width_m/2,x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
   const ground=r.surface.sample(x,z,p.y);assert.ok(ground);place(r,{...p,x,z,y:ground.y},p.yaw+(direction<0?Math.PI:0),38);
   r.update(1/60,{});if(r.surface.sample(r.x,r.z,r.y)){assert.ok(r.grounded,`${id} lost support at ${s} / ${fraction}`);assert.ok(!r.crashed);}
  }
 }
});
test('a fast climb cannot drop through the center because the next surface is higher',()=>{
 const layout={track_id:'test',closed_loop:false,road_width_m:22,spawn:{road_s_m:8},finish:{s_m:90},route:{length_m:100,samples:[0,25,50,75,100].map(s=>({s_m:s,position_m:[0,s*.8,s],yaw_rad:0,curvature_inv_m:0}))}};
 const r=new Race(layout);r.vz=r.speed=38;for(let i=0;i<50;i++){r.update(1/30,{gas:true});assert.ok(r.grounded);assert.ok(Math.abs(r.y-r.z*.8)<1e-6);}
});
test('a landing crossing the road in one step lands on top, while a car below cannot teleport through',()=>{
 const r=new Race(load(ids[0])),p=r.route.at(100);place(r,p);r.grounded=false;r.y=p.y+.2;r.verticalSpeed=-30;r.update(1/60,{});assert.ok(r.grounded);assert.ok(Math.abs(r.y-r.surface.sample(r.x,r.z,r.y).y)<1e-6);
 place(r,p);r.grounded=false;r.y=p.y-2;r.verticalSpeed=-2;r.update(1/60,{});assert.ok(!r.grounded);assert.ok(r.y<p.y-2);
});
test('physical rails contain impacts on both sides and do not steer the car',()=>{
 for(const id of ids){const layout=load(id),r=new Race(layout),segments=guardrailSegments(layout);assert.ok(segments.length>200);
  for(const segment of segments.filter((_,i)=>i%100===0)){
   const dx=segment.b[0]-segment.a[0],dz=segment.b[2]-segment.a[2],len=Math.hypot(dx,dz),nx=dz/len*segment.side,nz=-dx/len*segment.side;
   const p={x:(segment.a[0]+segment.b[0])/2-nx*3.1,z:(segment.a[2]+segment.b[2])/2-nz*3.1,y:(segment.a[1]+segment.b[1])/2,s:segment.s};p.y=r.surface.sample(p.x,p.z,p.y).y;
   const yaw=Math.atan2(nx,nz);place(r,p,yaw,38);let impact=false;
   for(let frame=0;frame<30;frame++){r.update(1/60,{gas:true});impact ||= r.impact;assert.ok(r.grounded&&!r.crashed,`${id} passed through rail at ${segment.s}`);assert.equal(r.yaw,yaw);}
   assert.ok(impact,`${id} no collision at ${segment.s}`);assert.ok(Math.abs(r.offset)<layout.road_width_m/2);
  }
 }
});
test('rails start before the curves and use the 33 m road edges',()=>{
 for(const id of ids){const layout=load(id);assert.equal(layout.road_width_m,33);const rails=guardrailSegments(layout);
  const roadSamples=layout.route.samples;for(let i=35;i<roadSamples.length-40;i+=40){const p=roadSamples[i];if(Math.abs(p.curvature_inv_m)<layout.guardrails.curvature_threshold)continue;
   assert.ok(rails.some(r=>r.side===1&&r.s<=p.s_m-25&&r.s>=p.s_m-55),`${id} missing approach rail`);
  }
  for(const rail of rails){const nearest=roadSamples.reduce((best,p)=>Math.abs(p.s_m-rail.s)<Math.abs(best.s_m-rail.s)?p:best,roadSamples[0]);const expected=roadPoint(nearest,rail.side*(layout.road_width_m/2+.04));assert.ok(Math.hypot(expected[0]-rail.a[0],expected[2]-rail.a[2])<1e-6);}
 }
});
test('each 2.2 km route has about 50% more peak curvature in the actual centerline',()=>{
 // Baseline horizontal curvature in 1/m from the previous 66 m layouts.
 const baseline={orbita_rosa:.0135942,serra_de_barro:.0212262,costa_pastel:.0116164,caldeira_neon:.0275853};
 for(const id of ids){
  const layout=load(id),points=layout.route.samples.map(p=>p.position_m);
  assert.ok(Math.abs(layout.route.length_m-2200)<1,id);
  if(layout.closed_loop)points.unshift(points.at(-2));
  let peak=0;
  for(let i=1;i<points.length-1;i++){
   const a=points[i-1],b=points[i],c=points[i+1];
   const ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-b[0],vz=c[2]-b[2];
   // Inverse circumradius through three positions, independent of steering metadata.
   peak=Math.max(peak,2*Math.abs(ux*vz-uz*vx)/(Math.hypot(ux,uz)*Math.hypot(vx,vz)*Math.hypot(ux+vx,uz+vz)));
  }
  assert.ok(Math.abs(peak/baseline[id]-1.5)<.03,`${id}: curvature factor ${peak/baseline[id]}`);
 }
});
test('tight turns never fold the pavement, edge strips or mountain shoulders',()=>{
 for(const id of ids)for(const {vertices:[a,b,c],kind} of surfaceTriangles(load(id))){
  const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  assert.ok(up>0,`${id}: folded ${kind} at ${a}`);
 }
});
