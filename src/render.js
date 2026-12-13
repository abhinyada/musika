// Shared rendering helpers for the live canvas and export worker.
const {PI,sin,cos,pow,exp,abs}=Math, tau=2*PI
function surface(w,h=w){
  if(typeof document==='undefined')return new OffscreenCanvas(w,h)
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  return el
}
function randomStream(){
  let seed=12711
  return ()=> (seed=Math.imul(16807,seed)>>>0)/4294967296
}
const rng=randomStream()
const dust=Array.from({length:6000},()=>[rng()*tau,rng(),rng(),rng(),rng()])
function glow(c,x,y,r,color,a){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(.32,color+'68');g.addColorStop(1,color+'00')
  c.globalAlpha=Math.min(1,a);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
// The live player, still renderer and offline worker share the same depth passes.
// A transition changes only the contributions at each depth. The world keeps moving.
class Universe{
  constructor(el){
    this.el=el
    this.c=el.getContext('2d',{alpha:false})
    this.world=new Environment()
  }
  transition(){
    this.world.energyLayer??=new EnergyLayer()
    this.world.energyLayer.animate=true
  }
  draw(index,s,m,now,dt,clean=false,wall=dt){
    this.world.draw(this.c,this.el.width,this.el.height,s,m,dt,this.lite,clean,index,wall)
  }
}

// Each entry gets the scene's actual color buffer and local light, before
// closer geometry and water. New instruments use these same two depth passes.
const instruments=[
  {stage:'sky',paint:nebula},
  {stage:'valley',paint:tunnel},
  {stage:'valley',paint:pulse},
  {stage:'valley',wave:true},
  {stage:'valley',paint:storm},
  {stage:'sky',paint:aurora}
]

class EnergyLayer{
  constructor(){
    this.weights=new Float32Array(instruments.length)
    this.wave=new Current()
    this.wind=0;this.phase=0;this.flash=0;this.strike=0;this.cooldown=0;this.charge=0;this.strikeAge=1
    this.beat=0;this.envelope=0;this.planes=new WeakMap();this.bands=new Float32Array(24)
  }
  resetSignal(){
    this.charge=this.cooldown=this.flash=this.beat=this.envelope=0;this.strikeAge=1
    this.bands.fill(0);this.wave.trace.fill(0)
  }
  advance(mode,s,m,dt,world,wall=dt){
    const speed={Melancholic:.52,Peaceful:.59,Dreamlike:.69,Aggressive:1.54,Energetic:1.29}
    if(this.animate){
      this.start=this.weights.slice()
      this.age=0;this.animate=false
    }
    if(this.start)this.age=clamp01(this.age+wall/.85)
    const f=this.start?smooth01(this.age):1
    for(let i=0;i<this.weights.length;i++){
      this.weights[i]=(i===mode?f:0)+(this.start?this.start[i]*(1-f):0)
    }
    if(f===1)this.start=null
    this.visible=this.weights.some(v=>v>0)
    if(!this.visible)return
    this.glow=s.glow??1;this.density=s.density??1;this.detail=s.detail??1
    this.wave.glow=this.glow;this.wave.density=this.density
    if(!dt)return
    if(this.weights[3])this.wave.step(m,s,dt)
    const motion=s.motion??1
    const travel=dt*motion*(speed[s.environment]||1)*(.39+.63*m.energy+.29*m.bass+.18*m.mid)
    this.phase+=travel
    // Integrate velocity. Multiplying elapsed time by the current drive made
    // small musical changes teleport particles late in a track.
    this.wind+=travel*(1+.34*(s.environment==='Auto'?world.journey.drive:s.environment==='Aggressive'?1:s.environment==='Energetic'?.64:.04))
    this.envelope=Math.max(clamp01(m.beat),this.envelope*exp(-dt*5))
    this.beat+=(this.envelope-this.beat)*(1-exp(-Math.min(dt,.05)*18))
    this.cooldown-=dt
    this.strikeAge=Math.min(1,this.strikeAge+dt)
    this.charge*=exp(-dt*3.6)
    this.flash+=(this.charge-this.flash)*(1-exp(-Math.min(.05,dt)*20))
    if(m.beat>.22&&this.cooldown<=0&&motion>0){
      this.strike++;this.strikeAge=0;this.charge=clamp01(m.beat)
      this.cooldown=1.65-.57*clamp01(m.energy)
    }
    for(let i=0;i<this.bands.length;i++){
      const k=2+Math.floor(i*i*.62)
      const a=(m.bins[k]+m.bins[k+1]+m.bins[k+2])/765
      this.bands[i]+=(clamp01(a*(s.sense??1))-this.bands[i])*(1-exp(-dt*9))
    }
  }
  // Geometry writes into a separate premultiplied RGBA plane. Scene sampling
  // always sees the untouched input. Never infer transparency from RGB equality.
  pixels(frame,base,edge,light,wet,sharp,stage){
    if(!this.visible)return
    const {data,world}=frame
    const owner=world.paintTarget||world
    let plane=this.planes.get(owner)
    let count=0
    for(let i=0;i<this.weights.length;i++){
      const amount=this.weights[i],instrument=instruments[i]
      if(!amount||stage&&instrument.stage!==stage)continue
      if(plane?.ink.length!==data.length){
        plane={ink:new Float32Array(data.length)}
        this.planes.set(owner,plane)
      }
      const ink=plane.ink
      ink.fill(0)
      function put(k,col,alpha=1){
        const a=clamp01(alpha),inv=1-a
        ink[k]=(col>>16)*a+ink[k]*inv
        ink[k+1]=(col>>8&255)*a+ink[k+1]*inv
        ink[k+2]=(col&255)*a+ink[k+2]*inv
        ink[k+3]=a+ink[k+3]*inv
      }
      const target={...frame,put}
      if(instrument.wave)this.wave.pixels(target,base,edge,light,wet,sharp)
      else instrument.paint(new Sky(target,base,edge,light,wet,sharp,this))
      if(amount===1){count=1;break}
      plane.mix??=new Float32Array(data.length)
      if(!count)plane.mix.fill(0)
      for(let k=0;k<data.length;k++)plane.mix[k]+=ink[k]*amount
      count=2
    }
    if(!count)return
    const ink=count===1?plane.ink:plane.mix
    const transparent=frame.transparent
    const overhead=smooth01((world.exposure-1)/.65)
    for(let k=0;k<data.length;k+=4){
      const a=ink[k+3]
      if(a<.001){
        if(transparent)data[k+3]=0
        continue
      }
      // Reserve contrast for the structure without amplifying the outer
      // haze or dividing by a near-zero fade. Roll highlights toward a
      // tinted silhouette over very bright scenery, with a soft knee.
      let r=ink[k],g=ink[k+1],b=ink[k+2]
      const sky=(data[k]+2*data[k+1]+data[k+2])*.25
      const shade=overhead*smooth01((sky-150)/66)*.78
      const structure=smooth01((a-.025)/.49)
      const tint=1-shade*(.71+.29*structure)
      const lift=(1-shade)*structure*.19*clamp01((r+2*g+b)/(820*a))
      r=r*(tint-lift)+lift*255*a
      g=g*(tint-lift)+lift*255*a
      b=b*(tint-lift)+lift*255*a
      const opacity=a*(1+.54*(1-a))
      const gain=opacity/a
      if(transparent){
        data[k]=r/a;data[k+1]=g/a;data[k+2]=b/a;data[k+3]=255*opacity
      }else{
        const inv=1-opacity
        data[k]=r*gain+data[k]*inv
        data[k+1]=g*gain+data[k+1]*inv
        data[k+2]=b*gain+data[k+2]*inv
        data[k+3]=255
      }
    }
  }
  vector(c,w,h,world,p,base=.46){
    if(!this.visible)return
    const scale=Math.min(1,800/Math.max(w,h)),W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale))
    if(this.field?.width!==W||this.field.height!==H)this.field=surface(W,H)
    const g=this.field.getContext('2d',{willReadFrequently:true})
    g.globalCompositeOperation='copy';g.drawImage(c.canvas,0,0,W,H)
    const frame=g.getImageData(0,0,W,H),data=frame.data
    const unit=Math.min(W,H)/245
    const edge=blendColor(p[1],p[3],.52),light=blendColor(p[0],p[4],.39)
    this.pixels({W,H,unit,world,data,transparent:true},base*H/unit,edge,light,.18,.26)
    g.putImageData(frame,0,0)
    c.save();c.globalCompositeOperation='source-over';c.globalAlpha=1
    c.drawImage(this.field,0,0,w,h);c.restore()
  }
}

// All distances below are expressed in native pixels, with a 225-unit short edge.
class Sky{
  constructor(frame,base,edge,light,wet,sharp,state){
    Object.assign(this,frame)
    const {W,H,world,unit}=frame
    this.s=state;this.t=state.phase+world.time*.11
    this.energy=clamp01(world.power*.68+world.low*.32)
    this.sharp=clamp01(sharp)
    this.wet=wet
    this.air=clamp01(world.air)
    this.cx=W*(.48+.028*sin(world.sway*.29+.7)*world.cam)
    this.cy=Math.max(.19*H,base*unit-13*unit)
    const name=world.rendering
    this.strength=(1-wet*.22)*(name==='Dreamlike'?1.15:name==='Peaceful'?.87:1)
    this.edge=rgb(edge);this.light=rgb(light)
    this.peak=mixRGB(light,name==='Minimal'?0xffffff:0xfffaed,.38+.22*this.energy)
    this.size=unit
    this.detail=world.detail*state.detail
  }
  sample(x,y){
    const i=(Math.max(0,Math.min(this.H-1,Math.floor(y)))*this.W+Math.max(0,Math.min(this.W-1,Math.floor(x))))*4
    return this.data[i]<<16|this.data[i+1]<<8|this.data[i+2]
  }
  dot(x,y,col,a){
    x=Math.floor(x);y=Math.floor(y)
    if(x>=0&&y>=0&&x<this.W&&y<this.H)this.put((y*this.W+x)*4,col,clamp01(a*this.strength))
  }
  haze(x,y,rx,ry,col,a){
    this.volume(x,y,rx,ry,col,a*this.s.glow)
  }
  volume(x,y,rx,ry,col,a){
    a*=this.strength
    if(a<=0)return
    const x0=Math.max(0,Math.floor(x-rx)),x1=Math.min(this.W,x+rx)
    for(let j=Math.max(0,Math.floor(y-ry));j<Math.min(this.H,y+ry);j++){
      const z=1-((j-y)/ry)**2
      for(let i=x0;i<x1;i++){
        const f=z-((i-x)/rx)**2
        if(f>0)this.put((j*this.W+i)*4,col,Math.min(1,a*f*f))
      }
    }
  }
  line(x,y,X,Y,col,a){
    // Distribute stroke coverage across adjacent native pixels. Short
    // segments no longer leave gaps or repeatedly saturate a single pixel.
    const dx=X-x,dy=Y-y,len=Math.max(abs(dx),abs(dy))
    const n=Math.max(1,Math.ceil(len))
    const alpha=a*Math.min(1,len/n*1.4)
    for(let i=0;i<n;i++){
      const u=x+dx*(i+.5)/n,v=y+dy*(i+.5)/n
      const f=abs(dx)>abs(dy)?v-Math.floor(v):u-Math.floor(u)
      this.dot(u,v,col,alpha*(1-f))
      this.dot(u+(abs(dx)<=abs(dy)?1:0),v+(abs(dx)>abs(dy)?1:0),col,alpha*f)
    }
  }
}

// Star-forming dust curls around pockets of warmer light, with fine grains
// advected along the same curve as the larger clouds.
function nebula(g){
  const {W,H,t,s,energy,air,edge,peak,light,size:d}=g
  const y0=Math.max(g.cy-6*d,H*.235)
  const path=u=>y0+d*(19*sin(7*u+t*.39)+8*cos(17*u-t*.29)-13*u)
  for(let i=0;i<98;i++){
    const [a,x,y,r]=dust[i+27],u=x+.053*sin(a+t*.3)
    const X=W*u,Y=path(u)+d*(y-.5)*37
    const b=s.bands[i%24],size=d*(9+19*r+8*b+7*energy)
    const hue=mixRGB(edge,light,.24+.58*r)
    g.haze(X,Y,size*1.63,size,hue,.046+.047*b+.012*s.beat)
    if(i%4===0)g.haze(X,Y,size*.74,size*.4,peak,.13+.09*air)
  }
  // A continuous, twisting star nursery remains when decorative dust is off.
  const center=W*(.48+.08*sin(t*.28)),middle=Math.max(H*.177,path(center/W))
  const radius=d*(32+6*energy+3*s.beat)
  g.volume(center,middle,radius*1.8,radius*.96,light,.32)
  for(let arm=0;arm<3;arm++){
    for(let i=0;i<155;i++){
      const f=i/155,a=t*.38+arm*tau/3+5.4*f
      const r=radius*(.09+f*1.45+.032*sin(a*5+t)),x=center+1.32*r*cos(a),y=middle+r*(.56*sin(a)-.19*cos(a))
      const band=s.bands[Math.floor(f*23)]
      const span=d*(2.35+4*f+1.7*band+1.1*sin(a*5+t*.43))
      g.volume(x,y,span*1.6,span,mixRGB(peak,light,f),(.14+.05*cos(14*a-t)+.1*band)*(1-f*f))
      g.dot(x,y,peak,(1-f)*.53)
    }
  }
  g.volume(center,middle,10*d,7*d,peak,.9)
  const n=Math.min(4400,Math.floor(1530*s.density*g.detail))
  for(let i=0;i<n;i++){
    const [a,x,y,r,q]=dust[i]
    const u=(x+t*(.007+.006*q))%1,X=u*W
    const gap=(y+r+q-1.5)*(22+9*energy+7*s.beat)
    const Y=path(u)+d*(gap+3*sin(a+t+r*6))
    const flicker=.5+.5*sin(a*17+t*(1+q*3))
    const alpha=(.16+.46*flicker+.29*air)*(.33+.67*r)
    if(q>.976){
      g.haze(X,Y,d*6,d*6,light,alpha*.45)
      g.line(X-2*d,Y,X+2*d,Y,peak,alpha*.6)
      g.line(X,Y-3*d,X,Y+3*d,peak,alpha*.6)
    }
    g.dot(X,Y,q>.5?peak:light,alpha)
  }
}

// Draw from the mountain and sky pixels already present. The flow pulls
// silhouettes around the vanishing point, leaving nearer hills undistorted.
function tunnel(g){
  const {W,H,t,s,cx,cy,energy,edge,light,peak,size:d,data}=g
  const R=d*(63+10*energy+4*s.beat),radius=R*1.42
  const X=cx+d*6*cos(t*.61),Y=cy+d*4*sin(t*.66)
  const twist=.76+.21*sin(t*.79)+.39*energy
  for(let y=Math.max(0,Math.floor(Y-R));y<Math.min(H,Y+R);y++){
    for(let x=Math.max(0,Math.floor(X-radius));x<Math.min(W,X+radius);x++){
      const dx=x-X,dy=y-Y,r=Math.sqrt((dx/radius)**2+(dy/R)**2)
      if(r>=1)continue
      const f=(1-r)**2,angle=twist*3.3*f,mag=1+1.14*f
      const xx=Math.min(W-1,Math.max(0,Math.round(X+mag*(dx*cos(angle)-dy*sin(angle)*1.42))))
      const yy=Math.min(H-1,Math.max(0,Math.round(Y+mag*(dy*cos(angle)+dx*sin(angle)/1.42))))
      const k=(yy*W+xx)*4,col=data[k]<<16|data[k+1]<<8|data[k+2]
      if(data[k+3])g.put((y*W+x)*4,col,Math.min(.96,5.3*f)*g.strength**.5)
    }
  }
  g.haze(X,Y,R*.64,R*.53,edge,.37)
  g.haze(X,Y,R*.17,R*.14,peak,.73)
  for(let j=0;j<7;j++){
    const z=(j/7+1-(t*.19)%1)%1,r=R*(.055+.94*z*z)
    const strength=sin(z*PI)*(.85+.14*energy)
    const col=mixRGB(peak,light,z)
    let px,py
    for(let i=0;i<=320;i++){
      const a=tau*i/320,phase=a*3+t*.52+z*6
      const rad=r*(1+.091*sin(phase)+.05*cos(2*a-t)+.045*s.bands[Math.floor(i*24/320)%24])
      const x=X+rad*1.37*cos(a),y=Y+rad*sin(a)
      if(i){
        const opacity=strength*(.8+.19*sin(phase+a))
        g.line(px,py,x,y,col,opacity)
        g.line(px,py+d,x,y+d,col,opacity*.53)
      }
      px=x;py=y
    }
  }
  for(let i=0;i<Math.min(1300,350*s.density*g.detail);i++){
    const [a,x,y,r]=dust[i],z=(x+1-(t*.21)%1)%1
    const angle=a+2.8*z+t*.41,rad=R*z*z
    const u=X+1.38*rad*cos(angle),v=Y+rad*sin(angle)
    g.line(u,v,u+z*d*5*r*cos(angle-1),v+z*d*4*r*sin(angle-1),peak,(.26+y*.58)*sin(PI*z))
  }
}

function pulse(g){
  const {s,t,cx,cy,size:d,peak,light,edge,energy}=g
  const r=d*(18+8*energy+4*s.beat+2*sin(t*2.1))
  const y=cy+3*d*sin(t*.73)
  g.haze(cx,y,r*3.4,r*3.2,light,.29+.17*s.beat)
  g.haze(cx,y+r*.7,r*5,r*.53,peak,.22)
  // Fill the core by radius so large and portrait renders have no spoke gaps.
  for(let v=-Math.ceil(r*1.25);v<=r*1.25;v++){
    for(let u=-Math.ceil(r*1.25);u<=r*1.25;u++){
      const a=Math.atan2(v,u),z=Math.sqrt(u*u+v*v)/r
      const boundary=1+.07*sin(4*a+t*1.6)+.052*cos(7*a-t)+.064*s.bands[Math.floor((a+tau)*24/tau)%24]
      const f=z/boundary
      if(f<=1){
        const cloud=sin(3*a+f*8-t)*.14*f+.26*(1-f)
        g.dot(cx+u,y+v,mixRGB(light,peak,cloud+.32),.49+.35*f**6)
      }
    }
  }
  for(let j=0;j<5;j++){
    let px,py
    const z=j<3?0:(t*.25+(j-3)*.5)%1
    const tone=mixRGB(peak,edge,.17*j)
    for(let i=0;i<=240;i++){
      const a=tau*i/240,band=s.bands[Math.floor(i/10)%24]
      const shape=.07*sin(4*a+t*1.6+j)+.052*cos(7*a-t+j*.7)+.064*band
      const radius=r*(1+j*.095+shape+z*2.58)
      const x=cx+radius*cos(a),v=y+radius*sin(a)
      if(i)g.line(px,py,x,v,tone,j<3?.89-j*.24:.62*sin(z*PI))
      if(j===0){
        if(i%12===0)g.haze(x,v,d*6,d*6,light,.21)
      }
      px=x;py=v
    }
  }
  g.haze(cx,y,r*.98,r*.98,peak,.89)
  g.haze(cx-r*.21,y-r*.23,r*.54,r*.51,peak,.85)
  for(let i=0;i<Math.min(760,175*s.density*g.detail);i++){
    const [a,x,v,q]=dust[i],angle=a+t*(.46+q)
    const rad=r*(1.25+1.65*x)
    g.dot(cx+cos(angle)*rad,y+sin(angle)*rad*.8,peak,.23+v*.56)
  }
}

// Persistent wind and sheet light between onsets. The branching channel
// changes only on a strong onset with a cooldown, never every frame.
function storm(g){
  const {W,H,t,s,energy,sharp,edge,light,peak,world,size:d}=g
  const weather=clamp01(world.weather)
  const y0=Math.max(H*.16,g.cy-32*d)
  const strength=(.67+.11*energy+.22*s.flash)*weather
  const dark=mixRGB(g.sample(W*.28,H*.06),0x080917,.4)
  for(let j=0;j<35;j++){
    const [a,x,v,q]=dust[j+68]
    const X=W*(x+.074*sin(t*.8+a)),Y=y0+d*(v-.58)*37
    g.haze(X,Y,d*(34+q*36),d*(11+20*q),dark,.15+.12*energy)
    g.haze(X,Y+9*d,23*d,8*d,edge,strength*.16)
  }
  // The charged cloud front belongs to Storm. Rain, glow and individual
  // lightning bolts can be disabled without taking the whole front with them.
  for(let x=0;x<W;x++){
    const f=x/W,phase=12*f+t*.77
    const crest=y0+d*(7*sin(phase)+4*cos(phase*2.4-t)+2*sin(phase*7+t))
    const v=sin(phase*.63)**2
    const reach=d*(8+11*v+6*energy)
    for(let k=0;k<reach;k++){
      const h=k/reach
      g.dot(x,crest-k,mixRGB(light,edge,h),(.35+.34*v)*(1-h)**2)
    }
    g.dot(x,crest,peak,.28+.32*v)
  }
  const x0=W*(.24+.48*hashPixel(s.strike,21))
  g.haze(x0,y0,86*d,49*d,light,strength*.57)
  function fork(x,y,dx,dy,n,key,alpha){
    for(let i=0;i<n;i++){
      const X=x+d*(dx+(hashPixel(key,i)-.5)*9),Y=y+d*dy
      if(n>11&&i%6===3)fork(x,y,i%2?-3:3,2,8,key+i+47,alpha*.62)
      g.haze(x,y,d*10,d*8,light,alpha*.23)
      g.line(x,y,X,Y,peak,alpha)
      x=X;y=Y
    }
  }
  if(strength>0){
    const cross=smooth01(s.strikeAge/.16)
    const previous=W*(.24+.48*hashPixel(s.strike-1,21))
    if(cross<1)fork(previous,y0-8*d,-.85,3.8,29,s.strike+14,(1-cross)*strength)
    fork(x0,y0-8*d,-.85,3.8,29,s.strike+15,cross*strength)
  }
  const wind=s.wind+world.time*.11
  for(let i=0;i<Math.min(2300,600*s.density*g.detail);i++){
    const [a,x,v,q]=dust[i]
    const u=W*((x+1-(wind*(.10+.15*q))%1)%1),y=H*((v+wind*(.12+.2*q))%1)
    const len=d*(1+q*8+5*energy)
    g.line(u,y,u-len,y+len*(.28+.22*sin(t+a)),peak,.15+.27*q)
  }
}

function aurora(g){
  const {W,H,t,s,energy,air,edge,light,peak,size:d}=g
  const base=Math.max(g.cy,H*.255)
  for(let j=0;j<3;j++){
    for(let x=0;x<W;x++){
      const u=x/W,phase=u*8.7+t*.46+j*.81
      const fold=sin(phase)+.38*sin(phase*2.3-t*.79)+.18*cos(phase*3.09+t*.77)
      const y=base+d*(16*fold+11*j-16+6*sin(3*u+t))
      const i=u*22,k=Math.floor(i),band=s.bands[k]+(s.bands[k+1]-s.bands[k])*(i-k)
      const beams=.57+.18*sin(101*u+t)+.12*cos(231*u-t)+.13*cos(390*u+t)
      const span=d*(25+24*band+17*energy+13*cos(phase)+8*beams)
      const bright=(.38+.35*beams+.25*air)*(.63+.37*sin(phase*1.6))*(1-.15*j)
      const crest=mixRGB(light,peak,.5+.37*sin(phase))
      const high=mixRGB(edge,g.sample(x,y-span*.53),.4)
      for(let n=0;n<span;n++){
        const f=n/span
        g.dot(x+f*d*(6*sin(phase)+3),y-n,mixRGB(crest,high,f),bright*(1-f)**2*(.74+.26*s.glow))
      }
      g.dot(x,y,crest,bright*.81)
      for(let n=1;n<=6*d;n++)g.dot(x,y+n,light,bright*.26*(1-n/(6*d))*s.glow)
    }
  }
}
