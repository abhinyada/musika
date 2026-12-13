import {preview} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
// Requires ffmpeg and ffprobe. Decode actual downloads to check timeline and pixels.
function ffmpeg(file,args){
 return execFileSync('ffmpeg',['-loglevel','error','-i',file,...args,'-'],{maxBuffer:32*1024*1024})
}
function verifyAudio(file,from,duration){
 const pcm=path=>{
  const buf=ffmpeg(path,['-vn','-ac','1','-ar','48000','-f','f32le'])
  return new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
 }
 const a=pcm('drift.mp3'),b=pcm(file)
 for(const second of [0,duration-1]){
  let aa=0,bb=0,ab=0
  for(let i=second*48000;i<(second+1)*48000;i++){
   const x=a[from*48000+i],y=b[i]
   aa+=x*x;bb+=y*y;ab+=x*y
  }
  const correlation=ab/Math.sqrt(aa*bb)
  console.log('Zero-lag PCM correlation at',second,correlation)
  assert(correlation>.9)
 }
}
function verifyImage(){
 const rgb=file=>ffmpeg(dir+'/'+file,['-frames:v','1','-pix_fmt','rgb24','-f','rawvideo'])
 const a=rgb('frame.png'),b=rgb('sample.webm')
 let diff=0
 for(let i=0;i<a.length;i++)diff+=Math.abs(a[i]-b[i])
 assert(diff/a.length<10,'Video frame differs from matching PNG')
}
const dir=process.env.OUTPUT||mkdtempSync(tmpdir()+'/musika-')
const server=await preview({preview:{host:'127.0.0.1',port:4174,open:false}})
let b
try{
 const exe=process.env.CHROME_PATH
 b=await chromium.launch({...(exe?{executablePath:exe}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
 const p=await b.newPage({viewport:{width:1200,height:780}})
 p.on('pageerror',e=>console.error(e.message.slice(0,300)))
 await p.goto(process.env.OFFLINE?pathToFileURL('Musika.html').href:'http://127.0.0.1:'+server.httpServer.address().port+'/musika/')
 await p.waitForFunction(()=>Number.isFinite(document.querySelector('audio').duration))
 const effect=process.env.EFFECT||(process.env.WAVE?'Waveform':'')
 if(effect)await p.click('#'+effect)
 await p.click('#openStudio')
 assert.equal(await p.isVisible('#withEffect'),!!effect)
 const msg=()=>p.textContent('#exportMessage')
 const ready=()=>p.waitForFunction(()=>!document.querySelector('#runExport').disabled||document.querySelector('#exportMessage').classList.contains('problem'))
 await ready()
 console.log(dir,await msg())
 await p.screenshot({path:dir+'/dialog.png'})
 await p.setViewportSize({width:390,height:844})
 await p.screenshot({path:dir+'/mobile.png'})
 await p.setViewportSize({width:1200,height:780})
 await p.selectOption('#qualityOut','720')
 await ready()
 assert(await p.isEnabled('#runExport'),await msg())
 await p.click('#runExport')
 await p.waitForFunction(()=>document.querySelector('#exportBar').value>.14)
 await p.click('#cancelExport')
 assert.match(await msg(),/cancelled/)
 async function test(name,format,aspect,height,fps,sound,from,end){
  await p.selectOption('#containerType',format)
  await p.selectOption('#aspect',aspect)
  await p.selectOption('#qualityOut',String(height))
  if(format!=='png'){
   await p.selectOption('#speedOut',String(fps))
   await p.setChecked('#withSound',sound)
   await p.selectOption('#portion',from==null?'all':'clip')
   if(from!=null)await p.fill('#outPoint',String(end))
  }
  if(from!=null)await p.fill('#inPoint',String(from))
  await ready()
  console.log(name,await msg())
  if(!(await p.isEnabled('#runExport'))&&format==='mp4')return
  assert(await p.isEnabled('#runExport'),await msg())
  const file=dir+'/'+name+'.'+format
  let download
  p.once('download',d=>download=d)
  await p.click('#runExport')
  await p.waitForFunction(()=>!document.getElementById('saveAgain').hidden||document.querySelector('#exportMessage').classList.contains('problem'),null,{timeout:300000})
  assert(await p.isVisible('#saveAgain'),await msg())
  if(!download)download=await p.waitForEvent('download')
  await download.saveAs(file)
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,start_time,duration,nb_frames:format=duration','-of','json',file]))
  console.log(JSON.stringify(info))
  const [video]=info.streams
  assert.equal(video.width,aspect==='wide'?height*16/9:height)
  assert.equal(video.height,aspect==='tall'?height*16/9:height)
  assert.equal(info.streams.length,sound?2:1)
  if(format==='png')return
  assert(Math.abs(+info.format.duration-(end-(from||0)))<.06)
  const count=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','csv=p=0',file])
  assert.equal(Number(count),Math.round((end-(from||0))*fps))
  if(!sound)assert(Math.abs(+info.format.duration-(end-from))<.001)
  if(sound&&from!=null&&info.streams[1].codec_name==='opus')verifyAudio(file,from,end-from)
  const decoded=await p.evaluate(async()=>{
   const v=document.createElement('video')
   v.src=document.querySelector('#saveAgain').href;v.muted=true
   try{await v.play();return [v.videoWidth,v.videoHeight,v.duration]}catch(e){return e.message}finally{v.pause()}
  })
  console.log('playback',decoded)
  assert.equal(decoded[0],video.width,JSON.stringify(decoded))
 }
 if(process.env.QUICK){
  await test('short','webm','wide',720,30,true,46,48)
  await test('still','png','tall',1080,30,false,46)
 }else{
 await test('sample','webm','wide',720,30,true,46,54)
 await test('frame','png','wide',720,30,false,46)
 verifyImage()
 if(effect){
  await p.uncheck('#withEffect')
  await test('bare','png','wide',720,30,false,46)
  const {readFileSync}=await import('node:fs')
  assert(!readFileSync(dir+'/frame.png').equals(readFileSync(dir+'/bare.png')))
  await p.check('#withEffect')
 }
 await test('portrait','mp4','tall',720,60,true,12,14)
 await test('square','webm','square',1080,30,false,4,5)
 await test('wall','png','wide',2160,30,false,24)
 await test('ultra','webm','wide',2160,30,false,6,6.2)
 }
 await p.click('#dismissStudio')
 const wav=dir+'/tone.wav'
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','sine=frequency=330:duration=2',wav])
 await p.setInputFiles('#files',wav)
 await p.waitForFunction(()=>document.querySelector('audio').duration===2)
 await p.click('#openStudio')
 await test('whole','webm','wide',720,30,true,null,2)
}finally{await b?.close();await server.close()}
