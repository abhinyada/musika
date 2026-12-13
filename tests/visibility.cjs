const fs=require('node:fs'),assert=require('node:assert/strict')
const {createCanvas}=require('@napi-rs/canvas')
const src=['audio','render','atmosphere','landscapes','environments'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')
const {Environment,Meter,backgrounds}=new Function('document',src+'\nreturn {Environment,Meter,backgrounds}')({createElement:()=>createCanvas(1,1)})
const s={environment:'Auto',worldMotion:1,weather:1,motion:1,light:1,detail:1,sense:1,density:1,glow:1,camera:1,transition:1,beats:1,colors:['#28fbff','#238aff','#7851ff','#ae44ff','#ff4baa']}
const names=['Nebula','Tunnel','Pulse','Waveform','Storm','Aurora']
const m=new Meter(),failures=[]
function check(kind,w,h){
 const el=createCanvas(w,h),c=el.getContext('2d')
 const least=names.map(()=>({pct:100}))
 for(const name of backgrounds){
  s.environment=name
  m.songSeed=784
  let clean
  for(const mode of [6,0,1,2,3,4,5]){
   const u=new Environment()
   for(let i=0;i<90;i++)u.advance(s,m,.05,mode)
   u.draw(c,w,h,s,m,0,false,true,mode)
   const a=c.getImageData(0,0,w,h).data
   if(mode===6){clean=a;continue}
   let diff=0
   for(let j=0;j<w*h*.68;j++){
    let d=0
    for(let k=0;k<3;k++)d+=Math.abs(a[j*4+k]-clean[j*4+k])
    if(d>=90)diff++
   }
   const pct=100*diff/(w*h*.68)
   if(pct<least[mode].pct)least[mode]={name,pct}
   if(pct<.6)failures.push([kind,name,names[mode],pct.toFixed(3)])
   if(process.argv[2]&&['Auto','Mysterious','Melancholic','Minimal'].includes(name))fs.writeFileSync(process.argv[2]+'/'+kind+name+mode+'.png',el.toBuffer('image/png'))
  }
 }
 console.log(kind,least.map(({name,pct},i)=>names[i]+' '+name+' '+pct.toFixed(2)).join(' | '))
}
check('quiet',400,225)
Object.assign(s,{density:0,glow:0,light:.4,weather:1.6,detail:.5})
check('dim',225,400)
s.light=0
check('black',360,203)
Object.assign(s,{light:2,pixel:2,weather:2,density:1,glow:1,detail:1})
check('bright',400,225)
s.pixel=.6
check('fine',225,400)
console.log(failures.length,'below minimum',failures.slice(0,6))
assert.equal(failures.length,0)
