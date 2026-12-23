import * as THREE from 'three';

export function createStarfield(){
  const group=new THREE.Group();group.name='Expanded_Starfield';
  let seed=391;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),halo=ctx.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,'#fff');halo.addColorStop(.12,'#fff');halo.addColorStop(.3,'#bcd7ff99');halo.addColorStop(1,'#bcd7ff00');ctx.fillStyle=halo;ctx.fillRect(0,0,64,64);
  const texture=new THREE.CanvasTexture(canvas);
  for(const [count,size,opacity] of [[5600,4.2,.95],[180,10,.9]]){
    const positions=[],colors=[];
    for(let i=0;i<count;i++){const a=rand()*Math.PI*2,y=rand()*1.15-.17,r=Math.sqrt(1-y*y);positions.push(Math.cos(a)*r*720,y*720,Math.sin(a)*r*720);const c=new THREE.Color().setHSL(rand()<.16?.1:.55+rand()*.14,.18+rand()*.25,.72+rand()*.28);colors.push(c.r,c.g,c.b);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    group.add(new THREE.Points(geometry,new THREE.PointsMaterial({map:texture,size,vertexColors:true,transparent:true,opacity,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,toneMapped:false})));
  }
  return group;
}

export function createPlanetSky(){
  const group=new THREE.Group();group.name='Giant_Planets';
  const defs=[
    {p:[240,45,620],r:78,color:0x9375df,ring:0xffc38b,tilt:.55},
    {p:[-480,65,420],r:57,color:0x44c7d9},
    {p:[560,70,-230],r:66,color:0xe88e63,ring:0xf8b8e9,tilt:-.45},
    {p:[-150,75,-660],r:40,color:0x83a0e6},
    {p:[-80,42,680],r:19,color:0xfacaa1}
  ];
  for(let i=0;i<defs.length;i++){
    const def=defs[i],planet=new THREE.Group();planet.name=`Sky_Planet_${i+1}`;planet.position.set(...def.p);
    const geo=new THREE.SphereGeometry(def.r,28,16).toNonIndexed(),colors=[];
    const positions=geo.attributes.position;
    for(let face=0;face<positions.count;face+=3){const latitude=(positions.getY(face)+positions.getY(face+1)+positions.getY(face+2))/(3*def.r);const shade=.78+.16*Math.sin(latitude*18+i)+.06*Math.cos(latitude*43);const c=new THREE.Color(def.color).multiplyScalar(shade);for(let v=0;v<3;v++)colors.push(c.r,c.g,c.b);}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const body=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true,emissive:def.color,emissiveIntensity:.12,fog:false}));planet.add(body);
    const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(def.r*1.035,28,16),new THREE.MeshBasicMaterial({color:def.color,transparent:true,opacity:.08,side:THREE.BackSide,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}));planet.add(atmosphere);
    if(def.ring){const rings=new THREE.Group();rings.rotation.set(-1.05,def.tilt,.2);for(let band=0;band<4;band++){const ring=new THREE.Mesh(new THREE.RingGeometry(def.r*(1.3+band*.15),def.r*(1.42+band*.15),64),new THREE.MeshBasicMaterial({color:def.ring,side:THREE.DoubleSide,transparent:true,opacity:.55+band*.1,fog:false,depthWrite:false}));rings.add(ring);}planet.add(rings);}
    group.add(planet);
  }
  return group;
}
