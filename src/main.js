import './style.css';
import { World } from './render.js';
import { Race, clamp } from './physics.js';
import { TRACKS, asset } from './tracks.js';
import { EngineAudio } from './audio.js';
import {RivalGrid,RIVAL_COLORS} from './rivals.js';

const $=id=>document.getElementById(id),fmt=n=>Math.floor(n).toLocaleString('pt-BR');
const timeString=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${(t%60).toFixed(1).padStart(4,'0')}`;
function read(key,fallback){try{return JSON.parse(localStorage.getItem('space-drift:'+key))??fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem('space-drift:'+key,JSON.stringify(value));}catch{/* Private browsers can refuse persistence. */}}
let selected=clamp(Number(read('track',0))||0,0,3),mode='menu',race=null,loading=true,loadId=0,countdown=0,accumulator=0,lastTime=0,lastHud=0,introDone=false;
let world,rivals=null,keys=new Set(),touchGas=false,touchBrake=false,dragSteer=0,controlMode='keys',dragPointer=null,lastAngle=0;
const audio=new EngineAudio(),best=read('records-manual',{});const input={steer:0,gas:false,brake:false,handbrake:false};
const savedQuality=read('quality',innerWidth<700?'medium':'high');$('quality').value=['high','medium','low'].includes(savedQuality)?savedQuality:'high';
$('assistance').value=read('assistance','light')==='off'?'off':'light';
document.body.classList.add('menu-mode');
function endIntro(){if(introDone)return;introDone=true;document.body.classList.add('intro-done');$('intro-sequence').setAttribute('aria-hidden','true');$('skip-intro').tabIndex=-1;}
$('skip-intro').addEventListener('click',endIntro);setTimeout(endIntro,matchMedia('(prefers-reduced-motion: reduce)').matches?900:4300);

TRACKS.forEach((track,i)=>{
  const button=document.createElement('button');button.className='track-option';button.style.setProperty('--track',track.color);button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',`${track.name}, ${track.caption}`);
  button.innerHTML=`<img src="${asset(`tracks/${track.id}/preview.svg`)}" alt="" /><span><strong>${track.name}</strong><small>${track.caption}</small></span><i class="track-check" aria-hidden="true"></i>`;
  button.addEventListener('click',()=>chooseTrack(i));$('track-options').appendChild(button);
});
function menuSelection(){const track=TRACKS[selected];document.documentElement.style.setProperty('--track',track.color);[...$('track-options').children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===selected)));$('track-count').textContent=`0${selected+1} / 04`;$('track-best').textContent=`SEU RECORDE · ${best[track.id]?fmt(best[track.id].score):'—'}`;}
function showError(error){console.error(error);$('loading').hidden=true;$('error-screen').hidden=false;$('error-message').textContent='Confira sua conexão e tente novamente. O jogo precisa de um navegador com WebGL 2 e aceleração gráfica ativada.';}
async function chooseTrack(index){
  if(mode!=='menu')return;selected=(index+4)%4;save('track',selected);menuSelection();if(!world)return;
  const token=++loadId;loading=true;$('track-distance').textContent='CARREGANDO…';$('start-button').disabled=true;$('start-button').textContent='PREPARANDO A PISTA…';$('loading').hidden=false;
  try{const layout=await world.setTrack(TRACKS[selected],text=>{if(token===loadId)$('loading-text').textContent=text;});if(token!==loadId||!layout)return;
    race=new Race(layout,{assistance:$('assistance').value});rivals=new RivalGrid(layout,race);race.pose=race.route.at(65);world.carPoseYaw=race.pose.yaw;$('track-distance').textContent=`${(layout.route.length_m/1000).toFixed(1).replace('.',',')} KM · CERCA DE 1 MIN`;
    loading=false;$('loading').hidden=true;$('start-button').disabled=false;$('start-button').textContent='ENTRAR NA ÓRBITA';drawMap();
  }catch(error){if(token===loadId)showError(error);}
}
function resetInputs(){keys.clear();touchGas=touchBrake=false;dragSteer=0;dragPointer=null;controlMode='keys';$('gas-pedal').classList.remove('pressed');$('brake-pedal').classList.remove('pressed');}
function begin(){if(loading||!world?.ready)return;endIntro();closeDialogs();resetInputs();race=new Race(world.layout,{assistance:$('assistance').value});rivals=new RivalGrid(world.layout,race);world.resetEffects();world.carPoseYaw=race.pose.yaw;mode='countdown';countdown=3;accumulator=0;$('menu').hidden=true;$('hud').hidden=false;$('countdown').hidden=false;$('countdown').textContent='3';document.body.classList.remove('menu-mode');document.body.classList.add('racing');$('race-track').textContent=TRACKS[selected].name.toUpperCase();updateHUD();}
function recover(){if(!race||!['playing','countdown'].includes(mode))return;resetInputs();race.resetCar();world.resetEffects();updateHUD();}
$('reset-car-button').addEventListener('click',recover);
function pause(){if(mode!=='playing'&&mode!=='countdown')return;pause.previous=mode;mode='paused';resetInputs();$('pause-dialog').showModal();}
function resume(){if(mode!=='paused')return;$('pause-dialog').close();mode=pause.previous||'playing';accumulator=0;}
function closeDialogs(){for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();}
function menu(){closeDialogs();resetInputs();mode='menu';$('menu').hidden=false;$('hud').hidden=true;$('countdown').hidden=true;document.body.classList.add('menu-mode');document.body.classList.remove('racing');chooseTrack(selected);}
function finish(){mode='results';const old=best[TRACKS[selected].id];const record=!old||race.score>old.score;if(record){best[TRACKS[selected].id]={score:Math.floor(race.score),time:race.time};save('records-manual',best);}
  $('result-eyebrow').textContent=record?'NOVO RECORDE PESSOAL':'ÓRBITA COMPLETA';$('result-title').textContent=race.score>12000?'Você domina a gravidade.':race.score>2000?'Isso é fazer de lado.':'Cada curva é um começo.';
  $('result-score').textContent=fmt(race.score);$('result-position').textContent=`CHEGADA · ${rivals.position(race)}º / 3`;$('result-time').textContent=`TEMPO ${timeString(race.time)}`;$('result-combo').textContent=`COMBO MÁX. ×${race.bestCombo}`;$('results-dialog').showModal();resetInputs();}

$('start-button').addEventListener('click',begin);$('pause-button').addEventListener('click',pause);$('resume-button').addEventListener('click',resume);$('restart-button').addEventListener('click',begin);$('again-button').addEventListener('click',begin);$('menu-button').addEventListener('click',menu);$('results-menu-button').addEventListener('click',menu);$('retry-button').addEventListener('click',()=>location.reload());
$('pause-dialog').addEventListener('cancel',event=>{event.preventDefault();resume();});$('results-dialog').addEventListener('cancel',event=>{event.preventDefault();menu();});
$('help-button').addEventListener('click',()=>{$('help-dialog').showModal();});document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
$('sound-button').addEventListener('click',async()=>{try{const on=await audio.toggle();$('sound-button').textContent=on?'SOM ON':'SOM OFF';$('sound-button').setAttribute('aria-pressed',String(on));$('sound-button').setAttribute('aria-label',on?'Desativar som':'Ativar som');}catch{ $('sound-button').textContent='SEM ÁUDIO'; }});
$('fullscreen-button').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{/* Fullscreen is optional on embedded browsers. */}});
$('assistance').addEventListener('change',()=>save('assistance',$('assistance').value));
$('quality').addEventListener('change',()=>{save('quality',$('quality').value);world?.setQuality($('quality').value);});

window.addEventListener('keydown',event=>{
  if(event.target instanceof HTMLSelectElement||event.target instanceof HTMLInputElement)return;
  const code=event.code;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code))event.preventDefault();
  if(!introDone&&(code==='Enter'||code==='Space'||code==='Escape')){endIntro();return;}
  if($('help-dialog').open)return;
  if(mode==='menu'&&!event.repeat){if(code==='ArrowRight'||code==='KeyD')chooseTrack(selected+1);if(code==='ArrowLeft'||code==='KeyA')chooseTrack(selected-1);if(code==='Enter')begin();return;}
  if((code==='Escape'||code==='KeyP')&&!event.repeat){event.preventDefault();mode==='paused'?resume():pause();return;}
  if(code==='KeyR'&&!event.repeat){recover();return;}
  if(code==='KeyC'&&!event.repeat&&world){world.cameraMode=1-world.cameraMode;}
  if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(code))controlMode='keys';keys.add(code);
});
window.addEventListener('keyup',event=>keys.delete(event.code));window.addEventListener('blur',()=>{resetInputs();pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInputs();pause();}});
let lastWheel=0;window.addEventListener('wheel',event=>{if(event.ctrlKey||document.querySelector('dialog[open]'))return;if(event.target.closest('select'))return;
  if(mode==='menu'&&event.target.closest('#track-options')){if(performance.now()-lastWheel>260&&Math.abs(event.deltaY)>8){lastWheel=performance.now();chooseTrack(selected+Math.sign(event.deltaY));}}
  else if(mode==='playing'){event.preventDefault();controlMode='drag';dragSteer=clamp(dragSteer+event.deltaY*.002,-1,1);}
},{passive:false});
const knob=$('knob-control');
function pointerAngle(e){const r=knob.getBoundingClientRect();return Math.atan2(e.clientX-(r.left+r.width/2),(r.top+r.height*.54)-e.clientY);}
knob.addEventListener('pointerdown',event=>{if(!['playing','countdown'].includes(mode))return;knob.setPointerCapture(event.pointerId);dragPointer=event.pointerId;lastAngle=pointerAngle(event);dragSteer=race?.steer||0;controlMode='drag';});
knob.addEventListener('pointermove',event=>{if(event.pointerId!==dragPointer)return;const angle=pointerAngle(event);const delta=Math.atan2(Math.sin(angle-lastAngle),Math.cos(angle-lastAngle));dragSteer=clamp(dragSteer+delta/(Math.PI/2),-1,1);lastAngle=angle;});
for(const name of ['pointerup','pointercancel','lostpointercapture'])knob.addEventListener(name,()=>{dragPointer=null;});
for(const [id,type] of [['gas-pedal','gas'],['brake-pedal','brake']]){const button=$(id);button.addEventListener('pointerdown',e=>{button.setPointerCapture(e.pointerId);if(type==='gas')touchGas=true;else touchBrake=true;button.classList.add('pressed');});for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,()=>{if(type==='gas')touchGas=false;else touchBrake=false;button.classList.remove('pressed');});}
function getInput(){input.steer=controlMode==='drag'?dragSteer:((keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0))*.72;input.gas=touchGas||keys.has('KeyW')||keys.has('ArrowUp');input.brake=touchBrake||keys.has('KeyS')||keys.has('ArrowDown');input.handbrake=keys.has('Space');return input;}

function updateHUD(){if(!race)return;$('score').textContent=fmt(race.score);$('speed').textContent=Math.round(race.speed*3.6);$('speed-fill').style.width=`${race.speed/38*100}%`;$('timer').textContent=timeString(race.time);$('position-label').textContent=`${rivals?.position(race)||1}º / 3 CARROS`;$('lap-label').textContent=race.route.closed?`VOLTA ${race.lap} / ${race.laps}`:'SUBIDA AO TOPO';$('combo').textContent=race.state==='green'?`COMBO ×${race.combo} · DRIFT PERFEITO`:'ENCONTRE O VERDE';
  const labels={neutral:'SIGA O VERDE',green:'DRIFT PERFEITO',amber:'DIREÇÃO ERRADA',red:'RODOU!'};const colors={neutral:'#c9d7eb',green:'#46f578',amber:'#f5a028',red:'#ff4d62'};$('wheel-caption').textContent=labels[race.state];$('wheel-caption').style.color=colors[race.state];knob.setAttribute('aria-valuenow',Math.round(race.steer*90));
  $('reset-car-button').textContent=race.crashed?'VOLTAR À PISTA · R':'REPOSICIONAR · R';$('reset-car-button').classList.toggle('needs-recovery',race.crashed);$('toast').textContent=race.crashed?'FORA DA PISTA':race.state==='red'?'RODOU!':race.state==='green'&&race.combo>=3?`NO FLUXO · ×${race.combo}`:'';$('toast').style.color=colors[race.state];$('progress-label').textContent=`${Math.floor(race.progress*100)}% DO PERCURSO`;drawMap();
}
function drawMap(){if(!race)return;const canvas=$('minimap'),ctx=canvas.getContext('2d'),points=race.route.samples;ctx.clearRect(0,0,320,240);let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;for(const p of points){minX=Math.min(minX,p.position_m[0]);maxX=Math.max(maxX,p.position_m[0]);minZ=Math.min(minZ,p.position_m[2]);maxZ=Math.max(maxZ,p.position_m[2]);}const scale=Math.min(265/(maxX-minX||1),185/(maxZ-minZ||1));const tx=x=>160+(x-(minX+maxX)/2)*scale,tz=z=>120-(z-(minZ+maxZ)/2)*scale;
  ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(tx(p.position_m[0]),tz(p.position_m[2])):ctx.moveTo(tx(p.position_m[0]),tz(p.position_m[2])));ctx.strokeStyle='#030712aa';ctx.lineWidth=15;ctx.stroke();ctx.strokeStyle='#b5c8e077';ctx.lineWidth=5;ctx.stroke();for(const [i,car] of (rivals?.racers||[]).entries()){ctx.fillStyle=RIVAL_COLORS[i];ctx.beginPath();ctx.arc(tx(car.x),tz(car.z),5,0,Math.PI*2);ctx.fill();}ctx.fillStyle=TRACKS[selected].color;ctx.beginPath();ctx.arc(tx(race.pose.x),tz(race.pose.z),7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.stroke();}

function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-lastTime)/1000||0,.05);lastTime=now;
  if(mode==='countdown'){countdown-=dt;$('countdown').textContent=countdown>0?String(Math.ceil(countdown)):'VAI!';if(countdown<-.55){mode='playing';$('countdown').hidden=true;accumulator=0;}}
  if(mode==='playing'&&race){accumulator+=dt;getInput();while(accumulator>=1/60){race.update(1/60,input);rivals?.update(1/60,race);accumulator-=1/60;}if(race.finished)finish();}
  if(world){world.update(mode==='paused'?0:dt,race,mode,input,rivals?.racers||[]);world.draw(!['menu','results'].includes(mode));}
  audio.update(race?.speed||0,!!race?.drifting,mode==='playing');if(now-lastHud>75){lastHud=now;updateHUD();}
}
window.addEventListener('resize',()=>world?.resize());
async function boot(){try{world=new World($('world'),$('quality').value);await world.loadCar();await chooseTrack(selected);requestAnimationFrame(frame);}catch(error){showError(error);}}
menuSelection();boot();

// Read-only diagnostics used by smoke tests and by performance troubleshooting.
window.spaceDrift={getState:()=>({mode,track:TRACKS[selected].id,loading,speed:race?.speed||0,score:race?.score||0,distance:race?.distance||0,progress:race?.progress||0,feedback:race?.state,steer:race?.steer,target:race?.target,spins:race?.spins||0,crashed:!!race?.crashed,position:race?{x:race.x,y:race.y,z:race.z,yaw:race.yaw}:null,assistance:race?.assistance,assistSteer:race?.assistSteer,carCount:1+(rivals?.racers.length||0),rivals:rivals?.racers.map(r=>({x:r.x,y:r.y,z:r.z,speed:r.speed,distance:r.distance,finished:r.finished})),positionInRace:rivals&&race?rivals.position(race):1,roadWidth:world?.layout?.road_width_m,guardrailSegments:race?.guardrails.segments.length,grounded:race?.grounded,renderCalls:world?.renderer.info.render.calls,triangles:world?.renderer.info.render.triangles,quality:world?.quality})};
