const {createCanvas}=require('@napi-rs/canvas')
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=['audio','render','atmosphere','landscapes','environments'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')
const {Universe,Meter,Environment,backgrounds}=new Function('document',source+'\nreturn {Universe,Meter,Environment,backgrounds}')({createElement:()=>createCanvas(1,1)})
const s={motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const m=new Meter()
for(let i=0;i<24;i++)m.observeOnset(i*.5)
assert(Math.abs(m.tempo-120)<.1)
Object.assign(m,{bass:.65,mid:.46,high:.26,energy:.7})
const hats=new Meter()
for(let i=0;i<24;i++)hats.observeOnset(i*.375)
assert(Math.abs(hats.tempo-80)<.1)
const world=new Environment()
m.atmosphere=null
for(let i=0;i<170;i++){
 const target=world.update(s,m,.1)
 assert.equal(target,'Journey')

}
const w=640,h=360,el=createCanvas(w,h),c=el.getContext('2d'),u=new Universe(el)
const grid=createCanvas(w*2,h*3),g=grid.getContext('2d')
const composite=createCanvas(w*2,h*3),a=composite.getContext('2d')
const hashes=new Set()
for(const [i,environment] of backgrounds.slice(-6).entries()){
 s.environment=environment
 const bg=new Environment()
 bg.current=environment
 bg.draw(c,w,h,s,new Meter(),.01,false,false)
 const start=el.toBuffer('image/png')
 for(let j=0;j<95;j++)bg.update(s,m,.1)
 bg.draw(c,w,h,s,m,.1,false,false)
 const live=el.toBuffer('image/png')
 assert(!live.equals(start))
 hashes.add(require('node:crypto').createHash('sha256').update(live).digest('hex'))
 const x=i%2*w,y=Math.floor(i/2)*h
 g.drawImage(el,x,y)
 u.world.copyState(bg)
 u.draw(0,s,m,12,.05)
 a.drawImage(el,x,y)
 a.font='bold 17px sans-serif';a.fillStyle='#e2efff';a.fillText(environment,x+20,y+30)
 const portrait=createCanvas(240,460)
 bg.draw(portrait.getContext('2d'),240,460,s,m,.1,true,false)
 assert(portrait.toBuffer('image/png').length>1000)
}
assert.equal(hashes.size,6)
if(process.argv[2]){
 fs.writeFileSync(process.argv[2]+'/worlds.png',grid.toBuffer('image/png'))
 fs.writeFileSync(process.argv[2]+'/Musika-backgrounds.png',composite.toBuffer('image/png'))
}
const fade=new Environment()
s.environment='Cosmos';fade.draw(c,w,h,s,m,.1,false,false)
s.environment='Terrain';fade.draw(c,w,h,s,m,.1,false,false)
assert(fade.age>0 && fade.age<1 && fade.previous)
for(let i=0;i<11;i++)fade.draw(c,w,h,s,m,.1,false,false)
for(let i=0;i<6;i++)fade.draw(c,w,h,s,m,.1,false,false)
assert.equal(fade.previous,null)
console.log('Tempo, automatic selection, six dynamic landscapes and portrait rendering passed')
