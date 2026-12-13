"""Optional integration check. Requires NumPy, FFmpeg and Node."""
import subprocess, json
import numpy as np
data=subprocess.check_output('ffmpeg -v error -i drift.mp3 -ar 48000 -ac 1 -f f32le -'.split())
pcm=np.frombuffer(data,dtype='<f')
assert 95<len(pcm)/48000<97
frames=[]
window=np.blackman(2048)
for offset in range(0,len(pcm)-2048,1600):
    signal=pcm[offset:offset+2048]
    spectrum=np.abs(np.fft.rfft(signal*window)[:1024])/2048
    bins=((20*np.log10(spectrum+1e-9)+92)*255/77).clip(0,255).astype(int)
    frames.append([float(np.mean(signal**2)**.5),bins.tolist()])
code="""
const m=new Meter(),bg=new Environment(),live=new Atmosphere(),styles=['Journey']
let beats=0,range=[0,0,0,0]
JSON.parse(require('node:fs').readFileSync(0,'utf8')).forEach(([rms,bins],i)=>{
 m.bins.set(bins)
 m.wave.fill(rms)
 m.update(1/30,i/30,48000,1,1)
 m.atmosphere=live.read(m,i/30,1/30,1,48000,false)
 const next=bg.update({environment:'Auto',motion:1},m,1/30)
 if(next!==bg.current){bg.current=next;bg.elapsed=0;bg.hold=0;styles.push(next)}
 if(m.last===i/30)beats++
 range=[m.bass,m.mid,m.high,m.energy].map((v,j)=>Math.max(v,range[j]))
})
console.log({beats,range,styles})
if(beats<40||range.some(x=>x<.07))process.exit(1)
"""
subprocess.run(['node','-e',open('src/audio.js').read()+'const {exp,sin}=Math;'+open('src/atmosphere.js').read()+open('src/landscapes.js').read()+open('src/environments.js').read()+code],input=json.dumps(frames).encode(),check=True)
pcm12=subprocess.check_output('ffmpeg -v error -i drift.mp3 -ar 12000 -ac 1 -f f32le -'.split())
check="""
const pcm=new Float32Array(require('node:fs').readFileSync(0).buffer)
const rows=scanPCM(pcm,12000),curve=scoreCurve(rows)
const a=weatherScore(sampleCurve(curve,44)),b=weatherScore(sampleCurve(curve,51)),c=weatherScore(sampleCurve(curve,58))
console.log('Demo travel and rain at 44, 51, 58 seconds', [a,b,c].map(v=>[v.drive.toFixed(2),v.rain.toFixed(2)]))
if(!(b.drive<a.drive&&b.drive<c.drive&&b.rain>a.rain&&b.rain>c.rain))process.exit(1)
"""
subprocess.run(['node','-e',open('src/atmosphere.js').read()+check],input=pcm12,check=True)
