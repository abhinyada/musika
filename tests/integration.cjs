const {createCanvas}=require('@napi-rs/canvas')
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=['audio','render','atmosphere','landscapes','environments'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')
const {Environment,Meter,backgrounds}=new Function('document',source+'\nreturn {Environment,Meter,backgrounds}')({createElement:()=>createCanvas(1,1)})
const s={worldMotion:1,weather:1,motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const m=new Meter()
Object.assign(m,{energy:.56,bass:.65,mid:.47,high:.28,beat:.58})
for(let i=0;i<2048;i++)m.wave[i]=.34*Math.sin(i*.023)+.17*Math.cos(i*.057)
for(let i=0;i<1024;i++)m.bins[i]=Math.round(224*Math.exp(-i/300)*(.65+.32*Math.cos(i*.53)))
const dir=process.argv[2]
for(const name of backgrounds){
 s.environment=name
 for(const portrait of [false,true]){
  const w=portrait?240:dir?640:400,h=portrait?428:w*9/16
  const el=createCanvas(w,h),c=el.getContext('2d')
  const scenes=new Set()
  let steps
  for(const mode of [6,0,1,2,3,4,5]){
   const u=new Environment()
   for(let j=0;j<60;j++)u.advance(s,m,.05,mode)
   u.draw(c,w,h,s,m,0,false,true,mode)
   steps??=u.steps
   assert.equal(u.steps,steps)
   const frame=el.toBuffer('image/png')
   scenes.add(require('node:crypto').createHash('sha256').update(frame).digest('hex'))
   if(dir)fs.writeFileSync(dir+'/'+name+(portrait?'-p':'')+mode+'.png',frame)
  }
  assert.equal(scenes.size,7,name+' portrait='+portrait)
 }
}
console.log('Six distinct instruments and clean scenery in both orientations across',backgrounds.length,'worlds')

// Crossfading and changing direction mid-fade must keep advancing the railway.
const world=new Environment()
s.environment='Auto'
world.advance(s,m,.1,1)
const layer=world.energyLayer
layer.animate=true
world.advance(s,m,.4,4)
assert(layer.weights[1]>0&&layer.weights[4]>0)
const travel=world.steps
layer.animate=true
world.advance(s,m,.05,5)
assert(layer.weights[1]>0&&layer.weights[4]>0&&layer.weights[5]>0)
for(let i=0;i<10;i++)world.advance(s,m,.1,5)
assert.equal(layer.weights[5],1)
assert.equal(layer.weights[4],0)
assert(world.steps>travel)
