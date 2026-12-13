const {createCanvas}=require('@napi-rs/canvas')
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=['audio','render','atmosphere','landscapes','environments'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')
const {Environment,Meter,backgrounds}=new Function('document',source+'\nreturn {Environment,Meter,backgrounds}')({createElement:()=>createCanvas(1,1)})
const s={mode:3,worldMotion:1,weather:1,motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}

for(const name of backgrounds)for(const [w,h] of [[800,450],[360,640]]){
 const el=createCanvas(w,h),c=el.getContext('2d')
 const u=new Environment(),m=new Meter()
 s.environment=name
 m.mid=.46;m.energy=.54;m.bass=.52;m.high=.3
 for(let j=0;j<m.wave.length;j++)m.wave[j]=.32*Math.sin(j*.024)+.14*Math.sin(j*.075)+.07*Math.cos(j*.24)
 for(let j=0;j<135;j++)u.advance(s,m,1/60)
 u.draw(c,w,h,s,m,0,false,true)
 const before=el.toBuffer('image/png')

 if(process.argv[2])fs.writeFileSync(process.argv[2]+'/'+name+(w<h?'-tall':'')+'.png',before)
 // Keep all band energies fixed while changing only the PCM trace.
 const trace=u.energyLayer.wave.trace
 assert(trace.some(v=>Math.abs(v)>.1))
 trace.fill(0)
 u.draw(c,w,h,s,m,0,false,true)
 assert(!before.equals(el.toBuffer('image/png')),name+' must use PCM')
 u.draw(c,w,h,s,m,0,false,true,6)
 assert(!before.equals(el.toBuffer('image/png')),name)
}

console.log('Integrated waveform tested across',backgrounds.length,'environments')
