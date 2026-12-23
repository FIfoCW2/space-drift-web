export class EngineAudio {
  constructor(){this.enabled=false;this.ctx=null;}
  async toggle(){
    if(!this.ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
      this.ctx=new Audio();this.master=this.ctx.createGain();this.master.gain.value=0;this.master.connect(this.ctx.destination);
      this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=800;this.filter.connect(this.master);
      this.engine=this.ctx.createOscillator();this.engine.type='sawtooth';this.engine.frequency.value=45;this.engine.connect(this.filter);this.engine.start();
      const buffer=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      this.noise=this.ctx.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;this.noiseFilter=this.ctx.createBiquadFilter();this.noiseFilter.type='bandpass';this.noiseFilter.frequency.value=1200;this.noiseGain=this.ctx.createGain();this.noiseGain.gain.value=0;this.noise.connect(this.noiseFilter);this.noiseFilter.connect(this.noiseGain);this.noiseGain.connect(this.ctx.destination);this.noise.start();
    }
    await this.ctx.resume();this.enabled=!this.enabled;if(!this.enabled){this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.05);this.noiseGain.gain.setTargetAtTime(0,this.ctx.currentTime,.05);}return this.enabled;
  }
  update(speed,drifting,playing){if(!this.ctx||!this.enabled)return;const t=this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(38+speed*4.4,t,.08);this.filter.frequency.setTargetAtTime(350+speed*35,t,.1);this.master.gain.setTargetAtTime(playing?.018+speed*.0005:0,t,.08);this.noiseGain.gain.setTargetAtTime(playing&&drifting?.032:0,t,.09);
  }
}
