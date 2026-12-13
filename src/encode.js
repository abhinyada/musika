// Dedicated worker. Outputs contain only the world, never the application UI.
const sampleRate=48000
const stamp=n=>Math.round(1000000*n/sampleRate)
const sleep=()=>new Promise(resolve=>setTimeout(resolve,2))
const send=(stage,progress)=>postMessage({stage,progress})
function frameAudio(samples,start,size){
  const data=new Float32Array(size*2)
  for(let ch=0;ch<2;ch++)data.set(samples[ch%samples.length].subarray(start,start+size),ch*size)
  return data
}
function audioPacket(data,at){
  return new AudioData({format:'f32-planar',sampleRate,numberOfChannels:2,numberOfFrames:data.length/2,timestamp:stamp(at),data})
}
async function available(config,audio=false){
  let encoder
  try{
    const C=audio?AudioEncoder:VideoEncoder
    if(!(await C.isConfigSupported(config)).supported)return false
    let count=0,failed=false
    encoder=new C({output(){count++},error(){failed=true}})
    encoder.configure(config)
    let input
    if(audio){
      input=audioPacket(new Float32Array(4096),0)
    }else{
      const screen=surface(config.width,config.height)
      screen.getContext('2d',{alpha:false}).fillRect(0,0,1,1)
      input=new VideoFrame(screen,{timestamp:0,duration:Math.round(1e6/config.framerate)})
    }
    try{encoder.encode(input)}finally{input.close()}
    await encoder.flush()
    return count>0&&!failed
  }catch{return false}
  finally{if(encoder&&encoder.state!=='closed')encoder.close()}
}
async function probe({width,height,fps,format,sound}){
  if(!self.VideoEncoder||!self.OffscreenCanvas)throw Error('Offline video requires WebCodecs and OffscreenCanvas. Try desktop Chrome or Edge.')
  const mp4=format==='mp4'
  const bitrate=Math.round(Math.min(53000000,width*height*(fps===60?9:6)))
  const level=width*height>2100000?(fps===60?'34':'33'):fps===60?'2a':'28'
  const codecs=mp4?['avc1.6400'+level,'avc1.4200'+level]:['vp8','vp09.00.10.08']
  let video,audio
  for(const codec of codecs){
    const options={codec,width,height,framerate:fps,bitrate,latencyMode:'realtime'}
    if(mp4)options.avc={format:'avc'}
    if(await available(options)){video=options;break}
  }
  if(!video)throw Error('No '+(mp4?'H.264':'VP8 or VP9')+' encoder for '+width+' × '+height+' at '+fps+' fps. Try another format, 720p or 30 fps.')
  if(sound){
    for(const codec of mp4?['mp4a.40.2','opus']:['opus']){
      const options={codec,numberOfChannels:2,sampleRate,bitrate:160000}
      if(await available(options,true)){audio=options;break}
    }
    if(!audio)throw Error('No compatible audio encoder. Turn off audio or try another format.')
  }
  return {video,audio}
}
function soundtrack(channels,rows,pcm){
  const analysis=new Atmosphere()
  if(rows||pcm){
    analysis.rows=rows||scanPCM(pcm,12000)
    return analysis
  }
  const mono=new Float32Array(Math.floor(channels[0].length/4))
  for(let i=0;i<mono.length;i++){
    const j=i*4
    for(const c of channels)mono[i]+=(c[j]+c[j+1]+c[j+2]+c[j+3])/(4*channels.length)
  }
  analysis.rows=scanPCM(mono,12000)
  return analysis
}
function simulation(channels,s,rows,pcm){
  const m=new Meter(),world=new Environment(),fft=makeFFT(true),analysis=soundtrack(channels,rows,pcm)
  const left=channels[0],right=channels[1]||left
  const smooth=new Float32Array(1024)
  let tick=0
  return function advance(to){
    while(tick*800<=to){
      const pos=tick*800,time=tick/60
      for(let i=0;i<2048;i++){
        const j=pos+i-2047
        m.wave[i]=j<0||j>=left.length?0:(left[j]+right[j])*.5
      }
      const bins=fft(m.wave)
      for(let i=0;i<1024;i++){
        smooth[i]=smooth[i]*.46+.54*bins[i]/2048
        m.bins[i]=Math.max(0,Math.min(255,(20*Math.log10(smooth[i]+1e-10)+92)*255/77))
      }
      m.update(1/60,time,sampleRate,s.sense,s.beats)
      m.atmosphere=analysis.read(m,time,1/60,s.transition,sampleRate,false)
      m.songSeed=analysis.seed
      world.advance(s,m,1/60)
      tick++
    }
    return {m,world}
  }
}
async function encode(job){
  const {width,height,fps,format,channels,s,config}=job
  const png=format==='png',mp4=format==='mp4'
  const first=Math.max(0,Math.min(channels[0].length-1,Math.round(job.start*sampleRate)))
  const last=job.full?channels[0].length:Math.min(channels[0].length,Math.round(job.end*sampleRate))
  const length=last-first
  if(!png&&length<=0)throw Error('Choose a longer time range inside the song.')
  const frameSize=sampleRate/fps,frames=png?1:Math.ceil(length/frameSize)
  const screen=surface(width,height),ctx=screen.getContext('2d',{alpha:false})
  ctx.imageSmoothingEnabled=false
  send('Analyzing song',.02)
  const advance=simulation(channels,s,job.rows,job.pcm)
  // Reconstruct the journey from the beginning, skipping rasterization before the in point.
  for(let n=0;n<first;n+=sampleRate*4){
    advance(n)
    send('Preparing start frame',.04+.1*n/first)
  }
  function paint(at){
    const {m,world}=advance(at)
    world.draw(ctx,width,height,s,m,0,false,true)
  }
  if(png){
    paint(first)
    const image=await screen.convertToBlob({type:'image/png'})
    postMessage({done:image})
    return
  }
  const api=mp4?Mp4Muxer:WebMMuxer
  const target=new api.ArrayBufferTarget()
  const codec=config.video.codec
  const muxer=new api.Muxer({target,video:{codec:mp4?'avc':codec==='vp8'?'V_VP8':'V_VP9',width,height,frameRate:fps},
    ...(mp4?{fastStart:false}:{}),firstTimestampBehavior:'offset',
    ...(config.audio?{audio:{codec:mp4?(config.audio.codec==='opus'?'opus':'aac'):'A_OPUS',numberOfChannels:2,sampleRate}}:{})})
  let failure,video,audio,packets=0,encoded=0,bytes=0,offset=0
  const error=e=>{failure=e}
  function output(track){
    return (chunk,metadata)=>{
      if(failure)return
      try{
        bytes+=chunk.byteLength
        if(bytes>950*1024*1024)throw Error('This file exceeds the in-memory export budget. Choose a shorter range or smaller resolution.')
        if(track==='video'){muxer.addVideoChunk(chunk,metadata);encoded++}
        else {muxer.addAudioChunk(chunk,metadata);packets++}
      }catch(e){failure=e}
    }
  }
  try{
    video=new VideoEncoder({output:output('video'),error})
    video.configure(config.video)
    if(config.audio){
      audio=new AudioEncoder({output:output('audio'),error})
      audio.configure(config.audio)
    }
    let report=0
    for(let i=0;i<frames;i++){
      while(!failure&&(video.encodeQueueSize>=4||audio?.encodeQueueSize>=12))await sleep()
      if(failure)throw failure
      const start=i*frameSize,end=Math.min(length,start+frameSize)
      paint(first+start)
      const frame=new VideoFrame(screen,{timestamp:stamp(start),duration:stamp(end)-stamp(start)})
      try{video.encode(frame,{keyFrame:i%(fps*2)===0})}finally{frame.close()}
      while(audio&&offset<end){
        const block=Math.min(length-offset,config.audio.codec==='opus'?960:1024)
        const packet=audioPacket(frameAudio(channels,first+offset,block),offset)
        try{audio.encode(packet)}finally{packet.close()}
        offset+=block
      }
      if(performance.now()-report>150){
        send('Rendering '+(i+1)+' / '+frames,.14+.84*(i+1)/frames)
        report=performance.now()
      }
    }
    send('Finishing video',.99)
    await Promise.all([video.flush(),audio?.flush()])
    if(failure)throw failure
    if(audio&&!packets)throw Error('Audio encoder produced no packets. Try a longer range or another format.')
    if(encoded!==frames)throw Error('The encoder dropped frames. Try a lower frame rate or resolution.')
    muxer.finalize()
    // webm-muxer 5 writes the last packet's start as Segment Duration.
    // Restore the selection length (float64 milliseconds) in Segment Info.
    if(!mp4){
      const header=new DataView(target.buffer)
      for(let i=0;i<Math.min(1024,header.byteLength-10);i++){
        if(header.getUint16(i)===0x4489&&header.getUint8(i+2)===0x88){
          header.setFloat64(i+3,length/48)
          break
        }
      }
    }
    postMessage({done:new Blob([target.buffer],{type:'video/'+format})})
  }finally{
    if(video&&video.state!=='closed')video.close()
    if(audio&&audio.state!=='closed')audio.close()
  }
}
self.onmessage=async({data})=>{
  try{
    if(data.probe)postMessage({config:await probe(data)})
    else await encode(data)
  }catch(err){postMessage({failure:err.message||'Encoding failed. Try a smaller resolution.'})}
}
