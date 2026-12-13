class Meter {
  constructor(){
    this.bass=this.mid=this.high=this.energy=this.beat=this.flux=0
    this.peak=.24
    this.resetTempo()
    this.wave=new Float32Array(2048)
    this.bins=new Uint8Array(1024)
    this.prev=new Uint8Array(1024)
  }
  resetTempo(){
    this.last=-1
    this.intervals=[]
    this.tempo=100
  }
  observeOnset(now){
    const gap=now-this.last
    if(this.last>=0 && gap>.23 && gap<1.6){
      // Fold subdivision intervals into a practical movement tempo.
      let bpm=60/gap
      while(bpm<72)bpm*=2
      while(bpm>168)bpm/=2
      // Ambiguous double-time hats should not double the environment speed.
      if(bpm>=144 && Math.abs(this.tempo-bpm/2)<Math.abs(this.tempo-bpm))bpm/=2
      this.intervals.push(bpm)
      if(this.intervals.length>11)this.intervals.shift()
      const sorted=this.intervals.slice().sort((a,b)=>a-b)
      if(sorted.length>=3)this.tempo+=.25*(sorted[Math.floor(sorted.length/2)]-this.tempo)
    }else this.intervals.length=0
    this.last=now
  }
  update(dt,now,rate,sensitivity,strength){
    const avg=(l,h)=>{
      let start=Math.max(1,Math.round(l*2048/rate)),end=Math.min(1024,Math.round(h*2048/rate)),v=0
      for(let i=start;i<end;i++) v+=this.bins[i]**2
      return Math.sqrt(v/Math.max(1,end-start))/255
    }
    let rms=0,attack=0
    for(let x of this.wave)rms+=x*x
    rms=Math.sqrt(rms/2048)
    this.peak=Math.max(.035,rms,this.peak*Math.exp(-dt*.52))
    for(let i=1;i<500;i++)attack+=Math.max(0,this.bins[i]-this.prev[i])/500
    this.prev.set(this.bins)
    this.beat*=Math.exp(-dt*6)
    if(this.prime){attack=0;this.prime=false}
    if(now-this.last>.235 && attack>Math.max(.85,this.flux*1.55) && rms>.004){
      this.beat=Math.min(1,attack/6)*strength*sensitivity
      this.observeOnset(now)
    }
    this.flux+=(attack-this.flux)*(1-Math.exp(-dt*3))
    const gain=Math.min(1.85,.38/this.peak)**.45
    const smooth=(key,target)=>{
      this[key]+=(Math.min(1.35,target*sensitivity)-this[key])*(1-Math.exp(-dt*(target>this[key]?19:7)))
    }
    smooth('energy',rms/this.peak)
    smooth('bass',avg(35,190)*gain)
    smooth('mid',avg(190,2200)*gain*1.4)
    smooth('high',avg(2200,13000)*gain*2.2)
  }
}
class Engine {
  constructor(player){this.player=player;this.m=new Meter()}
  discontinuity(){
    this.m=new Meter()
    this.m.prime=true
    if(this.an)this.an.smoothingTimeConstant=0
  }
  async play(){
    if(!this.ctx){
      const c=this.ctx=new AudioContext()
      this.an=c.createAnalyser()
      this.an.fftSize=2048
      this.an.smoothingTimeConstant=.46
      this.an.minDecibels=-92
      this.an.maxDecibels=-15
      this.out=c.createMediaStreamDestination()
      this.gain=c.createGain()
      c.createMediaElementSource(this.player).connect(this.an).connect(this.gain).connect(c.destination)
      this.an.connect(this.out)
      this.volume(this.level)
    }
    await this.ctx.resume()
    await this.player.play()
  }
  volume(x){this.level=x;if(this.gain)this.gain.gain.setTargetAtTime(x,this.ctx.currentTime,.01)}
  read(dt,t,s){
    if(this.an){
      this.an.getByteFrequencyData(this.m.bins)
      this.an.getFloatTimeDomainData(this.m.wave)
      this.an.smoothingTimeConstant=Math.pow(.46,dt*60)
      this.m.update(dt,t,this.ctx.sampleRate,s.sense,s.beats)
    }
    return this.m
  }
}
