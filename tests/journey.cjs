const fs=require('node:fs'),assert=require('node:assert/strict')
const {createCanvas}=require('@napi-rs/canvas')
const code=['audio','render','atmosphere','landscapes','environments'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')
const {Universe,Meter,Atmosphere}=new Function('document',code+'\nreturn {Universe,Meter,Atmosphere}')({createElement:()=>createCanvas(1,1)})
const el=createCanvas(768,432),u=new Universe(el),m=new Meter(),a=new Atmosphere()
const s={environment:'Auto',motion:1,worldMotion:1,weather:1,camera:1,light:1,transition:1,pixel:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
a.rows=Array.from({length:64},(_,i)=>{
 const power=i<18?.19:i<38?.92:.22
 return {energy:power,bright:power*.74,bass:power*.6,mid:.32,attack:power,rhythm:power,
   harmony:power-.52,tempo:90+power*50,density:.6,range:.46,tonal:.45,high:power*.4}
})
const world=u.world
let layer,oldDrive=world.journey.drive
for(let i=0;i<640;i++){
 const t=i/10
 m.atmosphere=a.read(m,t,.1,s.transition,48000,false)
 m.songSeed=a.seed
 const previous=world.steps
 if(i%16===0||[179,180,181,379,380,381].includes(i)){
   u.draw(6,s,m,t,.1,true)
   layer??=world.layer
   assert.equal(layer,world.layer)
   assert(!world.previous)
 }else world.update(s,m,.1)
 assert.equal(world.current,'Journey')
 assert(world.steps>=previous)
 assert(Math.abs(world.journey.drive-oldDrive)<.055)
 oldDrive=world.journey.drive
}
assert(a.plan.length>=3)
const before=world.steps
s.worldMotion=0
u.draw(6,s,m,65,.1,true)
assert.equal(world.steps,before)
el.width=360;el.height=786
u.draw(6,s,m,66,.1,true)
assert(el.toBuffer('image/png').length>8000)
console.log('One persistent world across',a.plan.length,'sections, smooth travel, pause control and portrait render passed')
