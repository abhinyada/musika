// Pure functions are also bundled into the offline analysis worker.
function createAnalyzer(){
function spectrumFeatures(spectrum,hz){
  const pitch=new Float64Array(12)
  let bass=0,mid=0,high=0,weight=0,centroid=0
  for(let i=1;i<spectrum.length-1&&i*hz<6000;i++){
    const f=i*hz,v=spectrum[i]
    if(f<35)continue
    weight+=v;centroid+=f*v
    if(f<190)bass+=v
    else if(f<1800)mid+=v
    else high+=v
    if(f>95&&f<1600&&v>spectrum[i-1]&&v>=spectrum[i+1]){
      const offset=.5*(spectrum[i+1]-spectrum[i-1])/(2*v-spectrum[i-1]-spectrum[i+1]+1e-12)
      pitch[Math.round(69+12*Math.log2((i+offset)*hz/440))%12]+=v
    }
  }
  // Compare root, fifth and third templates across all twelve pitch classes.
  let major=0,minor=0,total=1e-10,entropy=0
  for(let i=0;i<12;i++){
    total+=pitch[i]
    const base=pitch[i]+.75*pitch[(i+7)%12]
    major=Math.max(major,base+.85*pitch[(i+4)%12])
    minor=Math.max(minor,base+.85*pitch[(i+3)%12])
  }
  for(const value of pitch)if(value>0)entropy-=value/total*Math.log(value/total)
  weight+=1e-10
  return {density:entropy/Math.log(12),bass:bass/weight,mid:mid/weight,high:high/weight,
    bright:Math.min(1,centroid/weight/2100),harmony:Math.min(1,Math.max(-1,5*(major-minor)/total)),
    tonal:Math.max(major,minor)/total}
}
function makeFFT(blackman=false){
  const N=2048,half=N/2
  const re=new Float32Array(N),im=new Float32Array(N),bins=new Float32Array(half)
  const rev=[],win=[],cs=[],sn=[]
  for(let i=0;i<N;i++){
    let j=i,r=0
    for(let k=1;k<N;k*=2){r=r*2+(j&1);j>>=1}
    const angle=2*Math.PI*i/N
    rev.push(r);win.push(blackman?.42-.5*Math.cos(angle)+.08*Math.cos(2*angle):.5-.5*Math.cos(angle))
    cs.push(Math.cos(-2*Math.PI*i/N));sn.push(Math.sin(-2*Math.PI*i/N))
  }
  return (samples,start=0)=>{
    for(let i=0;i<N;i++){re[rev[i]]=(samples[start+i]||0)*win[i];im[i]=0}
    for(let step=1;step<N;step*=2){
      for(let j=0;j<N;j+=step*2)for(let i=0;i<step;i++){
        const k=i*half/step,l=j+i,r=l+step
        const x=cs[k]*re[r]-sn[k]*im[r],y=sn[k]*re[r]+cs[k]*im[r]
        re[r]=re[l]-x;im[r]=im[l]-y;re[l]+=x;im[l]+=y
      }
    }
    for(let i=0;i<half;i++)bins[i]=Math.sqrt(re[i]**2+im[i]**2)
    return bins
  }
}
function scanPCM(samples,rate){
  const N=2048,F=20,hop=Math.round(rate/F),fft=makeFFT()
  const seconds=[],hits=[],levels=[]
  let last=0
  for(let frame=0;frame*hop<samples.length;frame++){
    const start=frame*hop,sec=Math.floor(frame/F)
    let energy=0
    for(let i=0;i<hop&&start+i<samples.length;i++)energy+=samples[start+i]**2
    levels.push(10*Math.log10(energy/hop+1e-10))
    const rms=Math.sqrt(energy/hop)
    hits.push(Math.max(0,rms-last*1.06));last=rms
    if(frame%4!==0)continue
    const bins=fft(samples,start)
    const features=spectrumFeatures(bins,rate/N)
    const row=seconds[sec]??={count:0}
    row.count++
    for(const key in features)row[key]=(row[key]||0)+features[key]
  }
  const sorted=levels.slice().sort((a,b)=>a-b)
  const loud=sorted[Math.floor(sorted.length*.94)],floor=Math.max(loud-36,Math.min(loud-10,sorted[Math.floor(sorted.length*.08)]))
  for(let i=0;i<seconds.length;i++){
    const row=seconds[i]
    for(const key in row)if(key!=='count')row[key]/=row.count
    delete row.count
    const start=Math.max(0,(i-4)*F),end=Math.min(hits.length,(i+5)*F)
    const local=levels.slice(start,end).sort((a,b)=>a-b)
    row.range=Math.min(1,(local[Math.floor(local.length*.9)]-local[Math.floor(local.length*.1)])/24)
    let best=0,tempo=96
    for(let lag=7;lag<=17;lag++){
      let a=0,b=0,ab=0
      for(let j=start+lag;j<end;j++){
        const x=hits[j],y=hits[j-lag]
        a+=x*x;b+=y*y;ab+=x*y
      }
      const score=ab/Math.sqrt(a*b+1e-16)
      if(score>best){best=score;tempo=60*F/lag}
    }
    row.rhythm=best;row.tempo=tempo
    const attacks=hits.slice(i*F,(i+1)*F)
    row.attack=Math.min(1,Math.max(...attacks)*1.6/(10**(loud/20)+1e-6))
    const moment=levels.slice(i*F,(i+1)*F)
    row.energy=moment.reduce((v,d)=>v+Math.max(0,Math.min(1,(d-floor)/(loud-floor)))*Math.max(0,Math.min(1,(d+80)/28)),0)/moment.length
  }
  return seconds
}
return {scanPCM,spectrumFeatures,makeFFT}
}
const {scanPCM,spectrumFeatures,makeFFT}=createAnalyzer()
// Independent, continuously valued controls. Section markers never drive them.
function scoreCurve(rows,sensitivity=1){
  const clamp=x=>Math.max(0,Math.min(1,x))
  const scales={}
  for(const k of ['energy','bright','rhythm','bass','attack']){
    const sorted=rows.map(r=>r[k]).sort((a,b)=>a-b)
    const lo=sorted[Math.floor(rows.length*.12)],hi=sorted[Math.floor(rows.length*.88)]
    scales[k]=[.5*(hi+lo),Math.max(k==='bright'?.08:.17,hi-lo)]
  }
  const width=2.35-.74*sensitivity
  const avg=(center,sigma)=>{
    const s={}
    let sum=0
    for(let i=Math.max(0,Math.floor(center-3*sigma));i<=Math.min(rows.length-1,center+3*sigma);i++){
      const w=Math.exp(-.5*((center-i)/sigma)**2)
      sum+=w
      for(const k in rows[i])s[k]=(s[k]||0)+rows[i][k]*w
    }
    for(const k in s)s[k]/=sum
    return s
  }
  return rows.map((_,i)=>{
    const f=avg(i,width),before=avg(i-4,2.3),ahead=avg(i+3,1.9)
    for(const k in scales){
      const [center,span]=scales[k]
      const relative=clamp(.5+(f[k]-center)/span)
      f['local_'+k]=relative
    }
    const delta=.72*(ahead.energy-before.energy)+.2*(ahead.rhythm-before.rhythm)+.13*(ahead.bright-before.bright)
    f.rise=Math.tanh(delta*3.1)
    f.resolve=clamp((i/(Math.max(1,rows.length-1))-.84)*6.25)*(1-f.energy)
    return f
  })
}
function sampleCurve(curve,position){
  const x=Math.max(0,Math.min(curve.length-1,position-.5)),i=Math.floor(x),u=x-i
  const a=curve[Math.max(0,i-1)],b=curve[i],c=curve[Math.min(curve.length-1,i+1)],d=curve[Math.min(curve.length-1,i+2)]
  const out={}
  for(const k in b){
    const slope=(p,q)=>p*q>0?2*p*q/(p+q):0
    const v=slope(b[k]-a[k],c[k]-b[k]),w=slope(c[k]-b[k],d[k]-c[k])
    out[k]=b[k]+(c[k]-b[k])*u*u*(3-2*u)+u*(1-u)*((1-u)*v-u*w)
  }
  return out
}
function weatherScore(f){
  const clip=x=>Math.max(0,Math.min(1,x))
  const e=clip(.56*f.energy+.44*(f.local_energy??f.energy))
  const brightness=.52*f.bright+.48*(f.local_bright??f.bright)
  const pressure=.54*f.attack+.46*(f.local_attack??f.attack)
  const rhythm=.67*f.rhythm+.33*(f.local_rhythm??f.rhythm)
  const bass=.7*f.bass+.3*(f.local_bass??f.bass)
  const build=Math.max(0,f.rise),release=Math.max(0,-f.rise)
  const soft=clip((.66-e)*1.9),shade=clip(.46-brightness*.58-f.harmony*.79+.52*soft)
  const tension=clip(.26*f.density+.32*pressure+.38*build+.24*f.range+.19*bass-.25*release)
  const drive=clip(e*(.38+.52*rhythm+.38*pressure+.26*bass)+.19*build)
  const clear=clip(.86*f.resolve+.3*release+.38*Math.max(0,f.harmony))
  const cloud=clip(.07+.77*shade+.28*tension-.56*clear)
  const rain=clip((shade-.37)*1.67+.32*tension+.27*drive*drive-.95*clear)
  const warmth=clip(.15+.47*brightness+.36*e+.25*f.harmony+.46*clear-.36*rain)
  return {drive,cloud,rain,warmth,tension,wind:clip(.09+.54*tension+.47*drive+.18*build-.16*clear),
    depth:clip(.15+.54*e+.33*bass+.16*build),mist:clip(.09+.44*cloud+.26*soft+.15*clear),
    light:clip(.21+.43*e+.38*brightness+.3*clear-.19*rain),tempo:f.tempo}
}
function sectionPlan(rows,sensitivity=1){
  if(!rows.length)return []
  function average(start,end){
    const part=rows.slice(Math.max(0,start),Math.min(end,rows.length)),out={}
    for(const k in rows[0])out[k]=part.reduce((sum,f)=>sum+f[k],0)/Math.max(1,part.length)
    return out
  }
  const gap=Math.round(20-7*sensitivity),windowSize=Math.round(7-2*sensitivity)
  const candidates=[]
  for(let i=gap;i<=rows.length-Math.min(gap,6);i++){
    const a=average(i-windowSize,i),b=average(i,i+windowSize)
    const distance=k=>Math.abs(a[k]-b[k])
    const score=1.85*distance('energy')+.7*distance('rhythm')+.56*distance('bright')+.45*distance('bass')+
      .82*distance('high')+.28*distance('harmony')+.32*distance('range')+.28*distance('tonal')+.2*distance('density')+.21*distance('attack')+.002*distance('tempo')
    if(score>.75-.31*sensitivity)candidates.push({at:i,score})
  }
  const cuts=[0]
  for(const cut of candidates.sort((a,b)=>b.score-a.score))if(cuts.every(i=>Math.abs(i-cut.at)>=gap))cuts.push(cut.at)
  // A short bridge is allowed only between two isolated, opposite energy changes.
  if(sensitivity>=.9)for(const at of cuts.slice().flatMap(x=>[x+6,x-6,x+8,x-8])){
    if(at<gap||at>rows.length-6)continue
    if(cuts.includes(at))continue
    const nearby=cuts.filter(x=>Math.abs(x-at)<gap)
    if(nearby.length!==1||nearby[0]===0||Math.abs(nearby[0]-at)<6)continue
    const a=Math.min(at,nearby[0]),b=Math.max(at,nearby[0])
    const center=average(a,b).energy,left=average(a-5,a).energy,right=average(b,b+5).energy
    if(Math.min(left,right)-center>.095||center-Math.max(left,right)>.15)cuts.push(at)
  }
  cuts.sort((a,b)=>a-b)
  return cuts.map((at,i)=>{
    const end=cuts[i+1]||rows.length
    return {at,end,...average(at,end)}
  })
}
// Run the same resampler for preview and export, including when an export
// starts before the background scan finishes. Hashing different PCM changed
// the procedural seed and relocated buildings between the two paths.
async function analysisSamples(bytes){
  const buffer=await new OfflineAudioContext(1,1,12000).decodeAudioData(bytes)
  const pcm=buffer.getChannelData(0).slice()
  if(buffer.numberOfChannels>1){
    const right=buffer.getChannelData(1)
    for(let i=0;i<pcm.length;i++)pcm[i]=(pcm[i]+right[i])*.5
  }
  return pcm
}
class Atmosphere {
  constructor(){this.clear()}
  clear(){
    this.worker?.terminate();this.worker=null;this.job=(this.job||0)+1
    this.seed=null;this.rows=null;this.curve=[];this.plan=[];this.status='Live';this.history=[];this.tick=0
    this.live=null;this.lastTime=-1;this.pulses=[];this.lastHit=-1
  }
  seek(){
    this.live=null;this.lastTime=-1;this.pulses=[];this.lastHit=-1;this.tick=0;this.history=[]
  }
  async scan(track,player){
    this.clear()
    const job=this.job
    if(track.analysis){this.rows=track.analysis;this.status='Mapped';return}
    if(typeof Worker==='undefined'||typeof OfflineAudioContext==='undefined'||!Number.isFinite(player.duration)||
       player.duration>720||track.file?.size>64*1024*1024)return
    this.status='Scanning'
    try{
      const bytes=track.file?await track.file.arrayBuffer():await (await fetch(track.src)).arrayBuffer()
      if(job!==this.job)return
      const pcm=await analysisSamples(bytes)
      if(job!==this.job)return
      // Serialize a single closed scope so bundlers can rename either helper.
      const code='const api=('+createAnalyzer.toString()+')();onmessage=e=>postMessage(api.scanPCM(e.data.pcm,e.data.rate))'
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
      try{this.worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
      this.worker.onmessage=ev=>{
        if(job!==this.job)return
        this.rows=track.analysis=ev.data;this.status='Mapped'
        this.worker.terminate();this.worker=null
      }
      this.worker.onerror=()=>{if(job===this.job){this.status='Live';this.worker?.terminate();this.worker=null}}
      this.worker.postMessage({pcm,rate:12000},[pcm.buffer])
    }catch{if(job===this.job){this.status='Live';this.worker?.terminate();this.worker=null}}
  }
  read(m,position,dt,sensitivity,rate,paused){
    const jump=this.lastTime>=0&&Math.abs(position-this.lastTime)>1.2
    this.lastTime=position
    if(jump){this.history=[];this.live=null;this.pulses=[]}
    if(this.rows&&(!this.plan.length||this.sensitivity!==sensitivity)){
      // Hash the acoustic contour once, independently of filename or slider changes.
      if(this.seed===null)this.seed=this.rows.reduce((id,f)=>Math.imul(id^Math.round(997*f.energy+331*f.bright+173*f.harmony),16777619)>>>0,2166136261)%8192
      this.sensitivity=sensitivity;this.plan=sectionPlan(this.rows,sensitivity);this.curve=scoreCurve(this.rows,sensitivity)
    }
    if(this.plan.length){
      const f=sampleCurve(this.curve,position)
      return {...f,...weatherScore(f),mapped:true,jump}
    }
    if(paused)return this.live
    if(m.last>=0&&m.last!==this.lastHit){this.pulses.push(position);this.lastHit=m.last}
    this.pulses=this.pulses.filter(t=>position-t<8)
    this.tick+=dt
    if(this.tick>=.25){
      this.tick=0
      const f=spectrumFeatures(Float32Array.from(m.bins,v=>v?10**((v-255)*77/5100):0),rate/2048)
      this.history.push({...f,attack:Math.min(1,m.beat*1.6),energy:Math.min(1,m.energy)})
      if(this.history.length>32)this.history.shift()
      const n=this.history.length,avg={}
      for(const k in this.history[0])avg[k]=this.history.reduce((v,x)=>v+x[k],0)/n
      const levels=this.history.map(x=>x.energy)
      avg.range=Math.max(...levels)-Math.min(...levels)
      avg.rhythm=Math.min(1,this.pulses.length/18);avg.tempo=m.tempo
      const rise=levels.slice(-4).reduce((a,b)=>a+b,0)/Math.min(4,n)-avg.energy
      if(n>=8){
        if(this.seed===null)this.seed=Math.round(1723*avg.energy+497*avg.bright+137*avg.harmony)
        avg.rise=Math.tanh(rise*4);avg.resolve=Math.max(0,-avg.rise)*.38
        this.live={...avg,...weatherScore(avg)}
      }
    }
    return this.live
  }
}
