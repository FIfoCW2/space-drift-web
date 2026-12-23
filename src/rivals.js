import {Race,clamp,angleDelta,steeringAngle} from './physics.js';

export const RIVAL_COLORS=['#ff864b','#a9f153'];
export class RivalGrid {
  constructor(layout,player){
    this.racers=[-6,6].map((lane,i)=>{
      const car=new Race(layout,{environment:player});car.lane=lane;car.rivalId=i;car.recoveries=0;car.lastSafeS=car.start+7+i*3;car.resetCar();
      car.x+=Math.cos(car.yaw)*lane;car.z-=Math.sin(car.yaw)*lane;car.y=car.surface.sample(car.x,car.z,car.y).y;car.pose={...car.pose,x:car.x,y:car.y,z:car.z};car.distance=7+i*3;return car;
    });
  }
  update(dt,player){
    for(const car of this.racers){
      if(car.finished){car.vx=car.vz=car.speed=car.forwardSpeed=0;continue;}
      if(car.crashed){car.recoveries++;car.resetCar();}
      const near=car.route.nearest(car.x,car.z),look=14+car.speed*.6,p=car.route.at(near.s+look);
      // Separate racing lines and local avoidance leave room for the player.
      let lane=car.lane;
      if(Math.hypot(car.x-player.x,car.z-player.z)<13)lane+=Math.sign(car.lane)*2;
      const x=p.x+Math.cos(p.yaw)*lane,z=p.z-Math.sin(p.yaw)*lane;
      const alpha=angleDelta(car.yaw,Math.atan2(x-car.x,z-car.z));
      const steer=clamp(-Math.atan(2*Math.sin(alpha)*2.65/look)/steeringAngle(car.speed),-1,1);
      const gap=car.distance-player.distance,pace=clamp(player.speed+2+car.rivalId*.7,20,38);
      // Work back from each bend's safe speed using v² = v_corner² + 2ad.
      // Leave 8 m for steering response instead of braking for the entire approach.
      let target=clamp(pace-gap*.12,14,38);
      for(let s=0;s<=65;s+=5){
        const curvature=Math.abs(car.route.at(near.s+s).curvature);
        if(curvature>0)target=Math.min(target,Math.sqrt(12/curvature+2*14*Math.max(0,s-8)));
      }
      car.botInput={steer,gas:car.speed<target,brake:car.speed>target+1.5};car.update(dt,car.botInput);
    }
    const cars=[player,...this.racers];
    for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)resolveCarContact(cars[i],cars[j]);
  }
  position(player){return 1+this.racers.filter(car=>car.finished||car.distance>player.distance).length;}
}

// Two tire-sized circles per chassis form a simple capsule for car-to-car bumps.
export function resolveCarContact(a,b){
  if(a.finished||b.finished||a.crashed||b.crashed||Math.abs(a.y-b.y)>1.8||Math.hypot(a.x-b.x,a.z-b.z)>5) return false;
  const oldPositions=[[a.x,a.z],[b.x,b.z]];let hit=false;
  for(let pass=0;pass<2;pass++)for(const sa of [-1,1])for(const sb of [-1,1]){
    const ax=a.x+Math.sin(a.yaw)*sa*1.25,az=a.z+Math.cos(a.yaw)*sa*1.25,bx=b.x+Math.sin(b.yaw)*sb*1.25,bz=b.z+Math.cos(b.yaw)*sb*1.25;
    let nx=bx-ax,nz=bz-az;const d=Math.hypot(nx,nz),limit=2.3;if(d>=limit)continue;
    if(d<1e-7){nx=1;nz=0;}else{nx/=d;nz/=d;}
    const push=(limit-d)*.5;a.x-=nx*push;a.z-=nz*push;b.x+=nx*push;b.z+=nz*push;
    const closing=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz;
    if(closing<0){const impulse=-closing*.55;a.vx-=nx*impulse;a.vz-=nz*impulse;b.vx+=nx*impulse;b.vz+=nz*impulse;}
    hit=true;
  }
  if(hit)for(const [i,car] of [a,b].entries()){
    car.guardrails.collide(car,...oldPositions[i]);
    car.speed=Math.hypot(car.vx,car.vz);car.forwardSpeed=car.vx*Math.sin(car.yaw)+car.vz*Math.cos(car.yaw);
    const ground=car.surface.sample(car.x,car.z,car.y);if(car.grounded&&ground)car.y=ground.y;
    car.pose={...car.pose,x:car.x,y:car.y,z:car.z};car.impact=true;
  }
  return hit;
}
