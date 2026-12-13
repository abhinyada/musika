const {createCanvas}=require('@napi-rs/canvas')
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=['audio','render','atmosphere','landscapes','environments'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')
const {Universe,Meter,Environment,backgrounds}=new Function('document',source+'\nreturn {Universe,Meter,Environment,backgrounds}')({createElement:()=>createCanvas(1,1)})
const s={motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const m=new Meter()
Object.assign(m,{bass:.65,mid:.46,high:.26,energy:.7})
const w=600,h=336,el=createCanvas(w,h),c=el.getContext('2d'),u=new Universe(el)
const grid=createCanvas(w*3,h*3),g=grid.getContext('2d')
const composite=createCanvas(w*3,h*3),a=composite.getContext('2d')
const hashes=new Set()
for(const [i,environment] of backgrounds.slice(1,10).entries()){
 s.environment=environment
 const bg=new Environment()
 bg.current=environment
 bg.draw(c,w,h,s,new Meter(),.01,false,false)
 const start=el.toBuffer('image/png')
 for(let j=0;j<95;j++)bg.update(s,m,.1)
 bg.rain=environment==="Melancholic"?1:0;bg.tint="#acd9ff"
 bg.draw(c,w,h,s,m,.1,false,false)
 const live=el.toBuffer('image/png')
 assert(!live.equals(start))
 hashes.add(require('node:crypto').createHash('sha256').update(live).digest('hex'))
 const x=i%3*w,y=Math.floor(i/3)*h
 g.drawImage(el,x,y)
 u.world.copyState(bg)
 m.beat=environment==='Aggressive'?1:0;m.last=11;u.draw(6,s,m,12,.05)
 a.drawImage(el,x,y)
 a.font='bold 17px sans-serif';a.fillStyle='#e2efff';a.fillText(environment,x+20,y+30)
 const portrait=createCanvas(240,460)
 bg.draw(portrait.getContext('2d'),240,460,s,m,.1,true,false)
 assert(portrait.toBuffer('image/png').length>1000)
}
assert.equal(hashes.size,9)
if(process.argv[2]){
 fs.writeFileSync(process.argv[2]+'/plain.png',grid.toBuffer('image/png'))
 fs.writeFileSync(process.argv[2]+'/Musika-pixels.png',composite.toBuffer('image/png'))
}
const fade=new Environment()
s.environment='Melancholic';fade.draw(c,w,h,s,m,.1,false,false)
s.environment='Epic';fade.draw(c,w,h,s,m,.1,false,false)
assert.equal(fade.outgoing,'Melancholic')
assert(fade.previous&&fade.rain>0)
for(let i=0;i<17;i++)fade.draw(c,w,h,s,m,.1,false,false)
assert.equal(fade.previous,null)
console.log('Nine atmospheres, portrait mode and live fades passed')
const testWorld=new Environment()
testWorld.current='Aggressive'
s.environment='Aggressive'
s.pixel=1
m.songSeed=34
m.beat=1;m.last=22
testWorld.draw(c,w,h,s,m,.05,false,false)
assert(testWorld.flash>0)
const normal=testWorld.layer.width
s.pixel=2;s.weather=0;s.worldMotion=0
const distance=testWorld.distance
testWorld.draw(c,w,h,s,m,.1,false,false)
assert(testWorld.layer.width<normal)
assert.equal(testWorld.distance,distance)
assert.equal(testWorld.weather,0)
const speeds=['Peaceful','Aggressive'].map(name=>{
 const e=new Environment();e.current=name
 e.update({...s,worldMotion:1,environment:name},m,.1)
 return e.distance
})
assert(speeds[1]>speeds[0]*10)
console.log('Pixel scaling, weather, motion, storm and pace checks passed')
