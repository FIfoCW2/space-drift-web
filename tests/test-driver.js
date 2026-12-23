import {clamp,angleDelta,steeringAngle} from '../src/physics.js';

// Test driver only. At 38 m/s a full stop at 24 m/s² takes about 30 m.
export function driveLap(car){
  const near=car.route.nearest(car.x,car.z),look=12+car.speed*.55;
  const p=car.route.at(near.s+look);
  const alpha=angleDelta(car.yaw,Math.atan2(p.x-car.x,p.z-car.z));
  const steer=clamp(-Math.atan(2*Math.sin(alpha)*2.65/look)/steeringAngle(car.speed),-1,1);
  let curvature=.001;
  for(let s=0;s<=30;s+=5)curvature=Math.max(curvature,Math.abs(car.route.at(near.s+s).curvature));
  const desired=Math.min(38,Math.sqrt(11/curvature));
  return {steer,gas:car.speed<desired,brake:car.speed>desired+2};
}
