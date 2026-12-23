import {RoadSurface} from './road-surface.js';
import {Guardrails} from './guardrails.js';
export const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
export const damp = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
export const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
export const steeringAngle = speed => .5/(1+speed*.1);
export const targetForCurvature = (c,speed=25) => clamp(-Math.atan(c*2.65)/steeringAngle(speed),-.9,.9);

export class Route {
  constructor(layout){this.samples=layout.route.samples;this.length=layout.route.length_m;this.closed=layout.closed_loop;}
  at(s){s=this.closed?((s%this.length)+this.length)%this.length:clamp(s,0,this.length-.0001);let lo=0,hi=this.samples.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(this.samples[mid].s_m<=s)lo=mid;else hi=mid;}
    const a=this.samples[lo],b=this.samples[hi],t=clamp((s-a.s_m)/Math.max(.0001,b.s_m-a.s_m),0,1);
    return {x:a.position_m[0]+(b.position_m[0]-a.position_m[0])*t,y:a.position_m[1]+(b.position_m[1]-a.position_m[1])*t,z:a.position_m[2]+(b.position_m[2]-a.position_m[2])*t,yaw:a.yaw_rad+angleDelta(a.yaw_rad,b.yaw_rad)*t,curvature:a.curvature_inv_m+(b.curvature_inv_m-a.curvature_inv_m)*t,pitch:Math.atan2(b.position_m[1]-a.position_m[1],Math.hypot(b.position_m[0]-a.position_m[0],b.position_m[2]-a.position_m[2])),s};
  }
  nearest(x,z){let best=null,bestD=Infinity;
    for(let i=0;i<this.samples.length-1;i++){const a=this.samples[i],b=this.samples[i+1],dx=b.position_m[0]-a.position_m[0],dz=b.position_m[2]-a.position_m[2];const t=clamp(((x-a.position_m[0])*dx+(z-a.position_m[2])*dz)/(dx*dx+dz*dz||1),0,1),px=a.position_m[0]+dx*t,pz=a.position_m[2]+dz*t,d=(x-px)**2+(z-pz)**2;if(d<bestD){bestD=d;best={i,t,px,pz};}}
    const a=this.samples[best.i],b=this.samples[best.i+1],p=this.at(a.s_m+(b.s_m-a.s_m)*best.t);p.distance=Math.sqrt(bestD);p.offset=(x-p.x)*Math.cos(p.yaw)-(z-p.z)*Math.sin(p.yaw);return p;
  }
}

// Tire forces and solid collisions move the car. Optional light assistance adds
// bounded steering input; road support only affects vertical contact.
export class Race {
  constructor(layout,{assistance='off',environment=null}={}){this.layout=layout;this.assistance=assistance;this.route=environment?.route||new Route(layout);this.surface=environment?.surface||new RoadSurface(layout);this.guardrails=environment?.guardrails||new Guardrails(layout);this.start=layout.spawn.road_s_m;this.laps=1;this.total=this.route.closed?this.route.length:layout.finish.s_m-this.start;
    this.distance=0;this.score=0;this.combo=1;this.bestCombo=1;this.driftTime=0;this.time=0;this.finished=false;this.state='neutral';this.spins=0;this.spin=0;this.wasSpinning=false;
    this.checkpoint=0;this.gates=[this.route.length*.25,this.route.length*.5,this.route.length*.75,this.route.closed?this.start:layout.finish.s_m].map(s=>this.route.at(s));this.lastSafeS=this.start;this.resetCar(true);
  }
  resetCar(initial=false){const p=this.route.at(initial?this.start:this.lastSafeS);p.y=this.surface.sample(p.x,p.z,p.y)?.y??p.y;this.x=p.x;this.y=p.y;this.z=p.z;this.yaw=p.yaw;this.vx=0;this.vz=0;this.verticalSpeed=0;this.yawRate=0;this.speed=0;this.forwardSpeed=0;this.steer=0;this.assistSteer=0;this.target=0;this.slip=0;this.grounded=true;this.crashed=false;this.offroad=false;this.spin=0;this.state='neutral';this.drifting=false;this.wasSpinning=false;this.reversing=false;this.offset=0;this.combo=1;this.driftTime=0;this.pose={...p};this.previousS=p.s;}
  update(dt,input){if(this.finished)return;dt=clamp(dt,0,1/30);this.time+=dt;if(this.crashed)return;
    const oldX=this.x,oldZ=this.z,oldY=this.y;const previousGround=this.surface.sample(oldX,oldZ,oldY);const driver=clamp(input.steer||0,-1,1);
    this.assistSteer=0;
    if(this.assistance==='light'&&this.grounded&&!this.offroad&&!this.reversing&&this.speed>4){
      const advice=this.route.at(this.previousS+6+this.speed*.35);
      const correction=targetForCurvature(advice.curvature,this.speed)*.22-angleDelta(this.yaw,advice.yaw)*.18+this.slip*.65+this.offset*.002;
      this.assistSteer=clamp(correction,-.14,.14)*(1-Math.abs(driver)*.65)*(input.handbrake?.15:1);
    }
    this.steer=damp(this.steer,clamp(driver+this.assistSteer,-1,1),7,dt);
    let forwardX=Math.sin(this.yaw),forwardZ=Math.cos(this.yaw);const f=this.vx*forwardX+this.vz*forwardZ;
    if(input.brake&&f<.5&&this.speed<2)this.reversing=true;else if(f>1)this.reversing=false;
    const desiredYaw=clamp(f*Math.tan(-this.steer*steeringAngle(this.speed))/2.65,-1.5,1.5);
    this.yawRate=damp(this.yawRate,this.grounded?desiredYaw:this.yawRate*.99,7,dt);this.yaw+=this.yawRate*dt;
    forwardX=Math.sin(this.yaw);forwardZ=Math.cos(this.yaw);const rightX=Math.cos(this.yaw),rightZ=-Math.sin(this.yaw);
    const forward=this.vx*forwardX+this.vz*forwardZ,lateral=this.vx*rightX+this.vz*rightZ;
    const grip=input.handbrake?1.5:this.offroad?2.5:7.5;
    const lateralAcceleration=this.grounded?clamp(-lateral*grip,input.handbrake?-9:-18,input.handbrake?9:18):0;
    const rolling=Math.abs(forward)>.1?Math.sign(forward)*.9:0;
    const motor=input.gas?13.5:0;
    const braking=input.brake?(forward>.5?-24:-7):0;
    const handbrake=input.handbrake?-Math.sign(forward)*10:0;
    const acceleration=this.grounded?motor+braking+handbrake-rolling-forward*this.speed*.004:0;
    this.vx+=(forwardX*acceleration+rightX*lateralAcceleration)*dt;this.vz+=(forwardZ*acceleration+rightZ*lateralAcceleration)*dt;
    this.speed=Math.hypot(this.vx,this.vz);const limit=input.brake&&forward<0?9:38;if(this.speed>limit){this.vx*=limit/this.speed;this.vz*=limit/this.speed;this.speed=limit;}
    if(this.grounded&&this.speed<.12&&!input.gas&&!input.brake){this.vx=this.vz=this.speed=0;}
    this.x+=this.vx*dt;this.z+=this.vz*dt;
    this.impact=this.guardrails.collide(this,oldX,oldZ);
    this.speed=Math.hypot(this.vx,this.vz);
    const near=this.route.nearest(this.x,this.z);this.offset=near.offset;
    const ground=this.surface.sample(this.x,this.z,oldY);
    this.offroad=!ground||ground.kind==='shoulder';
    if(this.grounded&&ground&&previousGround){
      // A grounded wheel follows the connected mesh, including climbs and seams.
      // Do not reject a rising surface merely because last frame's Y was lower.
      this.y=ground.y;this.verticalSpeed=dt>0?(this.y-oldY)/dt:0;
    }else {
      this.grounded=false;this.verticalSpeed-=9.81*dt;this.y+=this.verticalSpeed*dt;
      // Swept vertical contact catches a landing even when a frame crosses the road.
      if(ground&&oldY>=ground.y-.05&&this.y<=ground.y+.025){this.grounded=true;this.y=ground.y;this.verticalSpeed=0;}
    }
    if(this.y<near.y-14){this.crashed=true;this.vx=this.vz=this.speed=0;this.combo=1;this.driftTime=0;}
    this.forwardSpeed=this.vx*forwardX+this.vz*forwardZ;
    this.slip=this.speed>1?angleDelta(Math.atan2(this.vx,this.vz),this.yaw):0;
    // An actual loss of heading triggers red; no timer or scripted rotation.
    const spinning=!this.reversing&&this.speed>5&&Math.abs(this.slip)>1.25;
    this.spin=spinning?1:0;if(spinning&&!this.wasSpinning)this.spins++;this.wasSpinning=spinning;
    const advice=this.route.at(near.s+Math.max(6,this.speed*.35));
    this.target=damp(this.target,clamp(targetForCurvature(advice.curvature,this.speed)+this.slip*1.35,-.9,.9),5,dt);
    this.drifting=this.grounded&&!this.offroad&&this.speed>7&&Math.abs(this.slip)>.13&&Math.abs(this.slip)<1.15;
    const following=(this.vx*Math.sin(near.yaw)+this.vz*Math.cos(near.yaw))>3;
    const correct=this.drifting&&following&&Math.abs(this.steer-this.target)<.36;
    this.state=spinning?'red':correct?'green':this.speed>6&&(Math.abs(near.curvature)>.003||Math.abs(this.slip)>.13)?'amber':'neutral';
    if(correct){this.driftTime+=dt;this.combo=Math.min(5,1+Math.floor(this.driftTime/2));this.bestCombo=Math.max(this.bestCombo,this.combo);this.score+=this.speed*6*this.combo*dt;}else {this.driftTime=Math.max(0,this.driftTime-dt);this.combo=Math.max(1,1+Math.floor(this.driftTime/2));}
    if(this.grounded&&!this.offroad){this.lastSafeS=near.s;
      let delta=near.s-this.previousS;if(this.route.closed){if(delta>this.route.length/2)delta-=this.route.length;if(delta<-this.route.length/2)delta+=this.route.length;}
      if(Math.abs(delta)<Math.max(8,this.speed*dt*3))this.distance=clamp(this.distance+delta,0,this.total);
      const gate=this.gates[this.checkpoint];if(gate){const before=(oldX-gate.x)*Math.sin(gate.yaw)+(oldZ-gate.z)*Math.cos(gate.yaw),after=(this.x-gate.x)*Math.sin(gate.yaw)+(this.z-gate.z)*Math.cos(gate.yaw);const lateral=(this.x-gate.x)*Math.cos(gate.yaw)-(this.z-gate.z)*Math.sin(gate.yaw);
        if(before<0&&after>=0&&Math.abs(lateral)<this.layout.road_width_m/2&&Math.abs(this.y-gate.y)<2){this.checkpoint++;if(this.checkpoint===this.gates.length){this.finished=true;this.distance=this.total;}}
      }
    }
    this.previousS=near.s;this.pose={x:this.x,y:this.y,z:this.z,yaw:this.yaw,pitch:this.grounded?near.pitch*Math.cos(angleDelta(this.yaw,near.yaw)):0,curvature:near.curvature};
  }
  get lap(){return 1;}
  get progress(){return clamp(this.distance/this.total,0,1);}
}
