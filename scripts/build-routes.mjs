import { Curve, Vector3 } from 'three';
import { readFileSync,writeFileSync } from 'node:fs';
const defs={
 orbita_rosa:{closed:true,color:'#f536b9',points:[[0,18,0],[0,26,100],[60,40,175],[150,44,180],[230,25,120],[250,15,20],[190,25,-60],[260,44,-140],[160,55,-220],[60,32,-185],[-30,20,-230],[-110,12,-140],[-90,18,-45]],props:['asteroid_small','asteroid_large','floating_rock_island'],landmark:'ringed_planet'},
 serra_de_barro:{closed:false,color:'#f8ac64',points:[[0,8,0],[0,14,110],[80,30,180],[180,48,140],[240,32,40],[325,24,100],[350,40,235],[270,60,310],[150,75,285],[90,58,370],[160,45,465],[280,68,500],[370,90,415],[460,110,470],[470,95,620],[360,120,690],[290,145,640]],props:['pine_tree','rock_small','boulder_stack'],landmark:'summit_flag'},
 costa_pastel:{closed:true,color:'#78e2ce',points:[[0,9,0],[20,15,100],[105,25,140],[200,8,85],[260,7,-25],[195,17,-105],[85,30,-70],[45,18,-160],[-65,10,-180],[-130,6,-75],[-90,16,10]],props:['coral_island','palm_tree','buoy'],landmark:'coral_rock_arch'},
 caldeira_neon:{closed:true,color:'#ff8159',points:[[0,16,0],[0,30,110],[90,45,170],[180,22,100],[165,10,0],[230,20,-90],[180,42,-210],[70,48,-230],[90,23,-115],[-25,12,-105],[-90,32,-200],[-170,50,-160],[-180,26,-40],[-85,16,30]],props:['basalt_spire','crystal_cluster','volcanic_rock'],landmark:'volcano'}
};
const ROAD_WIDTH=33;
const TARGET_LENGTH=2200;
const APEX_CURVATURE_FACTOR=1.5;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
class SmoothRoute extends Curve {
 constructor(points,closed,blend){
  super();this.points=closed?points:[points[0],points[0],...points,points.at(-1),points.at(-1)];
  this.closed=closed;this.blend=blend;this.arcLengthDivisions=5000;
 }
 getPoint(u,target=new Vector3()){
  const count=this.closed?this.points.length:this.points.length-3;
  const trim=this.closed?0:1-this.blend;
  const v=trim+u*(count-2*trim),i=Math.min(count-1,Math.floor(v)),t=v-i;
  // Round the two ends of each straight with a compact cubic blend. A span
  // of 1 is the original uniform B-spline. Shorter spans keep C2 continuity
  // and the apex tangent, increasing the apex curvature in inverse proportion.
  const left=Math.max(0,this.blend-t)**3/(6*this.blend**2);
  const right=Math.max(0,this.blend-1+t)**3/(6*this.blend**2);
  const weights=[left,1-t-2*left+right,t+left-2*right,right];target.set(0,0,0);
  for(let j=0;j<4;j++){const idx=this.closed?(i+j-1+this.points.length)%this.points.length:i+j;target.addScaledVector(this.points[idx],weights[j]);}return target;
 }
}
function makeRoute(def){
 const scaled=(scale,blend)=>new SmoothRoute(def.points.map(([x,y,z])=>new Vector3(x*scale,y,z*scale)),def.closed,blend);
 let scale=1;
 for(let i=0;i<4;i++)scale*=TARGET_LENGTH/scaled(scale,1).getLength();
 // Length normalization also changes horizontal radii. Compensate for it
 // when setting the corner span, leaving elevations and total length intact.
 const cornerSize=scale/APEX_CURVATURE_FACTOR;
 for(let i=0;i<6;i++)scale*=TARGET_LENGTH/scaled(scale,cornerSize/scale).getLength();
 return scaled(scale,cornerSize/scale);
}
for(const [id,def] of Object.entries(defs)){
 const curve=makeRoute(def);
 const positions=curve.getSpacedPoints(1100),samples=[];let length=0,lastYaw=0;
 for(let i=0;i<positions.length;i++){const t=i/(positions.length-1),tangent=curve.getTangentAt(Math.min(.999999,Math.max(.000001,t)));const raw=Math.atan2(tangent.x,tangent.z);const yaw=i?lastYaw+angle(lastYaw,raw):raw;if(i)length+=positions[i].distanceTo(positions[i-1]);samples.push({s_m:length,position_m:positions[i].toArray(),yaw_rad:yaw,curvature_inv_m:0});lastYaw=yaw;}
 if(def.closed)samples.at(-1).yaw_rad=samples[0].yaw_rad+Math.PI*2*Math.round((samples.at(-1).yaw_rad-samples[0].yaw_rad)/(Math.PI*2));
 for(let i=0;i<samples.length;i++){let a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)];samples[i].curvature_inv_m=angle(a.yaw_rad,b.yaw_rad)/Math.max(.001,b.s_m-a.s_m);}
 if(def.closed){const c=angle(samples.at(-2).yaw_rad,samples[1].yaw_rad)/(samples[1].s_m+length-samples.at(-2).s_m);samples[0].curvature_inv_m=c;samples.at(-1).curvature_inv_m=c;}
 const at=s=>samples[Math.min(samples.length-1,Math.round(s/length*(samples.length-1)))];const instances=[];
 const add=(asset,p,yaw=0,scale=[1,1,1],role='scenery')=>instances.push({id:`${id}_${instances.length}_${asset}`,asset,position_m:p,yaw_rad:yaw,scale,role});
 for(let s=24,j=0;s<length-15;s+=24,j++){const p=at(s),sign=j%2?1:-1,r=ROAD_WIDTH/2+12+(j*7%19),v=p.position_m;const x=v[0]+Math.cos(p.yaw_rad)*r*sign,z=v[2]-Math.sin(p.yaw_rad)*r*sign;let y=v[1]-(id==='serra_de_barro'?5: id==='orbita_rosa'?4:8);const key=def.props[j%def.props.length];if(id==='costa_pastel'&&key==='coral_island')y=-1; if(id==='costa_pastel'&&key==='buoy')y=0;if(id==='costa_pastel'&&key==='palm_tree'){add('coral_island',[x,-1,z],j*.9,[1.8,Math.max(1,(y+1)/3),1.8]);}
  const size=.8+(j%5)*.18;add(key,[x,y,z],j*1.7,[size,size,size]);
  if(j%4===0&&Math.abs(p.curvature_inv_m)>.003)add('chevron_sign',[v[0]-Math.cos(p.yaw_rad)*(ROAD_WIDTH/2+3)*Math.sign(p.curvature_inv_m),v[1],v[2]+Math.sin(p.yaw_rad)*(ROAD_WIDTH/2+3)*Math.sign(p.curvature_inv_m)],p.yaw_rad,[1,1,1],'roadside');
 }
 for(const s of [8,length*.25,length*.5,length*.75]){const p=at(s);add(s===8?'start_finish_gate':'checkpoint_gate',p.position_m,p.yaw_rad,[ROAD_WIDTH/10.3,1,1],'checkpoint_visual');}
 const landmark=at(id==='serra_de_barro'?length-5:length*.36);let pos=[...landmark.position_m];if(id!=='serra_de_barro'){pos[0]+=id==='orbita_rosa'?200:65;pos[2]+=id==='orbita_rosa'?220:35;pos[1]+=id==='orbita_rosa'?120:-22;}add(def.landmark,pos,0,id==='orbita_rosa'?[5.5,5.5,5.5]:[2,2,2],'landmark');
 const start=at(8);const layout={schema_version:2,track_id:id,mode:def.closed?'circuit':'hillclimb',closed_loop:def.closed,generated_web:true,race_laps:1,road_width_m:ROAD_WIDTH,guardrails:{enabled:true,lead_m:65,trail_m:25,curvature_threshold:.0035},estimated_clean_run_seconds:60,coordinate_system:'+Y up, +Z forward, meters',instances,route:{length_m:length,samples},spawn:{position_m:start.position_m,yaw_rad:start.yaw_rad,road_s_m:8},checkpoints:[.25,.5,.75].map((v,i)=>({index:i,s_m:length*v,width_m:ROAD_WIDTH})),finish:{s_m:def.closed?8:length-4,behavior:def.closed?'complete_lap_after_all_checkpoints':'finish_run'}};
 writeFileSync(new URL(`../public/assets/tracks/${id}/layout.json`,import.meta.url),JSON.stringify(layout));
 const xs=positions.map(p=>p.x),zs=positions.map(p=>p.z),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs),scale=Math.min(540/(maxX-minX),260/(maxZ-minZ));const path=positions.filter((_,i)=>i%4===0).map((p,i)=>`${i?'L':'M'}${(320+(p.x-(maxX+minX)/2)*scale).toFixed(2)},${(180-(p.z-(maxZ+minZ)/2)*scale).toFixed(2)}`).join(' ');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><radialGradient id="bg"><stop stop-color="${def.color}" stop-opacity=".18"/><stop offset="1" stop-color="#080e21"/></radialGradient><filter id="glow"><feGaussianBlur stdDeviation="7"/></filter></defs><rect width="640" height="360" fill="#080e21"/><rect width="640" height="360" fill="url(#bg)"/><path d="${path}" fill="none" stroke="${def.color}" stroke-width="14" opacity=".4" filter="url(#glow)"/><path d="${path}" fill="none" stroke="${def.color}" stroke-width="5" stroke-linecap="round"/><circle cx="${320+(start.position_m[0]-(maxX+minX)/2)*scale}" cy="${180-(start.position_m[2]-(maxZ+minZ)/2)*scale}" r="7" fill="#efff71"/></svg>`;
 writeFileSync(new URL(`../public/assets/tracks/${id}/preview.svg`,import.meta.url),svg);
 console.log(id,Math.round(length)+'m',instances.length+' props','altitude',Math.min(...positions.map(p=>p.y)).toFixed(0),Math.max(...positions.map(p=>p.y)).toFixed(0));
}
