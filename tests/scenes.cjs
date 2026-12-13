// Exercise the real renderer with a Skia Canvas 2D adapter.
const {createCanvas}=require('@napi-rs/canvas')
const fs=require('node:fs'),assert=require('node:assert/strict')
const source=['audio','render','atmosphere','landscapes','environments'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')
const {Universe,Meter}=new Function('document',source+'\nreturn {Universe,Meter}')({createElement:()=>createCanvas(1,1)})
const el=createCanvas(1280,720),u=new Universe(el),m=new Meter()
const s={motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const out=createCanvas(1440,1080),ctx=out.getContext('2d'),seen=new Set()
for(let i=0;i<6;i++){
 u.draw(i,s,m,2,.016)
 const bytes=el.toBuffer('image/png')
 if(!i && process.argv[2])fs.writeFileSync(process.argv[2]+'/nebula.png',bytes)
 assert(bytes.length>20000)
 seen.add(bytes.toString('base64').slice(-20000))
 ctx.drawImage(el,i%2*720,Math.floor(i/2)*360,720,360)
}
assert.equal(seen.size,6)
if(process.argv[2])fs.writeFileSync(process.argv[2]+'/all.png',out.toBuffer('image/png'))
m.wave.fill(.3);m.bins.fill(120);m.update(.04,3,48000,1,1)
for(let lite of [false,true]){
 u.lite=lite
 const start=performance.now()
 for(let j=0;j<12;j++){
  u.draw(0,s,m,3+j*.016,.016)
  el.getContext('2d').getImageData(0,0,1,1)
 }
 console.log('Nebula 1280x720, reduced detail =',lite,((performance.now()-start)/12).toFixed(1),'ms/frame (CPU adapter)')
}
console.log('Six distinct scenes passed')
