// Smoke-test handlers and standalone initialization with a small DOM/media double.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createCanvas}=require('@napi-rs/canvas')
const html=fs.readFileSync('index.html','utf8'),byId={}
function element(tag){
 const node=tag==='canvas'?createCanvas(320,240):{}
 return Object.assign(node,{style:{setProperty(){}},classList:{toggle(){},contains(){return false}},
 children:[],options:[],add(option){this.options.push(option)},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
 append(child){this.children.push(child);if(child.id)byId[child.id]=child},
 replaceChildren(){this.children=[]},insertAdjacentHTML(_,text){parse(text)},
 click(){return this.onclick()},matches(){return false},value:'',hidden:false})
}
function parse(str){
 for(let [tag,type,id] of str.matchAll(/<(\w+)[^>]*? id="([^"]+)"[^>]*>/g)){
  const el=byId[id]=element(type)
  for(let [,key,val] of tag.matchAll(/([\w-]+)="([^"]+)"/g))el[key]=['width','height'].includes(key)?+val:val
  el.hidden=tag.includes(' hidden')
 }
}
parse(html)
const document={getElementById:id=>byId[id],createElement:element,querySelectorAll:()=>[],body:element('body')}
const player=Object.assign(byId.audio,{paused:true,duration:96,currentTime:0,pause(){this.paused=true;this.onpause()},play(){this.paused=false;this.onplay()}})
class AudioContext{
 constructor(){this.sampleRate=48000}
 resume(){}
 connect(){return this}
 createGain(){this.gain={setTargetAtTime(){}};return this}
 createMediaStreamDestination(){return this}
 createMediaElementSource(){return this}
 createAnalyser(){return this}
 getByteFrequencyData(b){b.fill(120)}
 getFloatTimeDomainData(w){w.fill(.17)}
}
const storage=new Map()
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
const code=['audio','render','atmosphere','landscapes','environments','app'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')
const app=new Function('document','window','AudioContext','localStorage','Option','requestAnimationFrame','innerWidth','innerHeight','devicePixelRatio',code+'\nreturn {frame,engine,addFiles,get settings(){return s}}')
const a=app(document,{},AudioContext,localStorage,class{},()=>{},640,400,1)
async function run(){
 a.frame(100)
 assert.equal(a.settings.mode,6);byId.Nebula.click();assert.equal(a.settings.mode,0);byId.World.click();assert.equal(a.settings.mode,6)
 for(const key of ['pixel','camera','weather','worldMotion']){byId[key].value='1.4';byId[key].oninput();assert.equal(a.settings[key],1.4)}
 assert.equal(byId.elapsed.textContent,'0:00')
 await byId.play.click();a.frame(200)
 assert(!player.paused&&a.engine.m.energy>0)
 byId.play.click();assert(player.paused)
 byId.seek.value='13';byId.seek.oninput();assert.equal(player.currentTime,13)
 byId.prev.click();assert.equal(player.currentTime,0)
 byId.mute.click();assert.equal(a.engine.level,0)
 byId.mute.click();assert.equal(a.engine.level,.72)
 byId.environment.value='Terrain';byId.environment.onchange()
 byId.Tunnel.click();byId.save.click();byId.Pulse.click()
 byId.environment.value='Fluid';byId.environment.onchange()
 byId.restore.click()
 assert.equal(a.settings.environment,'Terrain')
 assert.equal(a.settings.mode,1)
 byId.Effects.click();assert(!byId.panel.hidden);a.frame(400)
 byId.transition.value='1.7';byId.transition.oninput();assert.equal(a.settings.transition,1.7)
 byId.close.click();assert(byId.panel.hidden)
 const file=new File([fs.readFileSync('drift.mp3')],'test.mp3',{type:'audio/mpeg'})
 a.addFiles([file]);assert.equal(byId.song.textContent,'test')
 byId.next.click();assert.equal(byId.song.textContent,'Midnight Drift')
 console.log('Control and queue smoke tests passed')
}
run()
