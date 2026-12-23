import * as THREE from 'three';
import {roadPoint,surfaceRibbons} from './road-surface.js';
import {guardrailSegments} from './guardrails.js';

export function buildRoad(layout,track) {
  const group=new THREE.Group();group.name='Extended_3D_Track';const samples=layout.route.samples,half=layout.road_width_m/2;
  const palette={orbita_rosa:[0xae2385,0x18dde6],serra_de_barro:[0x975331,0xe4ad70],costa_pastel:[0xc9b58c,0xff92ba],caldeira_neon:[0x292235,0x18e4df]}[track.id];
  const road=new THREE.MeshStandardMaterial({color:palette[0],roughness:track.night?.48:.95,metalness:track.night?.13:0});
  const edge=new THREE.MeshStandardMaterial({color:palette[1],emissive:track.night?palette[1]:0,emissiveIntensity:track.night?1.6:0,roughness:.45});
  const side=new THREE.MeshStandardMaterial({color:track.id==='serra_de_barro'?0x603b28:0x171e37,roughness:.9});
  const point=roadPoint;
  function ribbon(left,right,leftY,rightY,material){const vertices=[];
    for(let i=0;i<samples.length-1;i++){const a=point(samples[i],left,leftY),b=point(samples[i+1],left,leftY),c=point(samples[i],right,rightY),d=point(samples[i+1],right,rightY);vertices.push(...a,...b,...c,...c,...b,...d);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  const earth=new THREE.MeshStandardMaterial({color:0x66523e,roughness:1,side:THREE.DoubleSide});
  for(const r of surfaceRibbons(layout))ribbon(r.left,r.right,r.leftY,r.rightY,r.kind==='road'?road:r.kind==='edge'?edge:earth);
  ribbon(-half-.3,-half-.3,-1.1,0,side);ribbon(half+.3,half+.3,0,-1.1,side);
  group.add(buildGuardrails(layout,track));
  const lineMaterial=new THREE.MeshStandardMaterial({color:track.night?0xfecafa:0xffffff,roughness:.8,transparent:true,opacity:.3,depthWrite:false});
  const marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.14,3).rotateX(-Math.PI/2),lineMaterial,Math.floor(layout.route.length_m/18));const d=new THREE.Object3D();
  for(let i=0;i<marks.count;i++){const p=samples[Math.min(samples.length-1,Math.round(i*18/layout.route.length_m*(samples.length-1)))];d.position.set(...p.position_m);d.position.y+=.035;d.rotation.y=p.yaw_rad;d.scale.set(1,1,1);d.updateMatrix();marks.setMatrixAt(i,d.matrix);}group.add(marks);
  if(track.night){
    const count=Math.floor(layout.route.length_m/190),rings=new THREE.InstancedMesh(new THREE.TorusGeometry(half+3,.095,6,48),new THREE.MeshStandardMaterial({color:palette[1],emissive:palette[1],emissiveIntensity:2,roughness:.25}),count);
    for(let i=0;i<count;i++){const p=samples[Math.round((i*190+100)/layout.route.length_m*(samples.length-1))];d.position.set(...p.position_m);d.position.y+=5.5;d.rotation.set(0,p.yaw_rad,(i%2?1:-1)*.15);d.scale.set(1,1,1);d.updateMatrix();rings.setMatrixAt(i,d.matrix);}group.add(rings);
  }
  if(track.id==='costa_pastel'||track.id==='caldeira_neon'){
    const count=Math.floor(layout.route.length_m/45),pillars=new THREE.InstancedMesh(new THREE.CylinderGeometry(.6,.9,1,6),side,count);
    for(let i=0;i<count;i++){const p=samples[Math.round(i*45/layout.route.length_m*(samples.length-1))],height=p.position_m[1];d.position.set(p.position_m[0],height/2-1,p.position_m[2]);d.rotation.set(0,0,0);d.scale.set(1,height,1);d.updateMatrix();pillars.setMatrixAt(i,d.matrix);}pillars.castShadow=true;group.add(pillars);
  }
  return group;
}

function buildGuardrails(layout,track){
  const group=new THREE.Group();group.name='Solid_Curve_Guardrails';
  const segments=guardrailSegments(layout),dummy=new THREE.Object3D(),up=new THREE.Vector3(0,0,1);
  const metal=new THREE.MeshStandardMaterial({color:0xa2b5ce,metalness:.6,roughness:.35});
  const neon=new THREE.MeshStandardMaterial({color:track.night?0xffd95e:0xfff4b2,emissive:track.night?0xffb72b:0,emissiveIntensity:track.night?1.8:0,roughness:.45});
  const beams=new THREE.InstancedMesh(new THREE.BoxGeometry(.26,.24,1),metal,segments.length*2);
  const stripe=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,.065,1),neon,segments.length);
  const postSegments=segments.filter((_,i)=>Math.floor(i/2)%3===0),posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,1.28,.28),metal,postSegments.length);
  for(let i=0;i<segments.length;i++){
    const {a,b}=segments[i],delta=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=delta.length();
    dummy.quaternion.setFromUnitVectors(up,delta.normalize());dummy.scale.set(1,1,length+.08);
    for(let j=0;j<2;j++){dummy.position.set((a[0]+b[0])/2,(a[1]+b[1])/2+.45+j*.55,(a[2]+b[2])/2);dummy.updateMatrix();beams.setMatrixAt(i*2+j,dummy.matrix);}
    dummy.position.y+=.16;dummy.updateMatrix();stripe.setMatrixAt(i,dummy.matrix);
  }
  dummy.quaternion.identity();dummy.scale.set(1,1,1);
  for(let i=0;i<postSegments.length;i++){const a=postSegments[i].a;dummy.position.set(a[0],a[1]+.6,a[2]);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);}
  beams.castShadow=posts.castShadow=true;beams.receiveShadow=posts.receiveShadow=true;
  group.add(beams,stripe,posts);return group;
}
