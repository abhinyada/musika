// Run the deployed files under their repository prefix. No source files are served.
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'

const html=readFileSync('dist/index.html','utf8')
const assets=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1])
assert(assets.length>=3 && assets.every(path=>path.startsWith('/musika/assets/')),assets.join(', '))
const server=await preview({preview:{host:'127.0.0.1',port:4173,open:false}})
const url='http://127.0.0.1:'+server.httpServer.address().port+'/musika/'
let browser
try{
  for(const name of ['LICENSE','THIRD-PARTY-NOTICES.txt']){
    const response=await fetch(new URL(name,url))
    assert.equal(response.status,200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync(name))
  }
  for(const path of assets){
    const response=await fetch(new URL(path,url))
    assert.equal(response.status,200)
    assert(!response.headers.get('content-type').includes('text/html'))
    if(path.endsWith('.mp3'))assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync('drift.mp3'))
  }
  const exe=process.env.CHROME_PATH
  browser=await chromium.launch({
    ...(exe?{executablePath:exe}:{channel:'chrome'}),
    args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']
  })
  const page=await browser.newPage({viewport:{width:960,height:600}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))errors.push('Outside project path: '+r.url())})
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())})
  // Observe real analyser readings and verify shader use, not just context creation.
  await page.addInitScript(()=>{
    window.metrics={audio:0,gl:0,links:0,failures:0}
    const fft=AnalyserNode.prototype.getByteFrequencyData
    AnalyserNode.prototype.getByteFrequencyData=function(array){
      fft.call(this,array)
      if(array.some(v=>v>0))window.metrics.audio++
    }
    const gl=WebGLRenderingContext.prototype
    const link=gl.linkProgram,draw=gl.drawArrays
    gl.linkProgram=function(program){
      link.call(this,program)
      window.metrics[this.getProgramParameter(program,this.LINK_STATUS)?'links':'failures']++
    }
    gl.drawArrays=function(...args){draw.apply(this,args);window.metrics.gl++}
  })
  await page.goto(url)
  await page.locator('#World').waitFor()
  assert.equal(await page.title(),'Musika — Sound Meets Sight')
  await page.click('#play')
  await page.waitForFunction(()=>window.metrics.audio>3&&document.querySelector('audio').currentTime>.2)
  await page.click('#Effects')
  await page.waitForFunction(()=>document.querySelectorAll('#sections button').length>1)
  console.log('Verified browser playback and full scan:',await page.locator('#scanState').textContent())
  const modes=await page.locator('#environment option').evaluateAll(options=>options.map(o=>o.value))
  assert.equal(modes.length,16)
  const images=new Set()
  for(const mode of modes){
    await page.selectOption('#environment',mode)
    await page.waitForTimeout(mode==='Auto'?500:1700)
    const png=await page.evaluate(()=>document.querySelector('#stage').toDataURL())
    assert(png.length>5000,mode)
    images.add(createHash('sha256').update(png).digest('hex'))
  }
  assert.equal(images.size,modes.length)
  const metrics=await page.evaluate(()=>window.metrics)
  console.log('Rendered',images.size,'worlds and styles',metrics)
  assert(metrics.links>0&&metrics.gl>0&&!metrics.failures,'Fluid shader must link and draw')
  await page.selectOption('#environment','Auto')
  await page.click('#close')
  for(const name of ['Nebula','Tunnel','Pulse','Waveform','Storm','Aurora','World']){
    await page.click('#'+name)
    assert.equal(await page.getAttribute('#'+name,'aria-pressed'),'true')
    await page.waitForTimeout(800)
  }
  await page.setInputFiles('#files','drift.mp3')
  await page.waitForFunction(()=>document.querySelector('#song').textContent==='drift'&&document.querySelector('audio').currentTime>.15)
  await page.click('#Effects')
  await page.waitForFunction(()=>document.querySelectorAll('#sections button').length>1)
  await page.click('#sections button:nth-child(2)')
  await page.waitForFunction(()=>document.querySelector('audio').currentTime>10)
  await page.click('#close')
  const snap=page.waitForEvent('download')
  await page.click('#shot')
  const png=await snap
  assert(statSync(await png.path()).size>5000)
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(500)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.click('#play')
  assert(await page.locator('audio').evaluate(el=>el.paused))
  assert.deepEqual(errors,[])
  console.log('Passed /musika/ asset checks, overlays, local upload, seek, PNG and mobile layout')
}finally{
  await browser?.close()
  await server.close()
}
