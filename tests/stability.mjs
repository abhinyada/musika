// Production build, real media element and Web Audio, no mocked clocks.
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
function track(name,seconds=42){
 const hz=24000,n=hz*seconds,b=Buffer.alloc(44+2*n)
 b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8)
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(hz,24);b.writeUInt32LE(hz*2,28);b.writeUInt16LE(2,32)
 b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40)
 for(let i=0;i<n;i++){
  const t=i/hz,f=t%.375,sin=x=>Math.sin(2*Math.PI*x)
  const calm=.005*(sin(220*t)+.6*sin(330*t))
  const hard=.6*sin(64*t)*Math.exp(-f*8)+.21*Math.tanh(6*sin(176*t))+.16*sin(4900*t)*Math.exp(-f*22)
  const v=name==='quiet'?calm:name==='aggressive'?hard:[calm,hard,0,.26*sin(440*t)][Math.floor(t/2)%4]
  b.writeInt16LE(Math.round(v*32000),44+i*2)
 }
 return {name:name+'.wav',mimeType:'audio/wav',buffer:b}
}
const names=['World','Nebula','Tunnel','Pulse','Waveform','Storm','Aurora']
const graph=names.map(n=>names.filter(x=>x!==n))
const tour=[]
function visit(name){
 const dest=graph[names.indexOf(name)]
 while(dest.length)visit(dest.pop())
 tour.push(name)
}
visit('World')
assert.equal(new Set(tour.slice(1).map((n,i)=>tour[i]+'>'+n)).size,42)
const server=await preview({preview:{host:'127.0.0.1',port:4180}})
let browser
try{
 const exe=process.env.CHROME_PATH
 browser=await chromium.launch({...(exe?{executablePath:exe}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:800,height:500}})
 const errors=[],warnings=new Set()
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());if(msg.type()==='warning')warnings.add(msg.text())})
 await p.addInitScript(()=>{
  window.audit={frames:[],reads:0,peak:0,urls:new Set(),active:0,draws:0}
  const create=URL.createObjectURL,revoke=URL.revokeObjectURL
  URL.createObjectURL=blob=>{const id=create.call(URL,blob);audit.urls.add(id);return id}
  URL.revokeObjectURL=id=>{audit.urls.delete(id);revoke.call(URL,id)}
  const WorkerBase=window.Worker
  window.Worker=class extends WorkerBase{
   constructor(...args){super(...args);audit.active++}
   terminate(){if(!this.done)audit.active--;this.done=true;super.terminate()}
  }
  const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays
  gl.drawArrays=function(...args){audit.gl=this;audit.draws++;return draw.apply(this,args)}
  const read=AnalyserNode.prototype.getFloatTimeDomainData
  AnalyserNode.prototype.getFloatTimeDomainData=function(arr){
   read.call(this,arr)
   audit.reads++
   for(let i=0;i<arr.length;i+=8)audit.peak=Math.max(audit.peak,Math.abs(arr[i]))
  }
  let last
  function count(t){if(last)audit.frames.push(t-last);last=t;requestAnimationFrame(count)}
  requestAnimationFrame(count)
 })
 await p.goto('http://127.0.0.1:'+server.httpServer.address().port+'/musika/')
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id)
 const hash=async()=>createHash('sha256').update(await p.evaluate(()=>document.querySelector('#stage').toDataURL())).digest('hex')
 const playing=()=>p.waitForFunction(()=>{const a=document.querySelector('audio');return !a.paused&&!a.seeking&&a.currentTime>.2&&audit.reads>3})
 const load=async name=>{
  await p.setInputFiles('#files',track(name))
  await p.waitForFunction(n=>document.querySelector('#song').textContent===n,name)
  await playing()
 }
 await load('quiet')
 await p.waitForTimeout(750)
 await click('play')
 await p.waitForTimeout(550)
 const frozen=await hash()
 await p.waitForTimeout(600)
 const stable=frozen===await hash()
 console.log('Pause pixel stability:',stable)
 await click('play')
 await playing()
 await click('Effects')
 await p.selectOption('#environment','Pixelscape')
 await click('close')
 await click('Tunnel')
 await p.waitForTimeout(1700)
 await click('Effects')
 await p.selectOption('#environment','Auto')
 await click('close')
 await p.waitForTimeout(400)
 if(!process.env.BASELINE){
  await click('Effects')
  await p.selectOption('#environment','Fluid')
  await p.waitForFunction(()=>audit.draws>2)
  const loss=await p.evaluate(()=>{
   audit.loss=audit.gl.getExtension('WEBGL_lose_context')
   if(!audit.loss)return false
   audit.loss.loseContext();return true
  })
  if(loss){
   await p.waitForFunction(()=>audit.gl.isContextLost())
   await p.waitForTimeout(300)
   await p.evaluate(()=>{audit.draws=0;audit.loss.restoreContext()})
   await p.waitForFunction(()=>!audit.gl.isContextLost()&&audit.draws>1)
   console.log('WebGL context recovered')
  }
  await p.selectOption('#environment','Auto')
  await click('close')
  await p.waitForTimeout(1800)
  await p.evaluate(()=>audit.frames.length=0)
  // Inspect actual pixels long after the end of a fade. A selected button
  // alone cannot catch negative mix weights or invisible effects.
  await click('play')
  const light=value=>p.evaluate(v=>{const el=document.querySelector('#light');el.value=v;el.dispatchEvent(new Event('input'))},value)
  await light(0)
  const readFrame=()=>p.evaluate(()=>{
    const sample=document.createElement('canvas')
    sample.width=400;sample.height=170
    const ctx=sample.getContext('2d',{willReadFrequently:true})
    const source=document.querySelector('#stage')
    ctx.drawImage(source,0,0,400,250)
    const a=ctx.getImageData(0,0,400,170).data
    if(!window.cleanFrame)window.cleanFrame=a
    let n=0
    for(let i=0;i<a.length;i+=4){
      if(Math.abs(a[i]-cleanFrame[i])+Math.abs(a[i+1]-cleanFrame[i+1])+Math.abs(a[i+2]-cleanFrame[i+2])>=90)n++
    }
    return n/680
  })
  for(const n of names){
   await click(n)
   await p.waitForTimeout(1450)
   const coverage=await readFrame()
   console.log(n,coverage.toFixed(2),'%')
   if(n!=='World')assert(coverage>=.6,n+' missing')
  }
  await light(1)
  await click('play')
  await playing()
  const hits=new Set()
  for(const [i,name] of tour.entries()){
   if(i===15||i===29)await load(i===15?'aggressive':'dynamic')
   await click(name)
   await p.waitForTimeout(1030)
   const ok=await p.evaluate(n=>!document.querySelector('audio').paused&&document.getElementById(n).getAttribute('aria-pressed')==='true',name)
   assert(ok,name)
   if(i)hits.add(tour[i-1]+'>'+name)
   if(i===14||i===28||i===42){
    console.log(hits.size,'edges during playback, peak PCM',await p.evaluate(()=>{const v=audit.peak;audit.peak=0;return v}))
    await p.evaluate(()=>{document.querySelector('audio').currentTime=4.25})
    await playing()
   }
  }
  assert.equal(hits.size,42)
  for(let i=0;i<12;i++){await click(names[i%7]);await p.waitForTimeout(65)}
  for(let i=0;i<11;i++)await click('next')
  await playing()
  await p.waitForFunction(()=>audit.active===0)
  const resources=await p.evaluate(()=>({urls:audit.urls.size,workers:audit.active}))
  console.log('After 11 skips',resources)
  assert(resources.urls<=1)
  assert.equal(resources.workers,0)
 }
 const timings=await p.evaluate(()=>{const f=audit.frames.sort((a,b)=>a-b);return [f.length,f[Math.floor(f.length*.5)],f[Math.floor(f.length*.95)],f.at(-1)]})
 console.log('RAF count, median, p95 and longest interval (ms)',timings,'warnings',Array.from(warnings).slice(0,5),'errors',errors.slice(0,5))
 if(!process.env.BASELINE){assert(stable);assert.deepEqual(errors,[]);assert.equal(warnings.size,0)}
}finally{await browser?.close();await server.close()}
