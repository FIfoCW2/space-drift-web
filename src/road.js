import * as THREE from 'three';

export function buildRoad(layout,track) {
  const group=new THREE.Group();group.name='Extended_3D_Track';const samples=layout.route.samples,half=layout.road_width_m/2;
  const palette={orbita_rosa:[0xae2385,0x18dde6],serra_de_barro:[0x975331,0xe4ad70],costa_pastel:[0xc9b58c,0xff92ba],caldeira_neon:[0x292235,0x18e4df]}[track.id];
  const road=new THREE.MeshStandardMaterial({color:palette[0],roughness:track.night?.48:.95,metalness:track.night?.13:0});
  const edge=new THREE.MeshStandardMaterial({color:palette[1],emissive:track.night?palette[1]:0,emissiveIntensity:track.night?1.6:0,roughness:.45});
  const side=new THREE.MeshStandardMaterial({color:track.id==='serra_de_barro'?0x603b28:0x171e37,roughness:.9});
  function point(p,offset,down=0){return [p.position_m[0]+Math.cos(p.yaw_rad)*offset,p.position_m[1]+down,p.position_m[2]-Math.sin(p.yaw_rad)*offset];}
  function ribbon(left,right,leftY,rightY,material){const vertices=[];
    for(let i=0;i<samples.length-1;i++){const a=point(samples[i],left,leftY),b=point(samples[i+1],left,leftY),c=point(samples[i],right,rightY),d=point(samples[i+1],right,rightY);vertices.push(...a,...b,...c,...c,...b,...d);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  ribbon(-half,half,0,0,road);
  ribbon(-half-.3,-half,.025,.025,edge);ribbon(half,half+.3,.025,.025,edge);
  ribbon(-half-.3,-half-.3,-1.1,0,side);ribbon(half+.3,half+.3,0,-1.1,side);
  if(track.id==='serra_de_barro'){
    const earth=new THREE.MeshStandardMaterial({color:0x66523e,roughness:1,side:THREE.DoubleSide});
    ribbon(-34,-half-.3,-22,-.6,earth);ribbon(half+.3,34,-.6,-22,earth);
  }
  const lineMaterial=new THREE.MeshStandardMaterial({color:track.night?0xfecafa:0xffffff,roughness:.8,transparent:true,opacity:.3,depthWrite:false});
  const marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.14,3).rotateX(-Math.PI/2),lineMaterial,Math.floor(layout.route.length_m/18));const d=new THREE.Object3D();
  for(let i=0;i<marks.count;i++){const p=samples[Math.min(samples.length-1,Math.round(i*18/layout.route.length_m*(samples.length-1)))];d.position.set(...p.position_m);d.position.y+=.035;d.rotation.y=p.yaw_rad;d.scale.set(1,1,1);d.updateMatrix();marks.setMatrixAt(i,d.matrix);}group.add(marks);
  if(track.night){
    const count=Math.floor(layout.route.length_m/190),rings=new THREE.InstancedMesh(new THREE.TorusGeometry(8.2,.075,6,48),new THREE.MeshStandardMaterial({color:palette[1],emissive:palette[1],emissiveIntensity:2,roughness:.25}),count);
    for(let i=0;i<count;i++){const p=samples[Math.round((i*190+100)/layout.route.length_m*(samples.length-1))];d.position.set(...p.position_m);d.position.y+=5.5;d.rotation.set(0,p.yaw_rad,(i%2?1:-1)*.15);d.scale.set(1,1,1);d.updateMatrix();rings.setMatrixAt(i,d.matrix);}group.add(rings);
  }
  if(track.id==='costa_pastel'||track.id==='caldeira_neon'){
    const count=Math.floor(layout.route.length_m/45),pillars=new THREE.InstancedMesh(new THREE.CylinderGeometry(.6,.9,1,6),side,count);
    for(let i=0;i<count;i++){const p=samples[Math.round(i*45/layout.route.length_m*(samples.length-1))],height=p.position_m[1];d.position.set(p.position_m[0],height/2-1,p.position_m[2]);d.rotation.set(0,0,0);d.scale.set(1,height,1);d.updateMatrix();pillars.setMatrixAt(i,d.matrix);}pillars.castShadow=true;group.add(pillars);
  }
  return group;
}
