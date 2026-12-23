import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Race,Route,clamp,angleDelta,steeringAngle} from '../src/physics.js';
const ids=['orbita_rosa','serra_de_barro','costa_pastel','caldeira_neon'];
const unguarded=id=>{const layout=load(id);layout.guardrails={enabled:false};return layout;};
const load=id=>JSON.parse(readFileSync(new URL(`../public/assets/tracks/${id}/layout.json`,import.meta.url)));
const straight=()=>({track_id:'test',closed_loop:false,road_width_m:1000,route:{length_m:3000,samples:[0,750,1500,2250,3000].map(s=>({s_m:s,position_m:[0,0,s],yaw_rad:0,curvature_inv_m:0}))},spawn:{road_s_m:8},finish:{s_m:2996}});
const run=(r,n,input)=>{for(let i=0;i<n;i++)r.update(1/60,input);return r;};
const physical=r=>[r.x,r.y,r.z,r.yaw,r.vx,r.vz,r.yawRate];
test('four routes have continuous positions, headings and elevations, including the loop seam',()=>{
 for(const id of ids){const route=new Route(load(id));let prev=route.at(0);for(let s=1;s<route.length;s++){const p=route.at(s);assert.ok([p.x,p.y,p.z,p.yaw,p.curvature].every(Number.isFinite));assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<1.2);prev=p;}if(route.closed){const a=route.at(0),b=route.at(route.length-.01);assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.02);assert.ok(Math.abs(angleDelta(a.yaw,b.yaw))<.01);assert.ok(Math.abs(a.curvature-b.curvature)<.001);}}
});
test('no input means no movement; steering a stopped car never rotates its body',()=>{
 const r=new Race(load('orbita_rosa')),before=physical(r);run(r,600,{});assert.deepEqual(physical(r),before);run(r,300,{steer:1});assert.deepEqual(physical(r),before);
});
test('a curved route never steers or pulls an accelerating car back to its center',()=>{
 const r=new Race(unguarded('orbita_rosa')),yaw=r.yaw;run(r,360,{gas:true});assert.equal(r.yaw,yaw);assert.equal(r.yawRate,0);assert.equal(r.spins,0);assert.ok(Math.abs(r.offset)>5);assert.ok(r.offroad);
});
test('clockwise/right input turns right from the driver view; left is symmetric',()=>{
 const right=run(new Race(straight()),180,{gas:true,steer:.5}),left=run(new Race(straight()),180,{gas:true,steer:-.5});
 assert.ok(right.x<0&&right.yaw<0);assert.ok(left.x>0&&left.yaw>0);assert.ok(Math.abs(right.x+left.x)<1e-8);assert.ok(Math.abs(right.z-left.z)<1e-8);
});
test('guide color and target have no influence on vehicle movement',()=>{
 const a=new Race(straight()),b=new Race(straight());
 for(let i=0;i<300;i++){a.target=.9;b.target=-.9;a.state='green';b.state='red';const input={gas:true,steer:.2};a.update(1/60,input);b.update(1/60,input);assert.deepEqual(physical(a),physical(b));}
});
test('brake reduces speed, permits limited reverse, and coasting comes to rest',()=>{
 const r=run(new Race(straight()),120,{gas:true});const speed=r.speed;run(r,30,{brake:true});assert.ok(r.speed<speed);run(r,300,{brake:true});assert.ok(r.forwardSpeed<0&&r.speed<=9);assert.equal(r.spins,0);assert.notEqual(r.state,'red');run(r,1800,{});assert.equal(r.speed,0);
});
test('green scores a controlled slide, yellow is a wrong input, red reflects actual heading loss',()=>{
 const slide=()=>{const r=new Race(straight());r.yaw=.25;r.vz=18;r.speed=18;r.steer=.3;r.target=.3;return r;};
 const good=slide();good.update(1/60,{steer:.3});assert.equal(good.state,'green');assert.ok(good.score>0);
 const wrong=slide();wrong.steer=-.8;wrong.update(1/60,{steer:-.8});assert.equal(wrong.state,'amber');assert.equal(wrong.spins,0);assert.equal(wrong.score,0);
 const spin=slide();spin.yaw=1.6;spin.steer=0;spin.update(1/60,{});assert.equal(spin.state,'red');assert.equal(spin.spins,1);assert.equal(spin.yaw,1.6);
});
test('falling stops the car until explicit recovery, preserving the race clock',()=>{
 const r=new Race(unguarded('orbita_rosa'));run(r,600,{gas:true});assert.ok(r.crashed);const before=physical(r),time=r.time;run(r,180,{gas:true,steer:1});assert.deepEqual(physical(r),before);assert.ok(r.time>time);const t=r.time;r.resetCar();assert.ok(!r.crashed);assert.equal(r.speed,0);assert.equal(r.time,t);assert.ok(r.route.nearest(r.x,r.z).distance<.01);
});
test('finishing requires ordered checkpoints, and finished runs cannot change',()=>{
 const r=new Race(straight());r.z=2995.9;r.vz=18;r.speed=18;r.previousS=2995.9;r.update(1/60,{});assert.equal(r.finished,false);assert.equal(r.checkpoint,0);
 r.checkpoint=3;r.z=2995.9;r.vz=18;r.update(1/60,{});assert.equal(r.finished,true);const before={time:r.time,score:r.score,physical:physical(r)};r.update(1/60,{gas:true,steer:1});assert.deepEqual({time:r.time,score:r.score,physical:physical(r)},before);
});
test('each route is driveable in about one minute with externally supplied controls',()=>{
 // Test driver only. No path-following controller is imported by the game.
 for(const id of ids){const r=new Race(load(id));for(let i=0;i<9000&&!r.finished&&!r.crashed;i++){
  const near=r.route.nearest(r.x,r.z),look=12+r.speed*.55,p=r.route.at(near.s+look);
  const alpha=angleDelta(r.yaw,Math.atan2(p.x-r.x,p.z-r.z));const steer=clamp(-Math.atan(2*Math.sin(alpha)*2.65/look)/steeringAngle(r.speed),-1,1);
  let curvature=.001;for(let s=0;s<=60;s+=5)curvature=Math.max(curvature,Math.abs(r.route.at(near.s+s).curvature));const desired=Math.min(38,Math.sqrt(11/curvature));
  r.update(1/60,{steer,gas:r.speed<desired,brake:r.speed>desired+2});
 }assert.ok(r.finished,`${id} not finished`);assert.equal(r.checkpoint,4);assert.equal(r.progress,1);assert.ok(r.time>58&&r.time<70,`${id}: ${r.time}s`);assert.equal(r.spins,0);}
});
