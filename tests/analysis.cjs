const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const {scanPCM,sectionPlan,Atmosphere,scoreCurve,sampleCurve,weatherScore}=new Function(fs.readFileSync('src/atmosphere.js','utf8')+'\nreturn {scanPCM,sectionPlan,Atmosphere,scoreCurve,sampleCurve,weatherScore}')()
const rate=12000,samples=new Float32Array(72*rate)
for(let i=0;i<samples.length;i++){
 const t=i/rate,u=t*2*Math.PI
 if(t<18)samples[i]=.011*(Math.sin(u*220)+Math.sin(u*261.63)+Math.sin(u*329.63))
 else if(t<38)samples[i]=.19*Math.sin(u*110)+.11*Math.sin(u*165)+.09*Math.sin(u*220)
 else if(t<56)samples[i]=.64*Math.exp(-(t%.5)*8)*(Math.sin(u*3150)+.43*Math.sin(u*92))
}
const rows=scanPCM(samples,rate),plan=sectionPlan(rows)
assert(rows[2].harmony<0)
assert(rows[40].bright>rows[25].bright)
assert(rows[44].rhythm>.75)
assert(rows[65].energy===0)
assert(plan.length>=3 && plan.every(s=>!("mood" in s)))
assert(sectionPlan(rows,0).length<=sectionPlan(rows,2).length)
assert(sectionPlan(rows.slice(0,2)).length===1)
const curve=scoreCurve(rows)
let prev
for(let i=0;i<7200;i++){
 const f=weatherScore(sampleCurve(curve,i/100))
 for(const k of ['light','wind','rain','mist','depth','drive','warmth','tension']){
   assert(f[k]>=0&&f[k]<=1)
   if(prev)assert(Math.abs(f[k]-prev[k])<.02,k+' changed abruptly')
 }
 prev=f
}
const director=new Atmosphere()
director.rows=rows
assert(director.read({},65,0,1,48000,false).drive<.1)
assert(director.read({},19,0,1,48000,false).jump)
console.log('Synthetic PCM sections',plan.map(f=>f.at))
// Execute the same self-contained Blob program with a mock browser transport.
global.OfflineAudioContext=class{async decodeAudioData(){return {numberOfChannels:1,getChannelData:()=>samples,sampleRate:rate}}}
global.Worker=class{
 constructor(url){this.blob=require('node:buffer').resolveObjectURL(url)}
 async postMessage(data){
  const ctx={postMessage:result=>this.onmessage({data:result})}
  vm.runInNewContext(await this.blob.text(),ctx)
  ctx.onmessage({data})
 }
 terminate(){}
}
async function test(){
 const track={file:{arrayBuffer:async()=>new ArrayBuffer(1)}}
 await director.scan(track,{duration:72})
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(JSON.parse(JSON.stringify(director.rows)),rows)
 assert.equal(director.status,'Mapped')
 await director.scan({},{duration:900})
 assert.equal(director.status,'Live')
 assert.equal(director.rows,null)
 console.log('Worker program, seek, long-track fallback and sensitivity passed')
}
test()
const aggressive={...rows[42],energy:.89,bass:.38,attack:.72,rhythm:.79,tempo:146,bright:.6}
const loud=weatherScore({...aggressive,rise:.6,resolve:0})
const quiet=weatherScore({...aggressive,energy:.03,attack:.1,harmony:-.4,rise:0,resolve:0})
assert(loud.drive>quiet.drive&&loud.wind>quiet.wind&&quiet.rain>loud.rain)
assert(rows[2].density>0&&rows[2].density<=1)
const compare=new Atmosphere()
compare.rows=rows
compare.read({},0,.01,1,48000,false)
const original=compare.seed
compare.read({},12,.01,2,48000,false)
assert.equal(compare.seed,original)
compare.clear();compare.rows=rows.slice().reverse()
compare.read({},0,.01,1,48000,false)
assert.notEqual(compare.seed,original)
