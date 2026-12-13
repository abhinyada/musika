'use strict'
const $=id=>document.getElementById(id)
const icons={
 export:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
 World:'M2 19 9 7l5 8 3-5 5 9H2zM18 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 upload:'M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
 camera:'M3 6h4l2-3h6l2 3h4q1 0 1 2v11q0 1-2 1H4q-2 0-2-2V8q0-2 1-2 M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 record:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 eye:'M2 12Q12-4 22 12Q12 28 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 play:'M6 3.8Q6 2 8 3l13 8q1 1 0 2L8 21q-2 1-2-1Z',
 pause:'M6 4h4v16H6zM15 4h4v16h-4z',
 prev:'M5 4v16M19 5 8 12l11 7Z',next:'M19 4v16M5 5l11 7-11 7Z',
 volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
 muted:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
 queue:'M3 6h18M3 12h11M3 18h11m3-5 5 3-5 3Z',close:'M5 5l14 14M19 5 5 19',
 Nebula:'M12 2C22 2 25 17 14 18S4 5 13 7s4 10-1 7M4 5C-3 15 7 25 16 21',
 Tunnel:'M12 1 22 7v10l-10 6-10-6V7zM12 6l5 3v6l-5 3-5-3V9zM12 10l2 1v2l-2 1-2-1v-2z',
 Pulse:'M1 12h5l3-9 5 18 3-12 2 3h4',
 Waveform:'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
 Storm:'M14 1 4 14h7l-1 9 10-14h-8z',
 Aurora:'M2 8q5-5 10-1t10-1M2 13q5-5 10-1t10-1M2 18q5-5 10-1t10-1',
 Effects:'M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3 M11 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
}
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>{
 el.innerHTML=icon(el.dataset.i)+el.innerHTML
})
const palettes={
 Supernova:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa'],
 Glacier:['#108cff','#24ceff','#8efaff','#7bffd3','#28ceac'],
 Ember:['#ff305c','#ff5334','#ff8822','#ffbd56','#ffeeb1'],
 Moonlight:['#8191be','#a9bdda','#dedfff','#dbd1ed','#ffffff']
}
const defaults={worldMotion:1,weather:1,pixel:1,transition:1,environment:"Auto",palette:'Supernova',colors:[...palettes.Supernova],sense:1,density:1,glow:1,motion:1,camera:1,light:1,detail:1,beats:1,quality:'Auto',auto:false,monitor:false,mode:6}
function read(key){
 try{return JSON.parse(localStorage.getItem('musika.'+key))}catch{return null}
}
let s={...structuredClone(defaults),...read('settings')},timer,revision=0
if(s.worldMotion==null){s.mode=6;s.auto=false}
function save(key='settings'){
 revision++
 try{localStorage.setItem('musika.'+key,JSON.stringify(s));return true}catch{notice('Preferences unavailable in this browser');return false}
}
function notice(str){$('notice').textContent=str;clearTimeout(timer);timer=setTimeout(()=>$('notice').textContent='',2500)}
const player=$('audio'),engine=new Engine(player),canvas=$('stage'),scene=new Universe(canvas)
const modes=['Nebula','Tunnel','Pulse','Waveform','Storm','Aurora','World']
let switched=0
function select(i,manual=true){
 if(i!==scene.world.lastMode&&scene.world.lastMode!=null)scene.transition()
 s.mode=i;switched=performance.now()/1000
 if(manual)s.auto=$('auto').checked=false
 modes.forEach((n,j)=>$(n).setAttribute('aria-pressed',i===j))
 save()
}
for(let name of ['World',...modes.slice(0,6),'Effects']){
 const i=modes.indexOf(name)
 if(i<0)$('modes').insertAdjacentHTML('beforeend','<span class="divider"></span>')
 let btn=document.createElement('button')
 btn.id=name;btn.innerHTML=icon(name)+name
 btn.onclick=()=>i<0?panel('Effects'):select(i)
 $('modes').append(btn)
}
function panel(name){
 const visible=name&&($('panel').hidden||$('heading').textContent!==name)
 $('panel').hidden=!visible
 $('heading').textContent=name||''
 $('options').hidden=name!=='Effects';$('list').hidden=name==='Effects'
 for(let id of ['Effects','queue'])$(id).classList.toggle('active',!!visible&&name===(id==='queue'?'Queue':id))
 if(visible)$('panel').scrollTop=0
}
$('close').onclick=()=>panel()
$('queue').onclick=$('track').onclick=()=>panel('Queue')
function paint(el){el.style.setProperty('--v',100*(el.value-el.min)/(el.max-el.min)+'%')}
const ranges={sense:'Audio sensitivity',density:'Particle density',glow:'Glow',motion:'Motion',light:'Background light',detail:'Complexity',beats:'Beat strength'}
for(let [key,label] of Object.entries(ranges)){
 $('sliders').insertAdjacentHTML('beforeend','<label>'+label+'<input type="range" id="'+key+'" min="'+(key==='detail'?.3:0)+'" max="2" step=".05"></label>')
 $(key).oninput=()=>{s[key]=+$(key).value;paint($(key));save()}
}
for(let name of [...Object.keys(palettes),'Custom'])$('palette').add(new Option(name,name))
for(let i=0;i<5;i++){
 const input=document.createElement('input')
 input.type='color';input.setAttribute('aria-label','Colour '+(i+1))
 input.oninput=()=>{s.colors[i]=input.value;s.palette=$('palette').value='Custom';save()}
 $('swatches').append(input)
}
$('palette').onchange=()=>{
 s.palette=$('palette').value
 if(palettes[s.palette])s.colors=[...palettes[s.palette]]
 sync()
}
for(let key of ['quality','auto','monitor'])$(key).onchange=()=>{
 s[key]=key==='quality'?$(key).value:$(key).checked;save()
}
for(const name of backgrounds)$('environment').add(new Option(name,name))
$('environment').onchange=()=>{s.environment=$('environment').value;save()}
$('transition').oninput=()=>{s.transition=+$('transition').value;paint($('transition'));save()}
for(const k of ['worldMotion','weather','pixel','camera']){
 $(k).oninput=()=>{s[k]=+$(k).value;paint($(k));save()}
}
function sync(){
 for(const k of ['worldMotion','weather','pixel','camera']){
   s[k]??=1;$(k).value=s[k];paint($(k))
 }
 s.transition??=1
 $('transition').value=s.transition;paint($('transition'))
 if(!backgrounds.includes(s.environment))s.environment='Auto'
 $('environment').value=s.environment
 for(let key in ranges){$(key).value=s[key];paint($(key))}
 for(let key of ['auto','monitor'])$(key).checked=s[key]
 for(let key of ['palette','quality'])$(key).value=s[key]
 Array.from($('swatches').children).forEach((input,i)=>input.value=s.colors[i])
 select(s.mode,false)
}
sync()
$('save').onclick=()=>{if(save('preset'+$('slot').value))notice('Preset saved on this device')}
$('restore').onclick=()=>{const data=read('preset'+$('slot').value);if(data){s=data;sync();notice('Preset loaded')}else notice('Save a preset first')}
$('reset').onclick=()=>{s=structuredClone(defaults);sync()}
// Transport and local object URL lifecycle.
const atmosphere=new Atmosphere()
let renderedPlan
function displayAtmosphere(m){
 const cue=m.atmosphere
 $('phase').textContent=s.environment!=='Auto'?'Manual · '+s.environment:cue?'Light '+Math.round(scene.world.journey.light*100)+'% · Rain '+Math.round(scene.world.journey.rain*100)+'%':player.paused?'Press play to listen':'Listening…'
 $('scanState').textContent=atmosphere.status==='Mapped'?atmosphere.plan.length+' sections':atmosphere.status
 if(renderedPlan!==atmosphere.plan){
   renderedPlan=atmosphere.plan
   $('sections').replaceChildren()
   for(const cut of renderedPlan){
     const bar=document.createElement('button')
     bar.style.flex=String(cut.end-cut.at)
     bar.style.backgroundColor=blendColor('#86a6dd','#ffbe80',cut.energy)
     bar.title=clock(cut.at)+' – '+clock(cut.end)
     bar.setAttribute('aria-label',bar.title)
     bar.onclick=()=>{player.currentTime=cut.at}
     $('sections').append(bar)
   }
 }
 for(let i=0;i<renderedPlan.length;i++){
   const cut=renderedPlan[i]
   $('sections').children[i].style.opacity=player.currentTime>=cut.at&&player.currentTime<cut.end?1:.38
 }
}
let tracks=[{name:'Midnight Drift',artist:'Musika Original',src:player.getAttribute('src')}],current=0,url
function queue(){
 $('list').replaceChildren()
 tracks.forEach((track,i)=>{
   const btn=document.createElement('button')
   btn.textContent=(i===current?'▶  ':'')+track.name
   btn.classList.toggle('active',i===current)
   btn.onclick=()=>loadTrack(i)
   $('list').append(btn)
 })
 const add=document.createElement('button');add.textContent='+ Add audio';add.onclick=()=>$('files').click();$('list').append(add)
 if(tracks.length>1){
  const clear=document.createElement('button');clear.textContent='Clear uploads'
  clear.onclick=()=>{tracks.length=1;loadTrack(0,!player.paused)}
  $('list').append(clear)
 }
}
queue()
async function start(){
 try{await engine.play()}catch(err){if(err.name!=='AbortError')notice('Playback failed. Try MP3 or WAV.')}
}
let lastPosition=null,hasPlayed=false,resetClock=true
function discontinuity(){
 lastPosition=null;resetClock=true
 engine.discontinuity();atmosphere.seek()
 scene.world.lastBolt=-10;scene.world.flash=0
 scene.world.energyLayer?.resetSignal()
}
function loadTrack(i,run=true){
 atmosphere.clear();discontinuity()
 const track=tracks[current=i]
 player.pause()
 if(url)URL.revokeObjectURL(url)
 url=track.file?URL.createObjectURL(track.file):null
 player.src=url||track.src
 $('song').textContent=track.name;$('artist').textContent=track.artist
 queue()
 if(run)start()
}
function addFiles(list){
 const files=[...list].filter(f=>f.type.startsWith('audio/')||/\.(mp3|aac|flac|ogg|opus|wav|m4a|webm)$/i.test(f.name))
 if(!files.length)return notice('Choose an audio file')
 let first=tracks.length
 for(let file of files)tracks.push({name:file.name.replace(/\.[^.]+$/,''),artist:'Local audio',file})
 if(!$('panel').hidden&&!$('list').hidden&&!player.paused){queue();notice('Added to queue')}
 else loadTrack(first)
}
$('files').onchange=ev=>{addFiles(ev.target.files);ev.target.value=''}
$('upload').onclick=()=>$('files').click()
window.ondragover=ev=>{ev.preventDefault();$('drop').hidden=$('studio').open}
window.ondragleave=ev=>{if(!ev.relatedTarget)$('drop').hidden=true}
window.ondrop=ev=>{ev.preventDefault();if($('studio').open)return;$('drop').hidden=true;addFiles(ev.dataTransfer.files)}
$('play').onclick=()=>player.paused?start():player.pause()
player.onpause=player.onplay=()=>{
 lastPosition=null;resetClock=true
 if(!player.paused)hasPlayed=true
 $('play').innerHTML=icon(player.paused?'play':'pause')
 $('play').title=player.paused?'Play (Space)':'Pause (Space)'
}
player.onseeking=discontinuity
player.onseeked=()=>{lastPosition=null;resetClock=true}
player.onloadedmetadata=()=>{engine.m.resetTempo();atmosphere.scan(tracks[current],player)}
if(player.readyState>=1)player.onloadedmetadata()
player.onerror=()=>notice('Unsupported or damaged audio file')
$('prev').onclick=()=>player.currentTime>3||!current?player.currentTime=0:loadTrack(current-1)
$('next').onclick=()=>loadTrack((current+1)%tracks.length)
player.onended=()=>{if(current<tracks.length-1)loadTrack(current+1);else if(recording())stopRecording()}
const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
$('seek').oninput=()=>{player.currentTime=+$('seek').value;paint($('seek'))}
let previous=.72
$('volume').oninput=()=>{
 const v=+$('volume').value
 if(v)previous=v
 engine.volume(v);paint($('volume'))
 $('mute').innerHTML=icon(v?'volume':'muted')
 $('mute').title=v?'Mute (M)':'Unmute (M)'
}
$('mute').onclick=()=>{$('volume').value=engine.level?0:previous;$('volume').oninput()}
$('volume').oninput()
function clean(){
 panel();let hidden=document.body.classList.toggle('clean')
 document.querySelector('header').inert=document.querySelector('main').inert=hidden
 if(hidden)notice('Tap anywhere or press H to show controls')
}
$('hide').onclick=clean
canvas.onclick=()=>document.body.classList.contains('clean')?clean():panel()
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{notice('Fullscreen unavailable. Press H to hide controls.')}
}
function download(blob,ext){
 if(!blob)return notice('Export unavailable')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='Musika-'+modes[s.mode]+'-'+Date.now()+'.'+ext;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('shot').onclick=()=>canvas.toBlob(blob=>download(blob,'png'))
$('wall').onclick=()=>{
 const art=new Universe(surface(3840,2160))
 art.world.copyState(scene.world);art.world.fluid=scene.world.fluid;art.draw(s.mode,s,engine.m,performance.now()/1000,0,true)
 art.el.toBlob(blob=>download(blob,'png'))
}
let recorder
function recording(){return recorder?.state==='recording'}
function stopRecording(){recorder.stop();$('record').classList.remove('on');$('record').title='Record video (R)'}
$('record').onclick=async()=>{
 if(recording())return stopRecording()
 if(!window.MediaRecorder||!canvas.captureStream)return notice('Video recording unavailable in this browser')
 if(player.paused)await start()
 if(player.paused||recording())return
 const stream=canvas.captureStream(30),chunks=[]
 stream.addTrack(engine.out.stream.getAudioTracks()[0].clone())
 try{
  const rec=recorder=new MediaRecorder(stream,{videoBitsPerSecond:8000000})
  rec.onerror=()=>{notice('Recording interrupted');$('record').classList.remove('on');$('record').title='Record video (R)'}
  rec.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data)}
  rec.onstop=()=>{
   stream.getTracks().forEach(track=>track.stop())
   if(recorder===rec)recorder=null
   if(chunks.length)download(new Blob(chunks,{type:rec.mimeType}),rec.mimeType.includes('mp4')?'mp4':'webm')
   else notice('Recording empty')
  }
  rec.start(1000);$('record').classList.add('on');$('record').title='Stop and save (R)';notice('Recording · press R to save')
 }catch{stream.getTracks().forEach(track=>track.stop());recorder=null;notice('Recording unavailable')}
}
window.onkeydown=ev=>{
 if($('studio').open)return
 if(ev.metaKey||ev.ctrlKey||ev.altKey||ev.target.matches('select,input[type=color]'))return
 const key=ev.key.toLowerCase()
 const target={' ':'play',m:'mute',r:'record',s:'shot',f:'full',h:'hide',x:'openStudio',e:'Effects',q:'queue'}[key]
 if(target){if(document.body.classList.contains('clean')&&['e','q'].includes(key))clean();ev.preventDefault();if(!ev.repeat)$(target).click()}
 if(key>='1'&&key<='6'&&key.length===1)select(+key-1)
 if(key==='b'&&!ev.repeat){
  s.environment=backgrounds[(backgrounds.indexOf(s.environment)+1)%backgrounds.length]
  $('environment').value=s.environment;save();notice('Background · '+s.environment)
 }
 if(key==='w')select(6)
 if(key==='0')player.currentTime=0
 if(key==='escape')document.body.classList.contains('clean')?clean():panel()
 if(key==='arrowleft'||key==='arrowright'){
  if(ev.target.matches('input'))return
  player.currentTime=Math.max(0,player.currentTime+(key==='arrowleft'?-5:5))
 }
}
let lastRevision=-1,lastClean=false,settle=0
let lastUI=-1,last=0,since=0,frames=0,fps=0,scale=1,slow=0,fast=0,artReady=false
function frame(ms){
 requestAnimationFrame(frame)
 const t=ms/1000
 if($('studio').open||document.hidden){last=t;resetClock=true;return}
 const elapsed=Math.max(0,t-last),wall=Math.min(.1,elapsed)
 last=t
 const running=!player.paused&&!player.seeking&&(player.readyState==null||player.readyState>=2)
 const position=player.currentTime
 // Keep UI fades on the display clock. Travel follows audio time and never
 // integrates a seek, a suspended tab or a stalled media element.
 const delta=lastPosition===null?wall:position-lastPosition
 const dt=running?(delta<0||delta>1?wall:Math.min(.25,delta)):hasPlayed?0:wall
 lastPosition=running?position:null
 if(resetClock){since=t;frames=slow=fast=0;resetClock=false}
 frames++
 if(t-since>=1){
  fps=Math.round(frames/(t-since));frames=0;since=t
  slow=running&&fps<43?slow+1:0;fast=running&&fps>56?fast+1:0
  if(slow>=2){scale=Math.max(.55,scale-.15);slow=0}
  if(fast>=6){scale=Math.min(1,scale+.1);fast=0}
  $('stats').textContent=fps+' FPS · '+canvas.width+' × '+canvas.height
 }
 $('stats').hidden=!s.monitor
 const ratio=({Auto:Math.min(devicePixelRatio,1.5)*scale,High:Math.min(2,devicePixelRatio),Medium:1,Low:.65})[s.quality]
 const scaled=Math.min(ratio,Math.sqrt(9000000/(innerWidth*innerHeight)))
 let w=Math.max(1,Math.round(innerWidth*scaled)),h=Math.max(1,Math.round(innerHeight*scaled))
 const resized=!recording()&&(canvas.width!==w||canvas.height!==h)
 if(resized){canvas.width=w;canvas.height=h}
 const hiddenUI=document.body.classList.contains('clean')
 const changed=resized||revision!==lastRevision||lastClean!==hiddenUI
 if(changed){lastRevision=revision;lastClean=hiddenUI;settle=t+1.5}
 scene.lite=s.quality==='Low'||s.quality==='Auto'&&scale<.8
 const m=running&&dt>0?engine.read(dt,position,s):engine.m
 m.atmosphere=atmosphere.read(m,player.currentTime,dt,s.transition,engine.ctx?.sampleRate||48000,!running)
 m.songSeed=atmosphere.seed
 if(s.auto&&running&&dt>0&&t-switched>13&&m.beat>.2){
  let next=m.energy>.78?(m.high>.26?4:1):m.energy>.45?2:5
  select(next===s.mode?(next+1)%6:next,false)
 }
 const world=scene.world
 if(dt||changed||world.previous||world.energyLayer?.start||world.energyLayer?.animate||t<settle){
   scene.draw(s.mode,s,m,t,dt,hiddenUI,wall)
 }
 if(!artReady){
  const c=$('art').getContext('2d')
  c.fillStyle='#100923';c.fillRect(0,0,104,104)
  c.drawImage(canvas,0,0,104,104)
  glow(c,40,68,52,'#ee63ff',.69);glow(c,64,33,42,'#44baff',.8)
  artReady=true
 }
 if(!artReady || t-lastUI<.08)return
 lastUI=t
 if(!$('panel').hidden&&!$('options').hidden)displayAtmosphere(m)
 const autoName='Auto · Journey'
 if($('environment').options[0].text!==autoName)$('environment').options[0].text=autoName
 const duration=Number.isFinite(player.duration)?player.duration:0
 $('seek').max=duration||1;$('seek').value=player.currentTime;paint($('seek'))
 $('elapsed').textContent=clock(player.currentTime);$('length').textContent=clock(duration)
}
requestAnimationFrame(frame)
