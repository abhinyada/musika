const assert=require('node:assert/strict'),fs=require('node:fs')
const {createCanvas}=require('@napi-rs/canvas')
const src=['audio','render','atmosphere','landscapes','environments','encode'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n').split('async function encode(job)')[0]
const {Environment,Engine,Meter,simulation,stamp}=new Function('document',src+'\nreturn {Environment,Engine,Meter,simulation,stamp}')({createElement:()=>createCanvas(1,1)})
const s={environment:'Auto',worldMotion:1,weather:1,motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,transition:1,beats:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const engine=new Engine({})
engine.m.bins.fill(228)
engine.m.wave.fill(.32)
engine.m.update(.02,42,48000,1,1)
assert(engine.m.beat>0)
engine.discontinuity()
assert.equal(engine.m.peak,.24)
engine.m.wave.fill(.38);engine.m.bins.fill(245)
engine.m.update(.02,1,48000,1,1)
assert.equal(engine.m.beat,0)
const m=new Meter()
Object.assign(m,{bass:.52,energy:.7,mid:.2,high:.34})
const surface=createCanvas(400,225),ctx=surface.getContext('2d')
for(const hz of [30,60,120]){
 const env=new Environment()
 let paints=0
 env.paint=()=>paints++
 for(let j=0;j<hz;j++)env.draw(ctx,400,225,s,m,1/hz,false,false,6)
 assert(Math.abs(paints-Math.min(60,hz))<=1,hz+' Hz drew '+paints)
}
for(let from=0;from<7;from++)for(let to=0;to<7;to++){
 if(from===to)continue
 const env=new Environment()
 env.advance(s,m,.01,from)
 if(!env.energyLayer)env.advance(s,m,.01,to)
 env.advance(s,m,.01,from)
 const e=env.energyLayer
 e.animate=true
 const at=env.steps
 for(let i=0;i<55;i++){
  env.advance(s,m,0,to,1/60)
  assert.equal(env.steps,at)
  const total=e.weights.reduce((a,b)=>a+b,0)
  assert(total<=1.000001)
  if(from!==6&&to!==6)assert(Math.abs(1-total)<1e-6)
 }
 assert.equal(e.visible,to!==6)
 if(to!==6)assert.equal(e.weights[to],1)
}
const env=new Environment()
env.draw(ctx,400,225,s,m,.1,false,true,6)
const palette=s.colors.map(()=> '#ffeedd')
env.draw(ctx,400,225,{...s,colors:palette},m,.12,false,true,6)
assert.notDeepEqual(env.palette,palette)
const still=new Environment()
still.copyState(env);still.draw(ctx,400,225,{...s,colors:palette},m,0,false,true,6)
assert.deepEqual(still.palette,env.palette)
// Rasterizing intermediate frames must never change the final simulation state.
const samples=Float32Array.from({length:96000},(_,i)=>Math.sin(i*.018)*(i<48000?.006:.48))
for(let mode=0;mode<=6;mode++){
 const settings={...s,mode}
 const render=step=>{
  const advance=simulation([samples],settings)
  for(let at=0;at<=72000;at+=step){
   const {world,m}=advance(at)
   world.draw(ctx,400,225,settings,m,0,false,true)
  }
  return surface.toBuffer('image/png')
 }
 assert(render(24000).equals(render(72000)),'Pre-roll drift in mode '+mode)
}
for(const fps of [30,60]){
 let elapsed=0
 for(let i=0;i<fps*180;i++)elapsed+=stamp((i+1)*48000/fps)-stamp(i*48000/fps)
 assert.equal(elapsed,180000000)
}
console.log('Discontinuity, refresh cadence, all 42 paused fades, palette snapshot, seven deterministic renders and sample timestamps passed')
