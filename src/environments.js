// Background coordinates use CSS-independent, normalized scene units.
const backgrounds=['Auto',...Object.keys(moods),'Cosmos','Pixelscape','Fluid','Geometric','Terrain','Minimal']
const clamp01=x=>Math.min(1,Math.max(0,x))
const smooth01=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
function blendColor(a,b,k){
  const channels=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k))
  return '#'+channels.map(v=>v.toString(16).padStart(2,'0')).join('')
}
function vertical(c,h,colors){
  const g=c.createLinearGradient(0,0,0,h)
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
  return g
}
function haze(c,x,y,rx,ry,col,alpha){
  c.save();c.translate(x,y);c.scale(rx,ry);glow(c,0,0,1,col,alpha);c.restore()
}
function strokePath(c,col,alpha,width){
  c.strokeStyle=col;c.globalAlpha=clamp01(alpha);c.lineWidth=width;c.stroke()
}
class Environment{
  constructor(){
    this.refresh=0;this.time=0;this.current='Journey';this.elapsed=0;this.hold=0
    this.low=this.body=this.air=this.power=this.mean=this.warmth=this.tone=0
    this.pace=100;this.age=1
    this.distance=0;this.force=0;this.flash=0;this.bolt=0;this.lastBolt=-10;this.seed=0
    this.journey={drive:.28,cloud:.26,rain:.05,wind:.24,warmth:.61,light:.57,depth:.42,mist:.25,tension:.25}
    this.inset=0;this.windTime=0;this.waterTime=0;this.sway=0;this.steps=0;this.signature=0;this.sparkle=0
    this.shape=.48;this.rain=0;this.windDrift=0;this.fall=0;this.tint='#a5f7ef'
    this.fromTint=this.tint;this.toTint=this.tint;this.hueProgress=1;this.horizon=0;this.contour=0;this.lift=0
  }
  copyState(other){
    this.energyLayer=other.energyLayer
    this.palette=other.palette?.slice()
    this.paletteOrigin=other.paletteOrigin?.slice()
    this.paletteGoal=other.paletteGoal
    for(const k of Object.keys(other))if(['number','string'].includes(typeof other[k]))this[k]=other[k]
    this.journey={...other.journey};this.age=1
  }
  update(s,m,dt){
    const approach=(key,target,seconds)=>this[key]+=(target-this[key])*(1-exp(-dt/seconds))
    approach('low',clamp01(m.bass),.32);approach('body',clamp01(m.mid),.42)
    approach('air',clamp01(m.high),.21);approach('power',clamp01(m.energy),.54)
    const feature=m.atmosphere
    approach('pace',feature?.rhythm>.27?feature.tempo:m.tempo||100,2.2)
    approach('horizon',feature?.bright??m.high,3.5)
    approach('contour',(feature?.harmony??0)*1.8+(feature?.mid??0)*.54,4)
    approach('lift',feature?.energy??0,3)
    approach('mean',this.power,4);approach('warmth',this.low,5);approach('tone',this.air,4.5)
    const motion=s.worldMotion??1
    this.weather=s.weather??1;this.cam=s.camera??1
    const auto=!s.environment||s.environment==='Auto'
    // A stable coordinate system for the entire track. Late scans only steer
    // the palette and the distant sky, never replace the ground under the train.
    const j=this.journey,response=1.65-.56*(s.transition??1)
    if(feature&&Number.isFinite(feature.drive)){
      for(const key of Object.keys(j)){
        const lag=({drive:.68,wind:1.1,tension:1.1,rain:1.95,cloud:2.25,light:1.7,warmth:2.25,depth:2.3,mist:2.4})[key]
        j[key]+=(feature[key]-j[key])*(1-exp(-dt/(lag*response)))
      }
    }
    approach('signature',sin((m.songSeed??0)*.063),6)
    approach('sparkle',Math.min(1,m.beat||0),.18)
    const tempo=.72+.28*this.pace/110
    const d=motion*dt
    this.windTime+=d*(.6+14*j.wind**2)*tempo
    this.waterTime+=d*(.4+.71*j.wind)
    this.steps+=d*(1.3+35*j.drive**2+7*j.tension*j.drive)*tempo
    this.sway+=d*(.58+2.05*j.drive)
    if(!auto&&m.songSeed!=null)this.seed=m.songSeed
    const drive=feature?.drive??this.power
    approach('force',.44*drive+.3*this.low+.26*this.power,.44)
    const speed={Aggressive:47,Energetic:34,Epic:12,Nostalgic:11,Melancholic:3,Peaceful:.65,Mysterious:1.7,Dreamlike:2,Ambient:.65}
    const pace=(.35+.73*this.force+.2*this.body)*this.pace/100
    this.time+=dt*motion*pace*(this.current==='Aggressive'?2.3:this.current==='Melancholic'?.52:1)
    this.distance+=dt*motion*pace*(speed[this.current]||2)*(.64+.36*this.cam)
    this.flash*=exp(-dt*5)
    if(this.current==='Aggressive'&&m.beat>.37&&m.last-this.lastBolt>1.65){
      this.lastBolt=m.last;this.flash=Math.min(1,m.beat)*Math.min(1,this.weather);this.bolt++
    }
    this.elapsed+=dt
    if(s.environment && s.environment!=='Auto')return s.environment
    return 'Journey'
  }
  advance(s,m,dt,mode=s.mode??6,wall=dt){
    this.lastMode=mode
    if(mode!==6||this.energyLayer){
      this.energyLayer??=new EnergyLayer()
      this.energyLayer.advance(mode,s,m,dt,this,wall)
    }
    const priorSeed=this.seed
    const next=this.update(s,m,dt)
    if(!this.layer){
      this.layer=surface(1)
      this.layer.getContext('2d',{willReadFrequently:true})
    }
    if(next!==this.current||priorSeed!==this.seed){
      if(this.layer.width>1){
        const snapshot=surface(this.layer.width,this.layer.height)
        const ctx=snapshot.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(this.layer,0,0)
        if(this.previous && this.age<1){
          ctx.globalAlpha=1-smooth01(this.age)
          ctx.drawImage(this.previous,0,0,snapshot.width,snapshot.height)
        }
        this.previousPixel=this.lastPixel
        this.outgoing=priorSeed===this.seed&&this.age===1&&moods[this.current]?this.current:null
        this.previous=snapshot
        this.age=0
      }
      this.current=next;this.elapsed=0;this.hold=0
    }
    const duration=s.environment==='Auto'?5.8-1.5*(s.transition??1):1.55
    this.age=clamp01(this.age+wall/duration)
    const profile=moods[next]||['','','#96c5ff',.46]
    if(this.toTint!==profile[2]){
      this.fromTint=this.tint;this.toTint=profile[2];this.hueProgress=0
    }
    this.hueProgress=clamp01(this.hueProgress+dt/duration)
    this.tint=blendColor(this.fromTint,this.toTint,smooth01(this.hueProgress))
    this.shape+=(profile[3]-this.shape)*(1-exp(-dt*3/duration))
    this.rain+=((next==='Melancholic'||next==='Aggressive'?1:0)-this.rain)*(1-exp(-dt*3/duration))
    const drop=dt*(s.worldMotion??1)*(.095+this.rain*(2.3+this.air))
    this.fall+=drop
    this.windDrift+=drop*(2+16*this.rain)
  }
  draw(c,w,h,s,m,dt,lite,clean,mode=s.mode??6,wall=dt){
    const available=typeof innerHeight==='number'?innerHeight:h
    const inset=clean?0:Math.min(.145,Math.max(.032,205/available-.258))
    this.inset=this.layer?this.inset+(inset-this.inset)*(1-exp(-wall*5)):inset
    this.advance(s,m,dt,mode,wall)
    const next=this.current
    const goal=s.colors.join()
    if(!this.palette){this.palette=s.colors.slice();this.paletteGoal=goal;this.paletteAge=1}
    if(this.paletteGoal!==goal){
      this.paletteOrigin=this.palette.slice();this.paletteGoal=goal;this.paletteAge=0
    }
    if(this.paletteAge<1){
      this.paletteAge=Math.min(1,this.paletteAge+wall/.68)
      this.palette=this.paletteAge===1?s.colors.slice():this.paletteOrigin.map((v,i)=>blendColor(v,s.colors[i],smooth01(this.paletteAge)))
    }
    const pixel=next==='Journey'||!!moods[next]||next==='Pixelscape',fluid=next==='Fluid'
    const cap=pixel?Math.min(940,Math.max(w,h)/Math.min(w,h)*((w<h?238:225)/(s.pixel??1))):fluid?(clean?940:lite?240:400):clean?3840:lite?840:1640
    const factor=Math.min(1,cap/Math.max(w,h))
    const W=Math.max(1,Math.round(w*factor)),H=Math.max(1,Math.round(h*factor))
    const layer=this.layer
    if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H}
    // Expensive low-frequency fields have their own refresh budget.
    this.refresh+=wall
    const interval=1/(lite?21:next==='Journey'||next==='Aggressive'||next==='Energetic'?60:30),key=next+mode+this.palette.join()+W+'x'+H
    if(this.paintKey!==key || this.refresh+.0005>=interval || clean && dt===0 || this.finishingFade&&!this.energyLayer?.start){
      this.paintKey=key
      this.finishingFade=!!this.energyLayer?.start
      this.refresh=Math.max(0,this.refresh-Math.max(1,Math.floor((this.refresh+.0005)/interval))*interval)
      this.paint(layer,W,H,pixel,fluid,next,s,lite)
      if(this.previous&&this.outgoing&&this.age<1){
        const old=this.previous
        this.paint(old,old.width,old.height,false,false,this.outgoing,s,true)
        this.detail=lite?.56:1
      }
    }
    c.save()
    c.imageSmoothingEnabled=!pixel
    c.drawImage(layer,0,0,w,h)
    if(this.previous && this.age<1){
      c.imageSmoothingEnabled=!this.previousPixel
      c.globalAlpha=1-smooth01(this.age)
      c.drawImage(this.previous,0,0,w,h)
    }else this.previous=null
    this.lastPixel=pixel
    c.restore()
  }
  paint(layer,W,H,pixel,fluid,next,s,lite){
    const a=layer.getContext('2d')
    const shift=clamp01(.06+this.tone*.32+this.mean*.18+this.horizon*.32)
    const p=this.palette.map((v,i)=>blendColor(v,this.palette[i<3?i+1:i-1],shift))
    const u=Math.min(W,H)/720
    this.detail=lite?.56:1
    this.rendering=next
    this.paintTarget=layer
    this.exposure=Math.max(0,s.light)*(next==='Journey'?1:moods[next]?.88+.1*this.power:.68+.19*this.power)
    a.save()
    if(!moods[next]&&!pixel&&!fluid)a.scale(u,u)
    a.fillStyle='#030410';a.fillRect(0,0,Math.max(W,W/u),Math.max(H,H/u))
    if(next==='Journey')landscape(a,W,H,p,this,next)
    else if(moods[next])landscape(a,W,H,p,this,next)
    else if(pixel||fluid)this[next](a,W,H,p)
    else this[next](a,W/u,H/u,p)
    a.restore()
  }
  expose(c,w,h){
    c.save()
    if(this.exposure<1){
      c.globalCompositeOperation='source-over';c.globalAlpha=1-this.exposure
      c.fillStyle='#030303';c.fillRect(0,0,w,h)
    }else if(this.exposure>1){
      c.globalCompositeOperation='lighter';c.globalAlpha=Math.min(1,this.exposure-1)
      c.drawImage(c.canvas,0,0,w,h)
    }
    c.restore()
  }
  depth(c,w,h,p,base){
    this.expose(c,w,h)
    this.energyLayer?.vector(c,w,h,this,p,base)
  }
  Cosmos(c,w,h,p){
    const t=this.time
    c.globalCompositeOperation='lighter'
    for(let i=0;i<28;i++){
      const [angle,x,y,size]=dust[i]
      const X=x+.04*sin(t*.27+angle),Y=.52-.37*(x-.5)+.16*sin(7*x+t*.24)+.36*(y-.5)
      haze(c,w*X,h*(Y+this.warmth*.08),130+size*185,65+size*95+this.low*55,p[i%5],.023+.02*this.body)
    }
    this.depth(c,w,h,p)
    const zoom=1+this.low*.034
    for(let i=0;i<1150*this.detail;i++){
      const [a,x,y,l,j]=dust[i]
      const X=w*(.5+(x-.5)*zoom)+sin(a+t*.19)*14*l,Y=h*(.5+(y-.5)*zoom)+cos(t*.22+a)*11*l
      const sparkle=sin(a*18+t*(1+j))*.5+.5,r=.44+l**9*1.26+this.air*sparkle
      if(l>.975)glow(c,X,Y,7*r,p[i%5],.24+sparkle*.22)
      c.globalAlpha=.18+.38*l+sparkle*(.14+this.air*.28)
      c.fillStyle=i%3?'#d3e8ff':p[i%5];c.fillRect(X,Y,r,r)
      if(l>.992){c.fillRect(X-5,Y,11,.8);c.fillRect(X,Y-5,.8,11)}
    }
  }
  Pixelscape(c,w,h,p){
    const t=this.time,sea=Math.round(h*(.637+.016*this.low)),d=Math.min(w,h)
    const x=Math.floor(w*(.77+.03*sin(.13*t))),y=Math.floor(h*(.32-.045*this.mean)),r=Math.round(d*.081)
    const sky=blendColor('#242055',p[3],.11+this.mean*.13)
    c.fillStyle=vertical(c,sea,['#050816','#0e1436',sky,blendColor('#ab578e',p[4],.15)])
    c.fillRect(0,0,w,sea)
    for(let i=0;i<158;i++){
      const [a,u,v]=dust[i]
      c.fillStyle='#d0ddff';c.globalAlpha=.2+(.28+this.air*.25)*(.5+.5*sin(t*2+a))
      c.fillRect(Math.floor(w*u),Math.floor(h*v*.46),1,1)
    }
    glow(c,x,y,r*3.7,p[4],.38)
    c.globalAlpha=.86;c.fillStyle=vertical(c,y+r,['#e8faff','#bceaff','#ffadb9'])
    for(let i=-r;i<=r;i++){
      const dx=Math.round(Math.sqrt(r*r-i*i))
      if(i<r*.4||i%4!==0)c.fillRect(x-dx,y+i,2*dx,1)
    }
    for(let i=0;i<36;i++){
      const [a,u,v,l]=dust[i]
      c.fillStyle=p[i%2?3:1];c.globalAlpha=.085+.07*this.body
      const X=Math.floor((u*(w+80)+t*(1+l)*3)%(w+80))-40,Y=Math.floor(h*(.22+v*.26))
      c.fillRect(X,Y,Math.round(15+l*34),2);c.fillRect(X+7,Y-2,Math.round(10+l*14),2)
    }
    for(let j=0;j<4;j++){
      if(j===2)this.expose(c,w,h)
      if(j===2&&this.energyLayer?.visible){
        const frame=c.getImageData(0,0,w,h),data=frame.data
        this.energyLayer.pixels({W:w,H:h,unit:Math.min(w,h)/225,world:this,data},sea-h*.19,sky,'#ffccde',.25,0)
        c.putImageData(frame,0,0)
      }
      c.globalAlpha=1;c.fillStyle=['#423469','#2a2656','#171c40','#0b102b'][j]
      if(j>=2)c.fillStyle=blendColor('#030303',c.fillStyle,Math.min(1,this.exposure))
      for(let i=0;i<w;i++){
        const u=i/w+sin(t*.19)*.009*j,edge=abs(u-.57)*1.6
        const ridge=.5+.22*sin(u*19+j*4)+.14*cos(u*42+j)+.08*sin(u*89+j*7)+.04*cos(u*201)
        const Y=sea-Math.floor(h*(.04+(3-j)*.033+edge*(.29+.06*this.low)*ridge))
        c.fillRect(i,Y,1,sea-Y)
        if(j===3&&edge>.46&&i%3===0){
          const size=Math.floor((4+dust[i][1]*13)*d/260)
          for(let k=0;k<size;k++)c.fillRect(i-Math.floor(k*.19),Y-size+k,1+2*Math.floor(k*.19),1)
        }
      }
    }
    c.save();c.translate(0,sea);c.fillStyle=vertical(c,h-sea,['#25365c','#121635','#060817']);c.fillRect(0,0,w,h-sea)
    this.expose(c,w,h-sea)
    // Water reflects the landscape in every mode, including bare World.
    // Snapshot once instead of copying the same canvas onto itself for every row.
    if(this.reflection?.width!==w||this.reflection.height!==sea)this.reflection=surface(w,sea)
    this.reflection.getContext('2d').drawImage(c.canvas,0,0)
    c.globalAlpha=.21
    for(let j=0;j<h-sea;j+=2)c.drawImage(this.reflection,0,sea-1-j,w,1,Math.round(3*sin(t+j*3.1)),j,w,1)
    for(let i=0;i<440;i++){
      const [a,u,v,l]=dust[i],X=Math.round(w*u+4*sin(t*1.4+a)),Y=Math.round((h-sea)*v)
      const light=exp(-((X-x)**2)/(d*d*.006))
      c.fillStyle=light>.45?'#ffbce3':p[i%4];c.globalAlpha=Math.min(1,this.exposure)*(.055+.24*light)*(.7+.3*sin(a+3*t)+this.air*.36)
      c.fillRect(X,Y,Math.round(2+l*11),1)
    }
    c.restore()
  }
  Geometric(c,w,h,p){
    const t=this.time
    c.globalCompositeOperation='lighter'
    this.depth(c,w,h,p)
    for(let side of [-1,1]){
      c.save();c.translate(w*(.5+side*(.46-.06*this.warmth)),h*(.47+side*.15+.045*sin(t*.4)))
      haze(c,0,0,350,370,side<0?p[1]:p[3],.14)
      c.rotate(side*t*.085)
      const n=Math.ceil(47*this.detail)
      for(let j=0;j<n;j++){
        const v=j/n,r=55+v*(316+48*this.low),rot=1.4*v+sin(v*5+t*.4)*(.34+this.body*.33)
        c.beginPath()
        for(let i=0;i<=7;i++){
          const a=tau*i/7+rot,R=r*(1+.12*cos(3*a+t*.65))
          c.lineTo(R*cos(a),R*sin(a))
          if(i===2&&j%3===0){c.fillStyle=p[1];c.globalAlpha=.33+.45*this.air;c.fillRect(R*cos(a),R*sin(a),2,2)}
        }
        strokePath(c,p[Math.floor(v*4.99)],.09+.16*(1-v)+.09*this.air*(.5+.5*sin(j+t)),1.1)
      }
      c.restore()
    }
  }
  Terrain(c,w,h,p){
    const t=this.time
    c.globalCompositeOperation='lighter'
    haze(c,w*.5,h*.53,w*.72,h*.33,p[2],.21+.09*this.mean)
    const n=Math.round(86*this.detail),rows=Math.round(39*this.detail)
    this.depth(c,w,h,p,.425)
    let previous=[]
    for(let j=0;j<=rows;j++){
      const z=j/rows,depth=(z+.28)**2
      const row=[]
      c.beginPath()
      for(let i=0;i<=n;i++){
        const u=i/n-.5,x=w*(.5+u*(1+depth*.72))
        const a=u*11+sin(t*.23)*.55+depth*.8
        const crest=.54+.21*sin(2*a+z*5-t*.53)+.13*sin(4*a-z*7+t*.51)+.07*sin(8*a+z*12)
        const amp=(1-exp(-u*u*23))*(1-z*.76)
        const y=h*(.553+depth*.32-amp*crest*(.46+.14*this.low+.08*this.warmth)+.02*sin(5*a+t+z*7)*this.body)
        c.lineTo(x,y);row.push([x,y])
      }
      strokePath(c,p[j<rows*.4?3:1],.17+.24*z+.11*this.air,.85+z*.62)
      if(j){
        c.beginPath()
        for(let i=0;i<=n;i+=2){c.moveTo(...previous[i]);c.lineTo(...row[i])}
        strokePath(c,p[0],.1+.17*z+.08*this.air,.86)
      }
      previous=row
    }
  }
  Minimal(c,w,h){
    const t=this.time
    c.fillStyle='#080808';c.fillRect(0,0,w,h)
    c.globalCompositeOperation='lighter'
    haze(c,w*(.29+.17*sin(.24*t)),h*(.37+.09*this.body),w*.58,h*(.54+.16*this.low),'#aaaaaa',.095+.065*this.mean)
    haze(c,w*(.85+.07*cos(.32*t)),h*.61,w*.35,h*.64,'#bdbdbd',.045+.03*this.body)
    this.depth(c,w,h,Array(5).fill('#aaaaaa'))
    c.fillStyle='#dadada'
    for(let i=0;i<1100*this.detail;i++){
      const [a,x,y,l]=dust[i]
      c.globalAlpha=.034+.09*l+.065*this.air*sin(a+t)**2
      c.fillRect(w*x+6*sin(a+t*.18),h*y+9*cos(a+t*.16),1.1,1.1)
    }
  }
  Fluid(c,w,h,p){
    if(!this.fluid)this.fluid=new FlowShader()
    this.fluid.draw(c,w,h,p,this)
    this.depth(c,w,h,p,.49)
  }
}

// Fullscreen fragment shader and equivalent CPU pixel path for non-WebGL devices.
class FlowShader{
  constructor(){
    this.canvas=surface(1)
    this.canvas.addEventListener?.('webglcontextlost',e=>e.preventDefault())
    this.canvas.addEventListener?.('webglcontextrestored',()=>this.init())
    this.init()
  }
  init(){
    try{
      const gl=this.canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false})
      if(!gl)return
      const program=gl.createProgram()
      const compile=(type,code)=>{
        const shader=gl.createShader(type)
        gl.shaderSource(shader,code);gl.compileShader(shader)
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
        gl.attachShader(program,shader);gl.deleteShader(shader)
      }
      compile(gl.VERTEX_SHADER,'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}')
      compile(gl.FRAGMENT_SHADER,`precision highp float;
        uniform vec2 size;
        uniform vec4 signal;
        uniform vec3 cool,warm;
        void main(){
          vec2 uv=gl_FragCoord.xy/size;
          float x=(uv.x-.5)*size.x/size.y*3.;
          float y=(.5-uv.y)*3.;
          float t=signal.x;
          float a=sin(y*2.+.5*t)+.65*cos(x*1.4-.4*t);
          float b=sin(x*1.6+a*(.85+signal.y*.52)+.25*t);
          float v=sin(2.3*y+1.9*b+a*(.9+signal.z*.48)-.37*t);
          float f=.5+.5*v;
          float edge=pow(f,12.)*(.12+.09*signal.w);
          float lum=.028+.12*f*f+edge+.032*pow(.5+.5*sin(11.*v+2.*b+t),4.)*f;
          gl_FragColor=vec4(vec3(.011,.013,.046)+mix(cool,warm,.5+.5*b)*lum,1.);
        }`)
      gl.linkProgram(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
      const pos=gl.getAttribLocation(program,'pos')
      gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0)
      for(const key of ['size','signal','cool','warm'])this[key]=gl.getUniformLocation(program,key)
      this.gl=gl
    }catch{this.gl=null}
  }
  draw(c,w,h,p,state){
    const t=state.time%10000,gl=this.gl
    const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
    const cool=rgb(p[0]),warm=rgb(p[3])
    if(gl&&!gl.isContextLost()){
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h}
      gl.viewport(0,0,w,h)
      gl.uniform2f(this.size,w,h)
      gl.uniform4f(this.signal,t,state.low,state.body,state.air)
      gl.uniform3fv(this.cool,cool.map(v=>v/255));gl.uniform3fv(this.warm,warm.map(v=>v/255))
      gl.drawArrays(gl.TRIANGLES,0,3)
      c.drawImage(this.canvas,0,0)
      return
    }
    if(this.frame?.width!==w||this.frame?.height!==h)this.frame=c.createImageData(w,h)
    const bytes=this.frame.data
    for(let j=0,k=0;j<h;j++){
      const y=((j+.5)/h-.5)*3,sy=sin(y*2+.5*t)
      for(let i=0;i<w;i++,k+=4){
        const x=(i+.5-w*.5)/h*3,a=sy+.65*cos(x*1.4-.4*t)
        const b=sin(x*1.6+a*(.85+state.low*.52)+.25*t)
        const v=sin(2.3*y+1.9*b+a*(.9+state.body*.48)-.37*t),f=.5+.5*v
        const lum=.028+.12*f*f+f**12*(.12+.09*state.air)+.032*(.5+.5*sin(11*v+2*b+t))**4*f
        for(let n=0;n<3;n++)bytes[k+n]=(n===2?12:3)+(cool[n]+(warm[n]-cool[n])*(.5+.5*b))*lum
        bytes[k+3]=255
      }
    }
    c.putImageData(this.frame,0,0)
  }
}
// A phase-aligned view of the live PCM buffer, shared by every world and export.
// Track rising crossings of the low-passed signal to keep sustained notes stable.
class Current{
  constructor(){
    this.trace=new Float32Array(257)
    this.glow=1;this.density=1;this.phase=0
  }
  step(m,s,dt){
    const input=m.wave
    let best=0,start=0,sum=0
    for(let i=0;i<24;i++)sum+=input[i]
    for(let i=0;i<480;i++){
      const prev=sum
      sum+=input[i+24]-input[i]
      if(prev<=0&&sum>0&&sum-prev>best){best=sum-prev;start=i}
    }
    const gain=.58*s.sense/Math.max(.065,m.peak)
    const follow=1-exp(-dt*(8+7*m.mid))
    for(let i=0;i<=256;i++){
      let y=0
      for(let j=0;j<24;j++)y+=input[start+i*6+j]
      this.trace[i]+=(Math.tanh(gain*y/24)-this.trace[i])*follow
    }
    this.phase+=dt*s.motion*(.4+.66*m.energy+.44*m.mid)
    this.glow=s.glow
    this.density=s.density
  }
  // The broad wind arc, sound pressure and thinner wake share a baseline.
  path(w,h,base,world,sharp=0){
    const t=this.phase+.13*world.time
    const d=Math.min(w,h),energy=clamp01(world.power+.24*world.low)
    const point=(u,v=0)=>{
      const a=clamp01(u)*255,i=Math.floor(a)
      const sample=this.trace[i]+(this.trace[i+1]-this.trace[i])*(a-i)
      const bend=sin(u*9.8-t*.79+.32)*.043+.022*cos(u*17+t*.62)
      const taper=.44+.56*sin(PI*u)
      const wind=bend+.015*sin(23*u+t*1.35)+.017*world.low*cos(13*u-t)
      const wake=v*(.036+.026*energy)*sin(u*14-t*.63+v*.81)+.014*v*cos(25*u+t*.88)
      return base+d*(wind+taper*(wake+sample*(.078+.044*sharp)*(1-.59*abs(v))))
    }
    return {point,d,t,energy}
  }
  pixels({W,H,unit,world,put,data},base,edge,light,wet,sharp){
    const {point,t,energy}=this.path(W,H,base*unit,world,sharp)
    const air=clamp01(world.air),width=unit*(5+energy*4+4*wet)
    const fade=.96-.21*wet
    const accent=mixRGB(light,0xfff9ec,.31+.19*energy)
    // Scatter the local sky light into a narrow bank of mist. The same buffer
    // later becomes the reflection source and is occluded by the foreground.
    const prev=[0,0,0,0],strands=[-.78,.95,.48,0]
    for(let x=0;x<W;x++){
      const u=x/W,y=point(u),a=Math.floor(y)
      const k=(Math.max(0,Math.min(H-1,a))*W+x)*4
      const sky=data[k]<<16|data[k+1]<<8|data[k+2]
      const col=mixRGB(mixRGB(edge,light,.62+.23*sin(t+u*9)),sky,.17)
      const alpha=fade*(.64+.36*sin(PI*u))*(.92+.08*sin(t*1.1+u*31))
      const tail=point(u,.95),lo=Math.min(tail,y),hi=Math.max(tail,y)
      for(let j=Math.max(0,Math.floor(lo-width));j<Math.min(H,hi+width);j++){
        const gap=Math.max(0,lo-j,j-hi)/width
        const fog=.16*(1-gap*gap)**2*this.glow
        const silk=j>=lo&&j<=hi?.18*(1-abs(j-y)/(hi-lo+1)):0
        put((j*W+x)*4,col,alpha*(fog+silk))
      }
      for(let n=0;n<4;n++){
        const v=strands[n]
        const z=Math.floor(n===3?y:n===1?tail:point(u,v))
        const last=x?prev[n]:z
        prev[n]=z
        const opacity=alpha*(n===3?.93:n===1?.5:.32)
        const tone=n===3?accent:col
        // Scale the core with the pixel grid so it survives downsampling.
        const lo=Math.min(z,last),hi=Math.max(z,last)
        const radius=n===3?Math.max(.42,(unit-1)*1.25):0
        for(let j=Math.max(0,lo-Math.ceil(radius));j<=Math.min(H-1,hi+Math.ceil(radius));j++){
          const cover=clamp01(1+radius-Math.max(lo-j,j-hi))
          put((j*W+x)*4,tone,opacity*cover)
        }
      }
      if(a>0&&a<H-1){
        const scatter=alpha*(.085+.16*energy+.06*sharp+.15*this.glow)
        put(k-4,accent,scatter);put(k+4,accent,scatter)
      }
    }
    for(let i=0;i<95*this.density;i++){
      const u=(hashPixel(i,53)+t*(.012+.018*hashPixel(i,4)))%1
      const x=Math.floor(W*u),life=.5+.5*sin(t*1.6+i*3.83)
      const y=Math.floor(point(u,.6)+unit*(hashPixel(i,5)-.56)*(12+air*17)*life)
      if(y>=0&&y<H)put(4*(y*W+x),accent,life*(.45+.42*air)*fade)
    }
  }
}
