import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Race,clamp,angleDelta,steeringAngle} from '../src/physics.js';
import {RivalGrid,resolveCarContact} from '../src/rivals.js';
const ids=['orbita_rosa','serra_de_barro','costa_pastel','caldeira_neon'];
const load=id=>JSON.parse(readFileSync(new URL(`../public/assets/tracks/${id}/layout.json`,import.meta.url)));
const flat=()=>({track_id:'test',closed_loop:false,road_width_m:200,spawn:{road_s_m:8},finish:{s_m:990},route:{length_m:1000,samples:[0,250,500,750,1000].map(s=>({s_m:s,position_m:[0,0,s],yaw_rad:0,curvature_inv_m:0}))}});
test('light assistance never accelerates, stays bounded and leaves the driver in control',()=>{
 const car=new Race(flat(),{assistance:'light'}),start=[car.x,car.y,car.z,car.yaw];
 for(let i=0;i<180;i++)car.update(1/60,{});assert.deepEqual([car.x,car.y,car.z,car.yaw],start);assert.equal(car.speed,0);
 car.vz=car.speed=24;car.yaw=.5;car.slip=.5;
 for(let i=0;i<80;i++){car.update(1/60,{steer:-.72});assert.ok(Math.abs(car.assistSteer)<=.14);assert.ok(car.steer<0);}
 const free=new Race(flat(),{assistance:'off'});free.vz=free.speed=24;free.yaw=.5;free.update(1/60,{});assert.equal(free.assistSteer,0);assert.equal(free.yaw,.5);
});
test('light assistance gently reduces heading loss after a slide',()=>{
 const free=new Race(flat()),assisted=new Race(flat(),{assistance:'light'});
 for(const car of [free,assisted]){car.yaw=.55;car.vz=car.speed=24;car.slip=.55;}
 for(let i=0;i<60;i++){free.update(1/60,{});assisted.update(1/60,{});}
 assert.ok(Math.abs(assisted.yaw)<Math.abs(free.yaw));assert.ok(Math.abs(assisted.yaw)>.15);
});
test('two rivals spawn separately and drive independently of player throttle',()=>{
 const player=new Race(load(ids[0]),{assistance:'light'}),grid=new RivalGrid(player.layout,player);assert.equal(grid.racers.length,2);
 assert.ok(Math.hypot(grid.racers[0].x-grid.racers[1].x,grid.racers[0].z-grid.racers[1].z)>8);
 for(let i=0;i<180;i++){player.update(1/60,{});grid.update(1/60,player);}
 assert.equal(player.speed,0);for(const car of grid.racers){assert.ok(car.speed>10);assert.ok(car.distance>20);assert.ok(car.grounded);assert.equal(car.recoveries,0);}
});
test('car-to-car bumps separate bodies, preserve heading and do not add energy',()=>{
 const a=new Race(flat()),b=new Race(flat());a.x=-1;b.x=1;a.vx=5;b.vx=-5;const energy=a.vx**2+b.vx**2;
 assert.ok(resolveCarContact(a,b));assert.ok(b.x-a.x>=2.29);assert.equal(a.yaw,0);assert.equal(b.yaw,0);assert.ok(a.vx**2+b.vx**2<=energy);assert.equal(a.pose.x,a.x);assert.equal(b.pose.x,b.x);
});
test('three cars remain on the surface and close together for a full run on each track',()=>{
 for(const id of ids){const player=new Race(load(id)),grid=new RivalGrid(player.layout,player);let maxGap=0;
  for(let i=0;i<9000&&!player.finished;i++){
   const near=player.route.nearest(player.x,player.z),look=12+player.speed*.55,p=player.route.at(near.s+look),alpha=angleDelta(player.yaw,Math.atan2(p.x-player.x,p.z-player.z));
   const steer=clamp(-Math.atan(2*Math.sin(alpha)*2.65/look)/steeringAngle(player.speed),-1,1);
   let c=.001;for(let s=0;s<=60;s+=5)c=Math.max(c,Math.abs(player.route.at(near.s+s).curvature));const desired=Math.min(38,Math.sqrt(11/c));
   player.update(1/60,{steer,gas:player.speed<desired,brake:player.speed>desired+2});grid.update(1/60,player);
   for(const car of grid.racers){assert.ok([car.x,car.y,car.z,car.yaw,car.speed].every(Number.isFinite));assert.ok(car.grounded&&!car.crashed,`${id}: rival off surface`);assert.equal(car.recoveries,0);maxGap=Math.max(maxGap,Math.abs(car.distance-player.distance));}
  }
  assert.ok(player.finished,id);assert.ok(maxGap<120,`${id}: spread ${maxGap}`);assert.ok(grid.position(player)>=1&&grid.position(player)<=3);
 }
});
