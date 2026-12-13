// Sky, horizon, highlight, distant ridge, near ridge and shadow.
const moods={
 Peaceful:['#101135','#6085ae','#affcf6','#405583','#253660','#0a122e'],
 Melancholic:['#10162b','#647197','#ffc579','#364263','#192944','#080e23'],
 Nostalgic:['#462e65','#ff9969','#ffe79b','#a34e62','#642e50','#201a37'],
 Dreamlike:['#231148','#9562c4','#6bffde','#56419c','#302663','#100e34'],
 Energetic:['#160e39','#d34791','#33faff','#633278','#301950','#0b0a24'],
 Aggressive:['#0d0a22','#a53a68','#ff614a','#652144','#310f32','#09081b'],
 Epic:['#100c30','#4877c7','#ffdb8e','#485988','#273362','#0c1032'],
 Mysterious:['#080e23','#448088','#b4ffd2','#23535f','#103445','#061122'],
 Ambient:['#0e1031','#645399','#efbdff','#3c3569','#27254f','#0d102b']
}
const pixelColors=new Map()
function rgb(hex){
  if(typeof hex==='number')return hex
  if(pixelColors.size>512)pixelColors.clear()
  if(!pixelColors.has(hex))pixelColors.set(hex,parseInt(hex.slice(1),16))
  return pixelColors.get(hex)
}
function mixRGB(a,b,f){
  a=rgb(a);b=rgb(b);f=clamp01(f)
  const u=1-f
  return ((u*(a>>16)+f*(b>>16))<<16)|((u*(a>>8&255)+f*(b>>8&255))<<8)|(u*(a&255)+f*(b&255))
}
function hashPixel(i,j=0){
  let n=Math.imul(i,374761393)+Math.imul(j,668265263)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
function terrainNoise(x,k){
  const n=Math.floor(x),f=smooth01(x-n)
  return hashPixel(n,k)*(1-f)+hashPixel(n+1,k)*f
}
// Rasterize into the real low-resolution buffer. No antialiased paths or textures.
function landscape(ctx,W,H,p,world,name){
  // Sky and water overwrite the entire buffer before it is presented.
  // Keep one reusable buffer per active canvas, including outgoing scenery.
  if(ctx.pixels?.width!==W||ctx.pixels.height!==H)ctx.pixels=ctx.createImageData(W,H)
  const frame=ctx.pixels,data=frame.data
  data.fill(0)
  const unit=Math.min(H/225,W/230),w=W/unit,h=H/unit
  const {floor,round,sqrt,max,min}=Math
  const [night,dawn,light,far,near,ink]= (moods[name]||moods.Peaceful).map(rgb)
  const t=world.time,seed=world.seed||0,weather=world.weather,cam=world.cam
  const storm=name==='Aggressive',neon=name==='Energetic',rain=name==='Melancholic'
  const retro=name==='Nostalgic',epic=name==='Epic',woods=name==='Mysterious'
  const dream=name==='Dreamlike',ambient=name==='Ambient'
  const rush=storm?1:neon?.64:epic?.37:.04
  const drift=world.distance,force=world.force
  const shake=storm?cam*force*1.9:0
  const dx=round(cam*2*sin(t*.49)+shake*sin(31*t)),dy=round(cam*1.6*cos(t*.36)+shake*cos(t*41))
  const horizon=round(h*(storm?.45:neon?.55:woods?.68:.583))+dy
  const noise=(i,k=0)=>hashPixel(i+seed,k)
  const exposure=world.exposure??1
  function put(i,color,a=1,reflected=false){
    if(!reflected&&exposure!==1){
      const lift=Math.max(0,3*(1-exposure))
      color=(min(255,lift+(color>>16)*exposure)<<16)|
        (min(255,lift+(color>>8&255)*exposure)<<8)|min(255,lift+(color&255)*exposure)
    }
    if(a>=1){data[i]=color>>16;data[i+1]=color>>8&255;data[i+2]=color&255;data[i+3]=255}
    else{
      const q=1-a
      data[i]=data[i]*q+(color>>16)*a
      data[i+1]=data[i+1]*q+(color>>8&255)*a
      data[i+2]=data[i+2]*q+(color&255)*a
    }
  }
  function dot(x,y,col,a=1){
    x=floor(x*unit);y=floor(y*unit)
    if(x>=0&&x<W&&y>=0&&y<H)put((y*W+x)*4,col,a)
  }
  function box(x,y,l,d,col,a=1){
    let x0=floor(x*unit),y0=floor(y*unit),x1=min(W,max(x0+1,floor((x+l)*unit))),y1=min(H,max(y0+1,floor((y+d)*unit)))
    x0=max(0,x0);y0=max(0,y0)
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++)put(4*(j*W+i),col,a)
  }
  function line(x,y,X,Y,col,a=1){
    const n=max(1,Math.ceil(max(abs(x-X),abs(y-Y))*unit))
    for(let i=0;i<=n;i++)dot(x+(X-x)*i/n,y+(Y-y)*i/n,col,a)
  }
  function oval(x,y,r,v,col,a=1,soft=false){
    for(let j=max(0,floor((y-v)*unit));j<min(H,(y+v)*unit);j++){
      const k=1-((j/unit-y)/v)**2
      if(k<0)continue
      const span=r*sqrt(k)
      for(let i=max(0,floor((x-span)*unit));i<min(W,(x+span)*unit);i++){
        const f=soft?max(0,k-((i/unit-x)/r)**2):1
        put(4*(j*W+i),col,a*f*f)
      }
    }
  }
  const halo=(x,y,r,v,col,a)=>oval(x,y,r,v,col,a,true)
  if(name==='Journey'){
    railway({w,h,W,H,unit,data,dot,box,line,oval,halo,put,world})
    ctx.putImageData(frame,0,0)
    return
  }
  const X=w*(retro?.65:epic?.32:woods?.54:.674)+dx+sin(seed)*w*.059
  const Y=h*(retro?.361:epic?.238:.246)+dy
  const R=epic?42:retro?24:woods?17:neon?29:13
  const sun=mixRGB(light,0xffffff,.48)
  const top=mixRGB(night,p[1],.035+.057*world.horizon)
  const edge=mixRGB(dawn,light,.06+.12*world.lift)
  for(let y=0;y<H;y++){
    const u=clamp01(y/unit/horizon)
    const col=mixRGB(top,edge,u**1.6)
    for(let x=0;x<W;x++)put(4*(y*W+x),col)
  }
  // A drifting belt of small stars and a few four-point highlights.
  for(let i=0;i<560;i++){
    const x=(noise(i,1)*w+t*.36+dx+w)%w,y=noise(i,2)*horizon
    const f=(.61+.3*sin(i+t*1.6))*(1-y/horizon)*(.69+.29*world.air)
    if(i<14&&!rain&&!retro){
      halo(x,y,6,6,light,.29*f);box(x-1,y,3,1,sun,f*.7);box(x,y-2,1,5,sun,f*.51)
    }
    dot(x,y,0xffffff,f*(rain||retro?.31:1))
  }
  if(!rain&&!storm&&!ambient){
    halo(X,Y,R*3.8,R*3.8,light,.19)
    halo(X,Y,R*1.7,R*1.7,light,.42)
    oval(X,Y,R+1,R+1,light)
    oval(X,Y,R,R,epic?night:sun)
    if(epic){
      for(let i=-R+1;i<R;i++){
        const span=sqrt(R*R-i*i)
        box(X-span,Y+i,span*2,1,mixRGB(night,far,.43+.32*sin(i*.2)+.08*sin(i*2)),.55)
      }
      for(let j=0;j<6;j++)for(let i=-96;i<=96;i++){
        const z=sqrt(max(0,1-(i/96)**2))
        dot(X+i,Y-i*.32+z*(13+j),j===2?sun:light,.23+.28*noise(i,j))
        if(abs(i)>R)dot(X+i,Y-i*.32-z*(13+j),light,.26)
      }
    }else if(neon||retro){
      for(let i=0;i<R;i+=4)box(X-sqrt(R*R-i*i),Y+i,sqrt(R*R-i*i)*2,1+i/R,far,.7)
    }else{
      for(let i=0;i<13;i++)oval(X+sin(i*76)*R*.65,Y+cos(i*31)*R*.63,1+i%3,1+i%2,light,.33)
    }
  }
  if(dream||ambient||name==='Peaceful'){
    for(let x=0;x<W;x++){
      const a=x/W*8+t*.22,y=Y+14*sin(a)+7*cos(a*2.7+t*.17)+5*sin(a*4)
      const depth=32+16*sin(a*2+t*.3)
      const strength=(ambient?.54:dream?.61:.19)*(.74+.2*cos(a*15)+.18*world.body)
      for(let j=0;j<depth*unit;j++){
        const f=j/(depth*unit)
        dot(x/unit,y-j/unit,mixRGB(light,p[1],f),strength*(1-f)**2)
      }
    }
  }
  // Stepped billowing cloud banks. Each layer has its own wind speed.
  for(let j=0;j<(ambient?0:dream?1:3);j++){
    const speed=(j+1)*(.75+rush*3),base=(rain||storm? .21:.37)+j*.17
    for(let x=0;x<W;x++){
      const u=x/unit+t*speed+seed
      const n=terrainNoise(u/46,j)+.35*terrainNoise(u/12,21+j)+.14*terrainNoise(u/3,4+j)
      const tall=(n-(rain||storm?.35:.71))*(storm?43:23)*weather
      if(tall<=0)continue
      const y=floor(horizon*base+sin(u*.033)*2)
      if(epic&&abs(x/unit-X)<R*1.4)continue
      box(x/unit,y-floor(tall),.4,tall+1,mixRGB(near,dawn,.27),storm?.87:.58)
      box(x/unit,y-floor(tall),.4,1,storm?0xc86c94:light,.24)
      if(n>.91)box(x/unit,y+3,.4,1,light,.21)
    }
  }
  world.energyLayer?.pixels({W,H,unit,world,put,data},horizon*.6,edge,light,rain?.86:woods?.62:dream?.46:.18,rush,'sky')
  function pine(x,y,size,col){
    box(x,y-size,1,size,col)
    for(let j=1;j<size*.91;j++){
      const r=j*(.12+.095*hashPixel(floor(j/2),floor(size)))
      box(x-r,y-size+j,1+2*r,1,col)
    }
  }
  function ridge(j,col,amp,base,snow=false){
    for(let x=0;x<W;x++){
      const u=x/unit+drift*(.12+j*.11)+seed
      const z=terrainNoise(u/55,j+8)*.62+terrainNoise(u/21,j+10)*.29+.14*terrainNoise(u/7,j)+.045*terrainNoise(u/2,7)
      const valley=epic?.32+.72*min(1,abs(x/unit-X)/125):.52+abs(x/W-.54)
      const y=base-amp*z*valley
      box(x/unit,y,.47,h-y,col)
      const cap=snow?max(0,(z-.48)*amp*.42+sin(u*.32)*3+noise(floor(u))*4):0
      if(cap>0&&snow)box(x/unit,y,.45,cap,mixRGB(col,sun,.36+.48*terrainNoise(u/13,j)))
      if(!snow&&j>1&&x%3===0)pine(x/unit,y+3,4+noise(floor(u))*10,col)
    }
  }
  function skyline(layer,base,col){
    const stride=layer===0?11:layer===1?17:26,scroll=drift*(.18+layer*.3)
    for(let i=floor(scroll/stride)-1;i<(w+scroll)/stride+1;i++){
      const n=i+layer*314,l=stride-1,x=round(i*stride-scroll)
      const height=round((14+noise(n,3)*61)*(1-.14*layer)*(.57+abs(x/w-.55)*1.2))
      const y=base-height
      box(x,y,l,height,col);box(x+2,y-3,l*.53,3,col)
      if(noise(n,7)>.54){
        box(x+5,y-13,1,13,col);dot(x+5,y-13,0xff738a,.67+.29*sin(t+n))
      }
      const lamp=neon?(i%2?light:0xff54bc):i%3?0x8ba8df:light
      if(neon){box(x,y,1,height,lamp,.8);box(x,y,l,1,lamp,.68);halo(x,y,9,11,lamp,.23)}
      for(let r=3;r<height-1;r+=4)for(let k=2;k<l-2;k+=4){
        const a=noise(n*771+r,k)
        if(a>.53)box(x+k,y+r,2,2,lamp,(a-.39)*1.22)
      }
      if(layer===2&&noise(n,6)>.35){
        const c=neon?0xfc6dcd:0xd88682
        box(x-1,y+4,6,18,c);box(x,y+5,4,16,ink)
        for(let k=0;k<4;k++){box(x,y+6+k*4,3,1,c);box(x+k%2,y+5+k*4,1,3,c)}
        halo(x+1,y+12,9,18,c,.24)
      }
    }
  }
  function water(y,col){
    const start=floor(y*unit)
    for(let j=start;j<H;j++){
      const d=(j-start)/(H-start)
      const shift=round((1+d*6)*sin(j*4.13+t*1.75))
      const src=max(0,2*start-j-1)
      for(let x=0;x<W;x++){
        const k=4*(src*W+min(W-1,max(0,x+shift)))
        const refl=(data[k]<<16)|(data[k+1]<<8)|data[k+2]
        put(4*(j*W+x),mixRGB(refl,mixRGB(0x030303,col,exposure),.32+d*.6),1,true)
      }
      if(noise(j,9)>.27)box(X+(1+d)*9*sin(t+j*19)-6,y+(j-start)/unit,3+noise(j)*14,.6,light,(1-d)*.6)
    }
    for(let j=0;j<192;j++)box(w*noise(j,4)+3*sin(j+t),y+(h-y)*noise(j,17),2+noise(j,15)*10,1,light,.05+.2*noise(j))
  }
  function pole(x,y,size){
    box(x,y,2,size,ink);box(x-6,y+3,14,2,ink);box(x-4,y+1,1,3,ink);box(x+5,y+1,1,3,ink)
    for(let k=0;k<2;k++)for(let j=0;j<120;j++)dot(x+j,y+3+sin(PI*j/120)*(13+4*k),ink)
  }
  function lamp(x,y){
    box(x,y,2,horizon-y+16,ink);box(x,y,15,2,ink);line(x,y+10,x+10,y,ink)
    box(x+10,y+2,7,2,light);halo(x+13,y+5,22,19,light,.5)
    for(let j=0;j<horizon-y;j++)box(x+10-j*.22,y+4+j,7+j*.45,1,light,.11)
    halo(x+13,horizon+9,13,19,light,.42)
    for(let i=0;i<12;i++)box(x+7+noise(i)*12,horizon+i*2,noise(i)*8,1,light,.41)
  }
  const current=height=>world.energyLayer?.pixels({W,H,unit,world,put,data},height,
    edge,rain?mixRGB(edge,sun,.54):light,rain?.86:woods?.62:dream?.46:.18,rush,'valley')
  if(rain||neon){
    skyline(0,horizon,far);skyline(1,horizon,near);current(horizon-h*.197);skyline(2,horizon,ink)
    if(rain){
      water(horizon,ink)
      for(let i=-1;i<=w/115+1;i++)lamp(i*115+29-drift%115,horizon-58)
      for(let i=0;i<37*weather;i++){
        const u=(t*1.8+noise(i,81))%1
        box(w*noise(i,11)-4*u,horizon+noise(i,23)*48,8*u,1,0x92c6ff,(1-u)*.44)
      }
    }
  }else if(storm){
    ridge(0,far,88,horizon+4);current(horizon-h*.137);ridge(1,near,59,horizon+7)
    if(world.flash>.015&&weather>0){
      const x0=w*(.15+.68*noise(world.bolt,5))
      let x=x0
      for(let j=0;j<horizon;j+=5){
        const X=x+noise(j,world.bolt)*15-7
        line(x,j,X,j+5,0xffedff,world.flash);halo(x,j,15,17,0xcb9bff,.29*world.flash)
        if(j%25===0)line(x,j,x+17,j+14,0xeebfff,.55*world.flash)
        x=X
      }
      halo(x0,30,w*.4,110,0xf5bbff,.34*world.flash)
    }
  }else if(woods){
    for(let k=0;k<4;k++){
      if(k===2)current(horizon-h*.197)
      const y=horizon+(k-1)*21,col=mixRGB(far,ink,.13+k*.25)
      box(0,y,w,h,col)
      for(let i=0;i<55;i++){
        const x=(noise(i,k+14)*(w+64)-drift*(k+1)*.39%(w+64)+w+64)%(w+64)-32
        pine(x,y+1,14+noise(i,k+30)*105*(.29+1.8*abs(x/w-.55)),col)
      }
      halo(w*(.5+.21*sin(t*.19+k)),y-9,w*.78,27,light,.24)
    }
    const x=w*.54+dx,y=horizon+3
    for(let j=-28;j<=28;j++){
      const top=y-41-sqrt(max(0,28*28-j*j)),gap=sqrt(max(0,18*18-j*j))
      box(x+j,top,1,abs(j)>18?y-top:28-gap*1.04,near)
      if(j%3===0)box(x+j,top,1,noise(j)*15,0x1c5152)
    }
    for(let i=0;i<6;i++)box(x-20-i*3,y+i*3,40+i*6,2,ink)
    for(let i=0;i<4;i++){
      const a=w*(.09+i*.255),b=y+19*sin(i*4)
      halo(a,b,10,6,light,.28);box(a-3,b,2,1,light);box(a+2,b,2,1,light)
    }
  }else{
    if(ambient){
      for(let j=0;j<6;j++){
        for(let x=0;x<W;x++){
          const u=x/W,y=h*(.43+.038*j+.087*sin(7*u+.31*t+j*.61)+.025*cos(u*15+j+t*.3))
          box(x/unit,y,.55,h,mixRGB(far,night,j/6))
          dot(x/unit,y,light,.49)
        }
      }
      current(h*.452)
      for(let i=0;i<9;i++){
        const x=w*(.12+.092*i),y=h*(.25+.08*sin(i+t*.14))
        halo(x,y,13,13,light,.38);oval(x,y,2,2,sun)
        if(i)line(x,y,x-w*.092,h*(.25+.08*sin(i-1+t*.14)),light,.49)
      }
    }else{
    ridge(0,far,epic?118:dream?49:85,horizon-5,true)
    ridge(1,near,epic?93:dream?30:57,horizon+1,epic)
    current(horizon-h*(epic?.194:retro?.13:.158))
    ridge(2,ink,epic?68:27,horizon+6)
    }
    if(retro){
      for(let j=0;j<4;j++){
        const base=horizon+j*15,col=mixRGB(near,ink,j*.31)
        for(let i=0;i<W;i++){
          const u=i/unit+drift*(.33+j*.64)
          const y=base+9*sin(u*.022+3*j)+4*sin(u*.056)
          box(i/unit,y,.55,h-y,col)
          if(noise(floor(u),j)>.63)box(i/unit,y-2,1,4,light,.53)
        }
      }
      for(let i=0;i<140;i++){
        const x=((noise(i,64)*w-drift*2.1)%w+w)%w
        const y=horizon+21+noise(i,8)*31
        line(x,y,x+sin(t+i)*3,y-6,ink,.66)
        dot(x+sin(t+i)*3,y-6,light)
      }
      const scroll=drift*2.6
      for(let j=-1;j<w/120+1;j++)pole(j*120-scroll%120+34,horizon-54,89)
      box(0,h*.8,w,h,ink);box(0,h*.8,w,2,light,.55)
      for(let x of [w*.04,w*.943]){box(x,0,8,h,ink);box(x+8,0,1,h,light,.28)}
      box(0,0,w,h*.065,ink);line(w*.04,0,w*.31,h*.8,light,.23)
    }else if(epic){
      for(let i=0;i<5;i++){
        const x=w*(.63+.062*i)+dx,y=horizon-71+i*10
        box(x,y,9,99,ink);box(x,y,2,74,far);box(x+3,y+3,1,25,light,.84)
        line(x,y,x+8,y-9,ink)
        halo(x+3,y+1,12,19,light,.36)
      }
      for(let i=0;i<w;i++){
        const y=h*.685+sin(i*.027)*12
        box(i,y,1,h,ink)
        box(i,y,1,1,far)
      }
      for(let j=0;j<8;j++){
        const x=w*.31+j*19+dx,y=horizon-15
        box(x,y,19,3,near);box(x,y,3,42,near);box(x,y,19,1,far)
        for(let i=0;i<17;i++)box(x+i,y+3,1,11-sqrt(max(0,64-(i-8)**2)),near)
        dot(x+1,y-1,light)
      }
    }else{
      water(horizon,ink)
      if(dream){
        for(let i=0;i<4;i++){
          const x=w*(.15+.239*i)+dx,y=h*(.31+.12*sin(4*i))+sin(t+i)*4,r=15+13*noise(i)
          for(let j=-r;j<r;j++)box(x+j,y,1,(r-abs(j))*(.9+.45*noise(floor(j))),mixRGB(ink,far,.41*noise(floor(j))))
          box(x-r,y,r*2,2,light)
          box(x+7,y-10,4,10,ink);box(x+8,y-8,1,3,sun)
          line(x+7,y-10,x+9,y-16,near);line(x+9,y-16,x+11,y-10,near)
          pine(x-4,y,18,ink);pine(x+6,y,12,ink)
          box(x+r*.55,y,2,horizon-y,light,.33);halo(x,y,r*1.4,12,light,.29)
        }
      }else if(!ambient){
        const x=w*.24+dx,y=horizon-4
        const bx=w*.56+sin(t*.37)*8,by=horizon+23+sin(t*.71)
        for(let j=0;j<4;j++)box(bx-11+j,by+j,22-j*2,1,ink)
        box(bx-3,by-5,4,5,ink);oval(bx-1,by-7,2,2,ink)
        line(bx,by-4,bx+11,by+5,ink)
        box(bx-8,by-3,2,3,0xffcf73);halo(bx-7,by-2,8,8,0xffc36d,.58)
        for(let j=0;j<5;j++)box(bx-8+sin(j+t)*3,by+5+j*2,4,1,0xffc774,.4)

        for(let j=-32;j<=32;j++)box(x+j,y-4+abs(j)*.13,1,5,ink)
        pine(x-16,y,29,ink);pine(x+20,y,21,ink)
        box(x-7,y-9,18,10,near)
        for(let j=0;j<=8;j++)box(x-10+j,y-8-j,23-2*j,1,ink)
        box(x+6,y-17,2,8,ink);box(x-3,y-6,4,4,0xffc783);box(x+5,y-6,3,4,0xffc783)
        halo(x,y-3,12,10,0xffb574,.49)
        for(let j=0;j<18;j++)box(x+sin(t+j)*4,horizon+j*1.5,4,1,0xffc783,.54-j*.026)
      }
    }
  }
  if(storm||neon){
    const center=w*.5+dx+sin(t*.71)*w*.053
    for(let y=horizon;y<h;y++){
      const z=(y-horizon)/(h-horizon),u=center+z*(w*.5-center)+sin(t*.94+z*5)*z*shake
      const z0=1/(z+.018),a=4+w*z*(storm?.73:.92)
      box(0,y,w,1,ink)
      const bar=((z0+drift*.063)%1)<.15
      if(neon&&bar)box(0,y,w,1,light,.55)
      box(u-a,y,a*2,1,mixRGB(near,ink,.37+z*.45))
      for(const side of [-1,1]){
        box(u+side*a,y,2+6*z,1,light,.92)
        if(((z0+drift*.079)%2)<.86)box(u+side*a*.36,y,1+z*6,1,0xffdbc7)
        if(storm){
          box(u+side*(a+5+z*12),y,1+4*z,1,light,.78)
          box(u+side*a-side*z*18,y,1+z*12,1,0x933652,.4)
        }
        if(neon)for(let j=1;j<9;j++)dot(u+side*j*a*.27,y,light,.59)
      }
    }
    for(let j=0;j<14;j++){
      const z=((j/14+drift*.002)%1)**3,y=horizon+z*h*.46
      for(const side of [-1,1]){
        const x=center+side*(w*.88*z+6)
        box(x,y-z*148,1+z*6,z*148,ink)
        line(x,y-z*148,x-side*z*24,y-z*128,light)
        halo(x-side*z*22,y-z*127,2+z*39,3+z*23,light,.65)
      }
    }
    if(neon)for(let j=0;j<3;j++){
      const x=w*.5,y=horizon-32,r=12+5*j,a=t*.6+j*.4
      for(let k=0;k<4;k++)line(x+r*cos(a+k*PI/2),y+r*sin(a+k*PI/2),x+r*cos(a+(k+1)*PI/2),y+r*sin(a+(k+1)*PI/2),light,.69)
    }
  }
  if(!rain&&!neon&&!storm&&!retro&&!ambient&&!dream){
    for(let side of [-1,1])for(let i=0;i<17;i++){
      const x=(side<0?0:w)+side*(i*6-36-(drift*.54)%6)
      pine(x,h*.88+noise(i)*26,(55+noise(i,24)*89)*(1-i/21),ink)
    }
  }
  // Retain particle identities through weather changes. No random per-frame input.
  for(let i=0;i<min(1100,weather*(storm?490:rain?350:112));i++){
    const k=noise(i,35),speed=.4+noise(i,44)
    const x=(noise(i,89)*w-world.windDrift*speed%w+w)%w
    const y=(k*h+world.fall*speed*29)%h
    if(storm||rain)line(x,y,x-(storm?8:1)*speed,y+speed*(storm?6:4),storm?0xffb4cb:0xa9cefb,.17+.43*k)
    else{
      const a=.46+.42*sin(i+t*1.3)
      if(i%6===0)halo(x,y,4,4,light,.33*a)
      dot(x,y,light,a)
    }
  }
  ctx.putImageData(frame,0,0)
}
// The railway is one coordinate system. Travel is integrated, so a change
// in musical speed never teleports a mountain, pier, pine or cloud.
function railway({w,h,W,H,unit,data,dot,box,line,oval,halo,put,world}){
  const {round,floor,sqrt,min,max}=Math
  const j=world.journey,t=world.waterTime,wx=world.windTime,cam=world.cam
  const travel=world.steps,skyShift=world.signature
  const wet=clamp01(j.rain*world.weather),cloud=clamp01(j.cloud*world.weather)
  const warm=smooth01(clamp01((j.warmth-.18)*2.24+.044*skyShift))
  const ink=0x090f24,lit=0xffdb93,blend=mixRGB
  function tone(cool,gold,overcast){
    return blend(blend(cool,gold,warm),overcast,cloud*.28+wet*.67)
  }
  const zenith=tone(0x080f32,0x382b68,0x101a30)
  const mid=tone(0x3a5893,0xe76981,0x3b5173)
  const rim=tone(0x7de3ec,0xffbc64,0x7891a2)
  const snow=tone(0xabccfa,0xffdfa8,0x7f96ae)
  const sun=tone(0xedfcff,0xffebaf,0xb8d8ea)
  const water=tone(0x0e2547,0x42234a,0x19253b)
  const shake=cam*j.drive**3*(.5+j.wind)
  const pan=cam*3*sin(world.sway*.22)+shake*sin(world.sway*7)
  const lift=cam*2*cos(world.sway*.34)+shake*cos(world.sway*9)
  const sea=round(h*(.582-world.inset)+lift+(j.depth-.5)*cam*7)
  const sx=w*(.694+.043*skyShift)+pan,sy=h*(.177+.111*warm+.063*(1-j.light)-world.inset*.53)+lift
  const radius=min(17+8*j.light,h*.098)
  const mod=(v,m)=>((v%m)+m)%m
  for(let y=0;y<Math.ceil(sea*unit);y++){
    const v=y/(sea*unit)
    const col=v<.59?blend(zenith,mid,(v/.59)**1.37):blend(mid,rim,(v-.59)/.41)
    for(let x=0;x<W;x++)put((y*W+x)*4,col)
  }
  for(let i=0;i<420;i++){
    const x=hashPixel(i,32)*w+pan*.2,y=hashPixel(i,12)*sea*.82
    const a=clamp01((.65+.28*sin(t*1.9+i)+.07*world.sparkle)*(1-warm*.72)*(1-cloud*.75))
    if(i<13){halo(x,y,5,5,sun,.24*a);box(x-1,y,3,1,sun,a*.8);box(x,y-1,1,3,sun,a*.8)}
    dot(x,y,0xffffff,a)
  }
  halo(sx,sy,108,88,rim,.42)
  halo(sx,sy,radius*1.96,radius*1.96,sun,.36)
  oval(sx,sy,radius,radius,sun,.99-cloud*.25)
  // Three layers of pixel clouds, with ragged edges lit from beneath.
  for(let k=0;k<3;k++){
    const base=sea*(.22+.227*k)
    for(let ix=0;ix<W;ix++){
      const x=ix/unit,u=x+wx*(.53+k*.57)+k*73+pan
      const thick=terrainNoise(u/54,k+51)+.37*terrainNoise(u/14,k)+.12*terrainNoise(u/4,k*9)
      const depth=(thick-.986+.82*cloud)*(19+24*cloud)
      if(depth<=0)continue
      const y=base+floor(terrainNoise(u/64,77+k)*6)
      const a=clamp01(depth*.29)*clamp01(.37+cloud*.68)*min(1,world.weather)
      const color=blend(zenith,mid,.16+k*.21)
      box(x,y-depth,.49,depth,color,a)
      box(x,y-1,.49,1,blend(rim,sun,.31),a*(.78-cloud*.41))
      if(depth>9)box(x,y-depth*.54,.49,depth*.43,mid,a*.32)
      if(depth>13)box(x,y+2,.49,1,rim,.36*a)
    }
  }
  world.energyLayer?.pixels({W,H,unit,world,put,data},sea*.63,rim,sun,wet*.67+j.mist*.33,j.drive,'sky')
  const ridge=(x,k)=>{
    const u=x+travel*[.038,.107,.24][k]+pan*(k+1)*.38
    const n=terrainNoise(u/64,k*19+7)*.59+terrainNoise(u/21,k+12)*.26+terrainNoise(u/7,k+2)*.12+terrainNoise(u/2,k)*.047
    return (n+.12)*(1-.46*exp(-(((x-sx)/(w*.196))**2)))
  }
  for(let k=0;k<3;k++){
    if(k===2)world.energyLayer?.pixels({W,H,unit,world,put,data},sea-h*.161,rim,sun,wet*.67+j.mist*.33,j.drive,'valley')
    const shade=blend(tone(0x3c5183,0x86456b,0x364c66),ink,k*.354)
    const rock=blend(shade,rim,.11+.21*j.mist)
    const scroll=travel*[.038,.107,.24][k]+pan*(k+1)*.38
    for(let ix=0;ix<W;ix++){
      const x=ix/unit,z=ridge(x,k),u=x+scroll
      const y=round(sea-(87-26*k)*z*(.84+.36*j.depth))
      const side=terrainNoise(u/11,k+9)
      box(x,y,.45,sea-y+1,blend(shade,rock,side*.77))
      if(k===0){
        const edge=14*(z-.45)+8*terrainNoise(u/7,31)+2*sin(u*1.23)
        if(edge>1)box(x,y,.49,edge,blend(rock,snow,.34+.65*side))
        if(edge>4)box(x,y,.49,1,snow,.84)
      }
      if(k===2){
        const tree=hashPixel(floor(u),21)*6
        box(x,y-tree,.46,tree+1,shade)
      }
    }
    halo(w*.52,sea,w*.86,23+36*j.mist,rim,.23+j.mist*.31)
  }
  // Houses travel with the distant shore. Their windows stay in the same rooms.
  const shore=travel*.29+pan
  for(let i=floor(shore/9)-2;i<(w+shore)/9+1;i++){
    const x=round(i*9-shore),v=hashPixel(i,41)
    if(v<.29)continue
    const height=round(3+6*hashPixel(i,19)),y=sea-height
    box(x,y,7,height,ink)
    for(let n=0;n<4;n++)box(x+n-1,y-n,9-2*n,1,ink)
    if(v>.8)box(x+5,y-5,1,5,ink)
    box(x+1,y+1,2,2,lit,.88-.39*j.light);dot(x+5,y+1,lit)
    halo(x+2,y+2,7,6,lit,.12+.18*(1-j.light))
  }
  // Ripple the scenery already painted above the water line.
  const lineY=floor(sea*unit)
  for(let iy=lineY;iy<H;iy++){
    const y=iy/unit,d=y-sea
    const wave=sin(iy*1.83+t*2.3)+.46*sin(t*4-iy*.84)
    const dx=round(unit*wave*(1+.09*d)*(1+j.wind))
    const src=max(0,lineY-1-floor((iy-lineY)*.89))
    const opacity=clamp01(.23+.0067*d)
    for(let ix=0;ix<W;ix++){
      const p=(src*W+min(W-1,max(0,ix+dx)))*4
      const col=(data[p]<<16)|(data[p+1]<<8)|data[p+2]
      put((iy*W+ix)*4,blend(col,blend(0x030303,water,world.exposure),opacity),1,true)
    }
    if(hashPixel(iy,2)>.31)box(sx+dx/unit-7+wave*5,y,4+14*hashPixel(iy,16),.6,sun,clamp01(.73-.006*d-cloud*.31))
  }
  for(let i=0;i<240;i++){
    const x=w*hashPixel(i,14)+sin(i+t)*4,y=sea+hashPixel(i,134)*(h-sea)
    box(x,y,2+hashPixel(i,65)*12,1,rim,.17+.13*sin(i+t*2))
  }
  // A distant flock keeps formation and slowly slips past the setting sun.
  for(let i=0;i<7;i++){
    const x=mod(w*.32+t*3.8+(i-3)*8,w+40)-20
    const y=h*(.28-world.inset*.5)+abs(i-3)*3+sin(i+t*.54)*2+lift
    const wing=round(sin(4*t+i)*1.6)-1
    line(x-3,y+wing,x,y,ink,.88);line(x,y,x+3,y+wing,ink,.88)
  }
  const rail=sea+round(h*.109+cam*1.3*sin(world.sway*.37))
  const deck=travel+pan
  for(let i=floor(deck/39)-1;i<(w+deck)/39+1;i++){
    const x=round(i*39-deck)
    box(x,rail,5,h,ink);box(x+1,rail,1,h,mid,.41)
    for(let k=0;k<39;k++){
      const depth=18-sqrt(max(0,18**2-(k-19)**2))
      box(x+k,rail+3,1,depth+1,ink)
      dot(x+k,rail+4+depth,mid,.6)
    }
    box(x,rail+2,37,1,mid,.59)
    for(let k=0;k<39;k+=4)box(x+k,rail-3,1,3,ink)
  }
  box(0,rail,w,4,ink);box(0,rail-3,w,1,ink)
  // Follow a small overnight electric train rather than resetting its position.
  const head=round(w*(.67+.054*sin(world.sway*.16))+.9*pan),y=rail-15
  for(let i=3;i>=0;i--){
    const x=head-39-i*41,red=blend(0x953546,0xe67550,j.light)
    box(x-3,rail-4,9,3,ink);box(x,y-1,38,15,ink)
    box(x+1,y,36,11,red);box(x+2,y-2,32,2,0x232138);box(x+2,y-2,32,1,snow,.76)
    box(x+1,y+1,36,6,0x282239);box(x+1,y+8,36,1,0xffc271)
    for(let k=0;k<6;k++){
      const u=x+3+k*5
      box(u,y+2,4,4,lit,.88+.09*world.sparkle)
      box(u,y+2,4,1,sun)
      if(hashPixel(k,i+86)>.5){box(u+1,y+4,2,2,ink,.92);dot(u+2,y+3,ink)}
    }
    box(x+33,y+1,3,10,0x472433);box(x+34,y+2,2,4,lit,.77)
    for(const offset of [5,29]){box(x+offset,y+12,6,3,ink);dot(x+offset+1,y+13,mid)}
    if(i%2===0){
      line(x+13,y-2,x+18,y-6,ink);line(x+18,y-6,x+13,y-10,ink)
      box(x+9,y-10,9,1,ink)
    }
  }
  box(head-2,y+4,3,7,ink);box(head,y+7,2,2,sun)
  halo(head+2,y+8,17,9,lit,.58)
  for(let i=0;i<31;i++)box(head+i,y+8-i*.09,1,1+i*.27,lit,.27*(1-i/31))
  for(let i=floor(deck/96)-1;i<(w+deck)/96+1;i++){
    const x=round(i*96-deck)
    box(x,y-17,2,33,ink);box(x-4,y-14,10,1,ink)
    for(let k=0;k<96;k++)dot(x+k,y-14+4*sin(k*PI/96),ink)
  }
  // Near embankment, grass, wildflowers and occasional foreground pines.
  const close=travel*1.68+pan*2
  for(let ix=0;ix<W;ix++){
    const x=ix/unit,u=x+close
    const bank=h*.845-15*terrainNoise(u/39,23)-6*terrainNoise(u/6,5)
    box(x,bank,.48,h-bank,ink)
    const r=hashPixel(floor(u),4)
    if(r>.5)line(x,bank,x-j.wind*3,bank-7*r,ink)
    if(r>.93)box(x-j.wind*3,bank-7*r,2,2,lit,.7)
  }
  for(let n=floor(close/81)-1;n<(w+close)/81+1;n++){
    const x=round(n*81-close),size=15+hashPixel(n,4)*46
    for(let k=1;k<size;k++){
      const r=k*(.09+.13*hashPixel(floor(k/2),n))
      box(x-r-j.wind*2*(1-k/size),h*.85-size+k,2*r+1,1,ink)
    }
  }
  // Integrated advection preserves droplet paths as the wind rises and falls.
  for(let i=0;i<420;i++){
    const r=hashPixel(i,1),v=.61+.65*r
    const x=mod(hashPixel(i,2)*w-wx*v*2.6,w)
    const y=mod(hashPixel(i,3)*h+t*113*v,h)
    const a=clamp01((wet-hashPixel(i,4))*.95+.037*wet)
    if(a>.003)line(x,y,x-5*j.wind*v,y+7*v,snow,a)
    if(i<74){
      const u=mod(hashPixel(i,24)*w-travel*.53,w),z=h*(.56+.31*hashPixel(i,33))+sin(i+t)*4
      const shine=(1-wet)*(.46+.31*sin(i+t*1.9)+.18*world.sparkle)
      halo(u,z,4,4,lit,shine*.26);dot(u,z,lit,shine)
    }
  }
  const dim=clamp01(.115-.16*j.light+.14*wet)
  box(0,0,w,h,0x040b20,dim)
}
