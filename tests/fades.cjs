const fs=require('node:fs'),assert=require('node:assert/strict')
const src=['audio','render','atmosphere','landscapes','environments'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')
const {EnergyLayer,Meter}=new Function(src+'\nreturn {EnergyLayer,Meter}')()
const m=new Meter(),s={environment:'Auto',motion:1,sense:1,density:1,glow:1}
const world={journey:{drive:.4}}
let failed=0,total=0
for(const schedule of [[1/60],[1/30],[1/120],[.016,.017,.016,.033,.014,.019],[.042,.083,.064]]){
 for(let from=0;from<=6;from++)for(let to=0;to<=6;to++){
  if(from===to)continue
  const layer=new EnergyLayer()
  layer.advance(from,s,m,0,world)
  layer.animate=true
  let t=0,invalid=false,last=0
  for(let i=0;t<4;i++){
   const dt=schedule[i%schedule.length]
   layer.advance(to,s,m,dt,world)
   t+=dt
   const v=layer.weights[to]??0
   if(v+1e-6<last||layer.weights.some(x=>!Number.isFinite(x)||x<0||x>1))invalid=true
   if(t>.851&&(layer.start||v!==(to===6?0:1)))invalid=true
   last=v
  }
  total++
  if(invalid)failed++
 }
}
console.log({failed,total})
assert.equal(failed,0)
