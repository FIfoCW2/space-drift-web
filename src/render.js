import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { asset } from './tracks.js';
import { damp, angleDelta, steeringAngle } from './physics.js';
import { buildRoad } from './road.js';
import {createStarfield,createPlanetSky} from './celestial.js';

const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const COLORS = { neutral: 0x293648, green: 0x46f578, amber: 0xf5a028, red: 0xff4d62 };
const loader = new GLTFLoader();
const cache = new Map();
async function model(url) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url).catch(e => { cache.delete(url); throw e; }));
  return (await cache.get(url)).scene;
}

export class World {
  constructor(canvas, quality='high') {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x090d19); this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .85; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 1, .1, 1800);
    this.camera.position.set(7,22,0);
    const pmrem = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(room, .04); this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = .5; room.dispose(); pmrem.dispose();
    this.hemi = new THREE.HemisphereLight(0xc2d8ff,0x1c1930,1.5); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xd4c7ff,3);this.sun.castShadow=true;
    this.sun.shadow.camera.left=-30;this.sun.shadow.camera.right=30;this.sun.shadow.camera.top=30;this.sun.shadow.camera.bottom=-30;
    this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=170;this.sun.shadow.bias=-.0002;this.sun.shadow.normalBias=.06;
    this.scene.add(this.sun,this.sun.target);
    this.rim = new THREE.DirectionalLight(0x3ffff0,1.1);this.rim.position.set(-20,15,-20);this.scene.add(this.rim);
    this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene,this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1,1),.28,.4,1.3);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
    this.wheelScene = new THREE.Scene(); this.wheelCamera = new THREE.OrthographicCamera(-.29,.29,.29,-.29,.01,10);this.wheelCamera.position.set(0,.015,2);
    this.wheelScene.add(new THREE.HemisphereLight(0xecf7ff,0x263151,1.0));
    const wl=new THREE.DirectionalLight(0xffffff,2.2);wl.position.set(-1,2,3);this.wheelScene.add(wl);
    this.car = new THREE.Group();this.car.rotation.order='YXZ';this.scene.add(this.car);this.carPoseYaw=0;this.lookTarget=V();this.wheelNodes=[];this.steerNodes=[];
    this.cameraMode=0;this.ready=false;this.trackToken=0;this.time=0;this.particleCursor=0;this.markCursor=0;this.particleTimer=0;this.markTimer=0;
    this.makeSky();this.makeParticles();this.makeMarks();this.setQuality(quality);this.resize();
    this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  async loadCar() {
    const [source,wheel] = await Promise.all([model(asset('car.glb')),model(asset('steering.glb'))]);
    const car=source.clone(true); this.car.add(car);
    const materialCache=new Map();car.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;
      const mats=Array.isArray(o.material)?o.material:[o.material];const mapped=mats.map(m=>{
        if(materialCache.has(m.name))return materialCache.get(m.name);
        const shiny=/Cyan|Magenta|Purple|Yellow|Lime/.test(m.name);
        const n=shiny?new THREE.MeshPhysicalMaterial({color:m.color,roughness:.34,metalness:.12,clearcoat:.45,clearcoatRoughness:.2}):m.clone();
        if(/Glass/.test(m.name)){n.roughness=.08;n.metalness=.75;}
        if(/Headlight/.test(m.name)){n.emissive.set(0xffe9ba);n.emissiveIntensity=3;}
        if(/Taillight/.test(m.name)){n.emissive.set(0xff1742);n.emissiveIntensity=2.5;this.tailMat=n;}
        n.name=m.name;materialCache.set(m.name,n);return n;});o.material=Array.isArray(o.material)?mapped:mapped[0];
    });
    this.wheelNodes=['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR'].map(n=>car.getObjectByName(n));
    this.steerNodes=['Steer_FL','Steer_FR'].map(n=>car.getObjectByName(n));this.body=car.getObjectByName('Body');
    this.headlights=[];
    for(const x of [-.65,.65]){const light=new THREE.SpotLight(0xd9faff,50,40,.42,.65,1.3);light.position.set(x,.85,2);light.target.position.set(x,.1,18);this.car.add(light,light.target);this.headlights.push(light);}
    this.underGlow=new THREE.PointLight(0x04e6ed,9,6,1.7);this.underGlow.position.set(0,.25,0);this.car.add(this.underGlow);
    this.wheelKit=wheel.clone(true);this.wheelScene.add(this.wheelKit);this.wheelPivot=this.wheelKit.getObjectByName('SteeringWheel_Pivot');
    this.guideLEDs=[];this.pilot=null;
    this.wheelKit.traverse(o=>{if(!o.isMesh)return;
      if(/^Guide_LED_\d+$/.test(o.name)){o.material=o.material.clone();this.guideLEDs.push(o);}
      if(o.name==='DriftStatus_Light'){o.material=o.material.clone();this.pilot=o;}
      if(/SW_/.test(o.name)){const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){m.roughness=.4;m.metalness=.12;}}
    });
    this.makeRivals(car);this.ready=true;
  }
  makeRivals(source){
    this.rivalModels=[
      {paint:0xff8543,accent:0x532a82,roof:0x202940,rim:0xffdf78},
      {paint:0xaff044,accent:0x136c97,roof:0x196b80,rim:0xcaf6ff}
    ].map((palette,i)=>{
      const root=new THREE.Group();root.name=`Rival_Car_${i+1}`;root.rotation.order='YXZ';root.visible=false;const car=source.clone(true),materials=new Map();
      car.traverse(o=>{if(!o.isMesh)return;const copy=m=>{if(materials.has(m.uuid))return materials.get(m.uuid);const n=m.clone();if(/Cyan/.test(n.name))n.color.set(palette.paint);if(/Magenta/.test(n.name))n.color.set(palette.accent);if(/Purple/.test(n.name))n.color.set(palette.roof);if(/Yellow|Lime/.test(n.name))n.color.set(palette.rim);materials.set(m.uuid,n);return n;};o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);});
      root.add(car);this.scene.add(root);
      return {root,snap:true,wheels:['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR'].map(n=>car.getObjectByName(n)),steering:['Steer_FL','Steer_FR'].map(n=>car.getObjectByName(n)),body:car.getObjectByName('Body')};
    });
  }
  updateRivals(dt,rivals,mode){
    for(let i=0;i<this.rivalModels.length;i++){
      const visual=this.rivalModels[i],car=rivals[i];visual.root.visible=!!car&&mode!=='menu';if(!visual.root.visible)continue;
      const p=car.pose,target=V(p.x,p.y+.025,p.z);
      if(visual.snap){visual.root.position.copy(target);visual.root.rotation.set(-(p.pitch||0),p.yaw,0,'YXZ');visual.snap=false;}
      else {visual.root.position.lerp(target,1-Math.exp(-dt*24));visual.root.rotation.y+=angleDelta(visual.root.rotation.y,p.yaw)*(1-Math.exp(-dt*24));visual.root.rotation.x=damp(visual.root.rotation.x,-(p.pitch||0),10,dt);}
      for(const wheel of visual.wheels)if(wheel)wheel.rotation.x+=car.forwardSpeed*dt/.37;
      for(const steer of visual.steering)if(steer)steer.rotation.y=-car.steer*steeringAngle(car.speed);
      if(visual.body)visual.body.rotation.z=damp(visual.body.rotation.z,-car.steer*Math.min(car.speed/100,.10),6,dt);
    }
  }
  makeSky() {
    this.skyMaterial=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color(0x05081e)},bottom:{value:new THREE.Color(0x271244)}},vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 bottom;varying vec3 vP;void main(){float h=normalize(vP).y;gl_FragColor=vec4(mix(bottom,top,smoothstep(-.2,.75,h)),1.);#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
    // Shader directives need their own lines.
    this.skyMaterial.fragmentShader=this.skyMaterial.fragmentShader.replace(';#include',';\n#include');
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),this.skyMaterial);this.sky.renderOrder=-100;this.scene.add(this.sky);
    this.stars=createStarfield();this.planets=createPlanetSky();this.scene.add(this.stars,this.planets);
  }

  makeParticles() {
    this.particles=Array.from({length:160},()=>({life:0,pos:V(),velocity:V(),max:1,size:1}));
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(480),3));g.setAttribute('alpha',new THREE.Float32BufferAttribute(new Float32Array(160),1));g.setAttribute('pointSize',new THREE.Float32BufferAttribute(new Float32Array(160),1));
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixelRatio:{value:1}},vertexShader:'attribute float alpha;attribute float pointSize;varying float vAlpha;uniform float pixelRatio;void main(){vAlpha=alpha;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(pointSize*250.*pixelRatio/-p.z,1.,150.);gl_Position=projectionMatrix*p;}',fragmentShader:'varying float vAlpha;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.5)*vAlpha;gl_FragColor=vec4(.72,.83,.9,a);}' });
    this.smoke=new THREE.Points(g,m);this.smoke.frustumCulled=false;this.scene.add(this.smoke);
  }
  makeMarks() {
    this.marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.25,.7).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x0d1021,transparent:true,opacity:.32,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),360);
    this.markDummy=new THREE.Object3D();this.markDummy.scale.setScalar(0);this.markDummy.updateMatrix();for(let i=0;i<360;i++)this.marks.setMatrixAt(i,this.markDummy.matrix);this.marks.frustumCulled=false;this.scene.add(this.marks);
  }
  async setTrack(track,onProgress=()=>{}) {
    const token=++this.trackToken;onProgress('Montando '+track.name+'…');
    const response=await fetch(asset(`tracks/${track.id}/layout.json`),{cache:'no-cache'});if(!response.ok)throw new Error('Não foi possível carregar a pista.');
    const layout=await response.json();const keys=[...new Set(layout.instances.filter(i=>!['water_tile_40m','lava_tile_40m','smoke_cluster'].includes(i.asset)).map(i=>i.asset))];
    const loaded=new Map(await Promise.all(keys.map(async key=>[key,await model(asset(`tracks/${track.id}/meshes/${key}.glb`))])));
    if(token!==this.trackToken)return null;
    const batches=new Map(),group=new THREE.Group();
    for(const instance of layout.instances){if(!loaded.has(instance.asset))continue;const source=loaded.get(instance.asset);source.updateMatrixWorld(true);
      const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...instance.position_m),new THREE.Quaternion().setFromAxisAngle(V(0,1,0),instance.yaw_rad),new THREE.Vector3(...instance.scale));
      source.traverse(o=>{if(!o.isMesh)return;const material=o.material;const key=material.uuid;
        if(!batches.has(key))batches.set(key,{geometries:[],material:this.trackMaterial(material,track),road:instance.role==='road'});
        const geometry=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(matrix,o.matrixWorld));
        // GLBs are rigid and untextured; normalize the attributes before batching.
        for(const name of Object.keys(geometry.attributes))if(!['position','normal'].includes(name))geometry.deleteAttribute(name);
        batches.get(key).geometries.push(geometry.index?geometry.toNonIndexed():geometry);
      });
    }
    for(const b of batches.values()){const merged=mergeGeometries(b.geometries,false);if(!merged)throw new Error('Falha ao montar o cenário.');const mesh=new THREE.Mesh(merged,b.material);mesh.receiveShadow=true;mesh.castShadow=!b.road;group.add(mesh);for(const g of b.geometries)g.dispose();}
    if(this.trackGroup){this.scene.remove(this.trackGroup);this.trackGroup.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}
    if(layout.generated_web)group.add(buildRoad(layout,track));
    this.trackGroup=group;this.scene.add(group);this.track=track;this.layout=layout;
    this.skyMaterial.uniforms.top.value.set(track.sky);this.skyMaterial.uniforms.bottom.value.set(track.fog);this.stars.visible=track.night;this.planets.visible=track.night;
    this.scene.fog=new THREE.FogExp2(track.fog,track.night?.0022:.0038);
    this.hemi.color.set(track.night?0xa5baff:0xd2e8ff);this.hemi.groundColor.set(track.ground);this.hemi.intensity=track.ambient;
    this.sun.color.set(track.sun);this.sun.intensity=track.intensity;this.rim.intensity=track.night?1.3:.5;
    this.rim.color.set(track.night?0x16c8ed:0xb5dcfa);this.scene.environmentIntensity=track.night?.22:.4;
    this.bloom.strength=track.night?.3:.12;
    this.water=null;this.waterShader=null;
    if(['costa_pastel','caldeira_neon'].includes(track.id))this.addSurface(track);
    if(track.id==='serra_de_barro')this.addMountains();
    this.resetEffects();return layout;
  }
  trackMaterial(material,track) {
    const m=material.clone(),n=m.name.toLowerCase();
    if(n.endsWith('_road')){m.roughness=track.night?.37:.92;m.metalness=track.night?.22:0;}
    else m.roughness=.72;
    if(track.night&&/edge|glow|crystal|beacon|star|checkpoint/.test(n)){m.emissive.copy(m.color);m.emissiveIntensity=1.2;m.roughness=.35;}
    return m;
  }
  addSurface(track) {
    const lava=track.id==='caldeira_neon';const material=new THREE.MeshStandardMaterial({color:lava?0x9c1b05:0x1caeb9,roughness:lava?.6:.24,metalness:lava?.15:.65,emissive:lava?0xff2905:0x00303c,emissiveIntensity:lava?1.7:.15});
    material.onBeforeCompile=shader=>{shader.uniforms.uTime={value:0};this.waterShader=shader;shader.vertexShader='uniform float uTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.z += sin(position.x*.12+uTime*.7)*cos(position.y*.1+uTime*.3)*.18;');shader.fragmentShader='uniform float uTime;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat waves=sin(vViewPosition.x*.7+uTime)*sin(vViewPosition.z*.5+uTime*.4);diffuseColor.rgb *= .93+waves*.07;');};
    this.water=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800,80,80),material);this.water.rotation.x=-Math.PI/2;this.water.position.y=lava?-1.2:-.05;this.water.receiveShadow=true;this.trackGroup.add(this.water);
  }
  addMountains() {
    const material=new THREE.MeshStandardMaterial({color:0x646c73,roughness:1,flatShading:true});const geometry=new THREE.ConeGeometry(1,1,5);
    const mountains=new THREE.InstancedMesh(geometry,material,30),dummy=new THREE.Object3D();
    for(let i=0;i<30;i++){const a=i/30*Math.PI*2,r=230+(i%5)*24,h=45+(i*37%75);dummy.position.set(Math.cos(a)*r+24,-30+h/2,Math.sin(a)*r+100);dummy.scale.set(55+i%3*20,h,60);dummy.rotation.y=i*2.4;dummy.updateMatrix();mountains.setMatrixAt(i,dummy.matrix);}
    this.trackGroup.add(mountains);
  }
  setQuality(level) {
    this.quality=level;this.renderer.shadowMap.enabled=level!=='low';const size=level==='high'?2048:1024;
    if(this.sun){this.sun.shadow.mapSize.set(size,size);if(this.sun.shadow.map){this.sun.shadow.map.dispose();this.sun.shadow.map=null;}}
    this.post=level==='high';this.resize();
  }
  resize() {
    this.width=innerWidth;this.height=innerHeight;const cap=this.quality==='high'?Math.min(2,devicePixelRatio):this.quality==='medium'?Math.min(1.5,devicePixelRatio):1;
    this.renderer.setPixelRatio(cap);this.renderer.setSize(this.width,this.height,false);this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(cap);this.composer.setSize(this.width,this.height);this.smoke.material.uniforms.pixelRatio.value=cap;
  }
  resetEffects() { for(const visual of this.rivalModels||[])visual.snap=true;for(const p of this.particles)p.life=0;this.markDummy.scale.setScalar(0);this.markDummy.updateMatrix();for(let i=0;i<360;i++)this.marks.setMatrixAt(i,this.markDummy.matrix);this.marks.instanceMatrix.needsUpdate=true;this.snapCamera=true; }
  update(dt,race,mode,input={},rivals=[]) {
    this.time+=dt; if(!race||!this.ready)return;
    const p=race.pose,yaw=p.yaw,menu=mode==='menu'||mode==='results';
    const actual=V(p.x,p.y+.025,p.z);
    if(this.snapCamera||menu){this.car.position.copy(actual);this.carPoseYaw=yaw;this.cameraYaw=yaw;this.car.rotation.x=-(p.pitch||0);}
    else {this.car.position.lerp(actual,1-Math.exp(-dt*24));this.carPoseYaw+=angleDelta(this.carPoseYaw,yaw)*(1-Math.exp(-dt*24));this.car.rotation.x=damp(this.car.rotation.x,-(p.pitch||0),10,dt);}
    const position=this.car.position;this.car.rotation.y=this.carPoseYaw;
    if(this.body)this.body.rotation.z=damp(this.body.rotation.z,-race.steer*Math.min(race.speed/100,.10),6,dt);
    for(const wheel of this.wheelNodes)if(wheel)wheel.rotation.x+=(race.forwardSpeed||0)*dt/.37;
    for(const steer of this.steerNodes)if(steer)steer.rotation.y=-race.steer*steeringAngle(race.speed);
    if(this.tailMat)this.tailMat.emissiveIntensity=input.brake||input.handbrake?5:2;
    for(const light of this.headlights)light.intensity=this.track.night?75:8;
    this.underGlow.intensity=this.track.night?6:1.5;
    this.sun.position.copy(position).add(V(-24,45,25));this.sun.target.position.copy(position);
    let cameraPos,look;
    if(menu){const a=this.reducedMotion?.75:.75+Math.sin(this.time*.12)*.28;const r=10;cameraPos=position.clone().add(V(Math.sin(a)*r,4.2,Math.cos(a)*r));look=position.clone().add(V(0,.6,0));this.camera.fov=43;}
    else {const travel=race.speed>3&&race.forwardSpeed>0?Math.atan2(race.vx,race.vz):yaw;this.cameraYaw=(this.cameraYaw??yaw)+angleDelta(this.cameraYaw??yaw,travel)*(1-Math.exp(-dt*3));const back=this.cameraMode?5.2:10.8,h=this.cameraMode?2.8:5.4;cameraPos=position.clone().add(V(-Math.sin(this.cameraYaw)*back,h,-Math.cos(this.cameraYaw)*back));look=position.clone().add(V(Math.sin(this.cameraYaw)*3.5,1,Math.cos(this.cameraYaw)*3.5));this.camera.fov=58+race.speed*.16;}
    if(this.snapCamera){this.camera.position.copy(cameraPos);this.lookTarget.copy(look);this.snapCamera=false;}
    else {this.camera.position.lerp(cameraPos,1-Math.exp(-dt*(menu?3:7)));this.lookTarget.lerp(look,1-Math.exp(-dt*9));}
    this.camera.lookAt(this.lookTarget);this.camera.updateProjectionMatrix();this.sky.position.copy(this.camera.position);this.stars.position.copy(this.camera.position);this.planets.position.copy(this.camera.position);
    if(this.waterShader)this.waterShader.uniforms.uTime.value=this.time;
    this.updateParticles(dt,race,mode);this.updateRivals(dt,rivals,mode);
    if(this.wheelPivot){this.wheelPivot.rotation.z=-race.steer*Math.PI/2;
      for(const led of this.guideLEDs){const angle=Number(led.name.slice(-2))*10;const delta=Math.atan2(Math.sin((angle-race.target*90)*Math.PI/180),Math.cos((angle-race.target*90)*Math.PI/180));const lit=Math.abs(delta)<=20*Math.PI/180&&mode!=='menu';led.material.color.set(lit?0x46f578:0x1e2a40);led.material.emissive.set(lit?0x46f578:0x000000);led.material.emissiveIntensity=lit?.8:0;}
      if(this.pilot){this.pilot.material.color.set(COLORS[race.state]);this.pilot.material.emissive.set(COLORS[race.state]);this.pilot.material.emissiveIntensity=race.state==='neutral'?0:1;}
    }
  }
  updateParticles(dt,race,mode) {
    const emitting=mode==='playing'&&race.speed>6&&(race.drifting||race.spin>0);this.particleTimer+=dt;this.markTimer+=dt;
    if(emitting&&this.particleTimer>.025){this.particleTimer=0;for(const sign of [-1,1]){const p=this.particles[this.particleCursor++%160];p.life=p.max=.65+Math.random()*.45;p.size=.65;p.pos.copy(this.car.localToWorld(V(sign*.95,.25,-1.35)));p.velocity.set((Math.random()-.5)*.8,.6+Math.random(),(Math.random()-.5)*.8);}}
    if(emitting&&this.markTimer>.045){this.markTimer=0;for(const sign of [-1,1]){const pos=this.car.localToWorld(V(sign*.95,0,-1.35));this.markDummy.position.copy(pos);this.markDummy.position.y+=.04;this.markDummy.rotation.copy(this.car.rotation);this.markDummy.scale.set(1,1,Math.min(2,race.speed*.045+.3));this.markDummy.updateMatrix();this.marks.setMatrixAt(this.markCursor++%360,this.markDummy.matrix);}this.marks.instanceMatrix.needsUpdate=true;}
    const positions=this.smoke.geometry.attributes.position,alphas=this.smoke.geometry.attributes.alpha,sizes=this.smoke.geometry.attributes.pointSize;
    for(let i=0;i<160;i++){const p=this.particles[i];p.life=Math.max(0,p.life-dt);if(p.life>0){p.pos.addScaledVector(p.velocity,dt);p.size+=dt*.95;}positions.setXYZ(i,p.pos.x,p.pos.y,p.pos.z);alphas.setX(i,p.life/p.max*.32);sizes.setX(i,p.size);}
    positions.needsUpdate=alphas.needsUpdate=sizes.needsUpdate=true;
  }
  draw(showWheel=false) {
    this.renderer.setViewport(0,0,this.width,this.height);this.renderer.setScissorTest(false);this.renderer.autoClear=true;
    if(this.post)this.composer.render();else this.renderer.render(this.scene,this.camera);
    if(showWheel&&this.wheelKit){const el=document.getElementById('knob-control'),r=el.getBoundingClientRect();
      this.renderer.autoClear=false;this.renderer.clearDepth();this.renderer.setViewport(r.x,this.height-r.bottom+10,r.width,r.height-18);this.renderer.setScissor(r.x,this.height-r.bottom+10,r.width,r.height-18);this.renderer.setScissorTest(true);this.renderer.render(this.wheelScene,this.wheelCamera);this.renderer.setScissorTest(false);this.renderer.autoClear=true;}
  }
}
