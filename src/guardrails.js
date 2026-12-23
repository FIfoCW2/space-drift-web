import {roadPoint} from './road-surface.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function guardrailSegments(layout){
  const config=layout.guardrails;if(!config?.enabled)return [];
  const samples=layout.route.samples,length=layout.route.length_m,lead=config.lead_m??65,trail=config.trail_m??25,threshold=config.curvature_threshold??.0035;
  const curved=samples.filter(p=>Math.abs(p.curvature_inv_m)>=threshold).map(p=>p.s_m);
  const protectedAt=s=>curved.some(c=>{let d=c-s;if(layout.closed_loop)d=((d+length/2)%length+length)%length-length/2;return d>=-trail&&d<=lead;});
  const segments=[];
  for(let i=0;i<samples.length-1;i++){
    const a=samples[i],b=samples[i+1];if(!protectedAt((a.s_m+b.s_m)/2))continue;
    for(const side of [-1,1])segments.push({a:roadPoint(a,side*(layout.road_width_m/2+.04)),b:roadPoint(b,side*(layout.road_width_m/2+.04)),side,s:a.s_m});
  }
  return segments;
}
export class Guardrails {
  constructor(layout){this.segments=guardrailSegments(layout);}
  collide(car,oldX,oldZ){
    let hit=false;
    // Resolve only physical contact with the metal rail; never change steering/yaw.
    for(let pass=0;pass<2;pass++)for(const {a,b} of this.segments){
      if(car.x<Math.min(a[0],b[0])-2.7||car.x>Math.max(a[0],b[0])+2.7||car.z<Math.min(a[2],b[2])-2.7||car.z>Math.max(a[2],b[2])+2.7)continue;
      const dx=b[0]-a[0],dz=b[2]-a[2],l2=dx*dx+dz*dz;
      const t=clamp(((car.x-a[0])*dx+(car.z-a[2])*dz)/l2,0,1),x=a[0]+dx*t,z=a[2]+dz*t,y=a[1]+(b[1]-a[1])*t;
      if(car.y<y-.65||car.y>y+1.4)continue;
      let nx=car.x-x,nz=car.z-z,dist=Math.hypot(nx,nz);
      if(dist>2.7)continue;
      const before=(oldX-a[0])*dz-(oldZ-a[2])*dx,after=(car.x-a[0])*dz-(car.z-a[2])*dx;
      if(before*after<0){const sign=Math.sign(before),len=Math.sqrt(l2);nx=sign*dz/len;nz=-sign*dx/len;dist=-dist;}
      else if(dist>1e-8){nx/=dist;nz/=dist;}else {const len=Math.sqrt(l2),sign=Math.sign(before)||1;nx=sign*dz/len;nz=-sign*dx/len;}
      const radius=Math.abs(nx*Math.cos(car.yaw)-nz*Math.sin(car.yaw))*1.12+Math.abs(nx*Math.sin(car.yaw)+nz*Math.cos(car.yaw))*2.4+.13;
      if(dist>=radius)continue;
      car.x+=nx*(radius-dist);car.z+=nz*(radius-dist);
      const normalSpeed=car.vx*nx+car.vz*nz;
      if(normalSpeed<0){car.vx-=nx*normalSpeed*1.1;car.vz-=nz*normalSpeed*1.1;car.vx*=.985;car.vz*=.985;}
      hit=true;
    }
    return hit;
  }
}
