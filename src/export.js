// Export settings never modify the current visualization or its playback clock.
const studio=$('studio')
const usToDisplay=seconds=>{
  const ms=Math.round(seconds*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
function parsePoint(text){
  const match=/^(?:(\d+):)?(\d+(?:\.\d{1,3})?)$/.exec(text.trim())
  if(!match||match[1]&&+match[2]>=60)return NaN
  return +(match[1]||0)*60+Number(match[2])
}
function outputSize(aspect,short){
  const long=short*16/9
  return aspect==='wide'?[long,short]:aspect==='tall'?[short,long]:[short,short]
}
let task=0,work,previewConfig,generated,exporting=false,resumeAudio=false
const jobSettings=()=>{
  const [width,height]=outputSize($('aspect').value,+$('qualityOut').value)
  const format=$('containerType').value,still=format==='png',full=!still&&$('portion').value==='all'
  return {format,width,height,full,start:full?0:parsePoint($('inPoint').value),end:full||still?player.duration:parsePoint($('outPoint').value),
    sound:!still&&$('withSound').checked,fps:+$('speedOut').value}
}
function invalidRange(job){
  if(!Number.isFinite(player.duration)||!player.duration)return 'Wait for audio to load, then reopen Export.'
  if(!Number.isFinite(job.start)||job.start<0||job.start>=player.duration)return 'Start must be inside the song.'
  if(!Number.isFinite(job.end)||job.end<=job.start||job.end>player.duration+.00051)return 'End must be after start and within the song.'
  return ''
}
function message(text,problem=false){
  $('exportMessage').textContent=text
  $('exportMessage').classList.toggle('problem',problem)
}
function retire(){
  ++task
  work?.terminate();work=null
}
function releaseFile(){
  if(generated)URL.revokeObjectURL(generated)
  generated=null;$('saveAgain').hidden=true;$('saveAgain').removeAttribute('href')
}
function workerFor(id,ondata,fail){
  const url=URL.createObjectURL(new Blob([exportProgram],{type:'text/javascript'}))
  try{work=new Worker(url)}finally{URL.revokeObjectURL(url)}
  work.onmessage=({data})=>{
    if(id!==task)return
    if(data.failure)fail(data.failure)
    else ondata(data)
  }
  work.onerror=event=>{if(id===task)fail(event.message||'Worker failed. Try a smaller frame size or another browser.')}
  return work
}
function validateJob(){
  const job=jobSettings(),reason=invalidRange(job),config=previewConfig
  const still=job.format==='png',seconds=job.end-job.start
  const codec=config?.video?.codec||''
  const video=codec.startsWith('avc')?'H.264':codec==='vp8'?'VP8':'VP9'
  const opus=config?.audio?.codec==='opus'
  const sound=!job.sound?'Silent':opus?'Opus':'AAC'
  const est=config?.video?Math.ceil(seconds*(config.video.bitrate+(config.audio?.bitrate||0))/8000000):0
  $('exportSummary').textContent=job.width+' × '+job.height+(still?' · PNG':config?.video?' · '+video+' · '+sound+' · ≈ '+est+' MB':'')
  $('runExport').disabled=!!reason||!config
  if(reason)return message(reason,true)
  if(!config)return message('Checking the encoder on this device…')
  let note=s.mode!==6&&$('withEffect').checked?'World with '+modes[s.mode]+', without controls.':'World only, without controls or visualizer overlays.'
  if(still)note+=' Uses the time shown above.'
  if(opus&&job.format==='mp4')note+=' AAC unavailable. MP4 with Opus may not play in every editor.'
  if(est>450)note+=' Large export. The encoded file limit is 950 MiB. Shorter clips use less memory.'
  message(note)
}
function refreshExport(){
  if(exporting)return
  retire();releaseFile()
  previewConfig=null
  const id=task,job=jobSettings(),still=job.format==='png'
  $('effectLabel').hidden=s.mode===6
  $('effectName').textContent='Include '+modes[s.mode]
  $('movieInputs').hidden=still
  $('clipInputs').hidden=job.full
  $('outLabel').hidden=still
  $('inLabel').textContent=still?'Frame at':'Start'
  $('runExport').textContent=still?'Export PNG':'Export video'
  validateJob()
  const fail=why=>{retire();message(why,true)}
  if(!window.Worker||!window.OffscreenCanvas||!window.OfflineAudioContext)return fail('This browser lacks offline rendering support. Quick screenshots and live recording remain separate controls.')
  if(still){previewConfig={};validateJob();return}
  try{
    workerFor(id,({config})=>{retire();previewConfig=config;validateJob()},fail).postMessage({...job,probe:true})
  }catch(e){fail(e.message)}
}
function busy(value){
  exporting=value
  $('exportInputs').disabled=value
  $('runExport').hidden=value
  $('cancelExport').hidden=!value
  $('exportProgress').hidden=!value
  $('dismissStudio').disabled=value
}
function stopJob(text,problem=false){
  retire();busy(false);message(text,problem)
}
function report(stage,progress,started){
  $('exportBar').value=progress
  $('pct').textContent=Math.floor(progress*100)+'%'
  const elapsed=(performance.now()-started)/1000
  const fraction=Math.max(0,(progress-.14)/.84)
  $('eta').textContent=progress>=.99?'Finalizing…':fraction>.015?'About '+clock(Math.max(1,Math.round(elapsed*(1-fraction)/fraction)))+' left':'Estimating…'
  message(stage)
}
async function runExport(){
  if(!previewConfig||exporting)return
  const job=jobSettings(),reason=invalidRange(job)
  if(reason)return message(reason,true)
  retire();releaseFile();busy(true)
  const id=task,track=tracks[current],config=previewConfig,settings=structuredClone(s)
  if(!$('withEffect').checked)settings.mode=6
  let started=performance.now(),timing=false
  report('Decoding audio locally…',0,started)
  try{
    const bytes=track.file?await track.file.arrayBuffer():await (await fetch(track.src)).arrayBuffer()
    if(task!==id)return
    let pcm
    if(!track.analysis&&player.duration<=720&&bytes.byteLength<=64*1024*1024){
      try{pcm=await analysisSamples(bytes.slice(0))}catch{ /* 48 kHz fallback in worker */ }
      if(task!==id)return
    }
    const decoded=await new OfflineAudioContext(2,1,48000).decodeAudioData(bytes)
    if(task!==id)return
    const channels=Array.from({length:Math.min(decoded.numberOfChannels,2)},(_,k)=>decoded.getChannelData(k).slice())
    const rows=track.analysis
    if(rows)pcm=undefined
    const transfer=channels.map(c=>c.buffer)
    if(pcm)transfer.push(pcm.buffer)
    workerFor(id,data=>{
      if(data.done){
        if(!data.done.size)return stopJob('Empty output. Try another codec.',true)
        const filename='Musika-'+job.width+'x'+job.height+'-'+Date.now()+'.'+job.format
        generated=URL.createObjectURL(data.done)
        const link=$('saveAgain')
        link.href=generated;link.download=filename;link.hidden=false
        stopJob('Ready · '+(data.done.size/1e6).toFixed(2)+' MB. Your download should start automatically.')
        link.click()
      }else{
        if(data.progress>.14&&!timing){timing=true;started=performance.now()}
        report(data.stage,data.progress,started)
      }
    },why=>stopJob(why,true)).postMessage({...job,config,channels,s:settings,rows,pcm},transfer)
  }catch(e){if(id===task)stopJob('Export failed. '+e.message,true)}
}
$('openStudio').onclick=()=>{
  if(recording())return notice('Stop live recording before exporting.')
  if(!Number.isFinite(player.duration))return notice('Wait for audio to load before exporting.')
  panel();resumeAudio=!player.paused;player.pause()
  $('exportSong').textContent=tracks[current].name+' · '+usToDisplay(player.duration)
  $('inPoint').value=usToDisplay(player.ended?0:player.currentTime)
  $('outPoint').value=usToDisplay(player.duration)
  studio.showModal();refreshExport()
}
for(const key of ['aspect','containerType','speedOut','qualityOut','withSound','portion'])$(key).onchange=refreshExport
for(const key of ['withEffect','inPoint','outPoint'])$(key).oninput=()=>{releaseFile();if(previewConfig||work)validateJob()}
$('runExport').onclick=runExport
$('cancelExport').onclick=()=>stopJob('Export cancelled. No partial file was saved.')
$('dismissStudio').onclick=()=>studio.close()
studio.oncancel=e=>{if(exporting){e.preventDefault();$('cancelExport').click()}}
studio.onclose=()=>{retire();releaseFile();if(resumeAudio)start()}
