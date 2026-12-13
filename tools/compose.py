"""Offline demo master. Optional. Run from project root with NumPy and FFmpeg."""
import numpy as np, subprocess
sr=32000
length=96
rng=np.random.default_rng(761)
mix=np.zeros((sr*length,2))
def note(start,dur,midi,amp,kind,pan=0):
    i=int(start*sr)
    if i>=len(mix):return
    t=np.arange(min(int(sr*dur),len(mix)-i))/sr
    p=t*2*np.pi*440*2**((midi-69)/12)
    if kind=='pad':
        y=(np.sin(p)+np.sin(p*1.003)+.3*np.sin(2*p))*np.sin(np.pi*t/dur)**1.5
    elif kind=='bell':
        y=(np.sin(p+1.4*np.exp(-7*t)*np.sin(2*p))+.25*np.sin(3.002*p))*np.exp(-2.6*t)*(1-np.exp(-190*t))
    elif kind=='kick':
        y=np.sin(2*np.pi*(48*t+2.6*(1-np.exp(-52*t))))*np.exp(-8*t)
    elif kind=='bass':
        y=(np.sin(p)+.22*np.sin(2*p))*np.exp(-1.7*t)*(1-np.exp(-55*t))
    else:
        y=np.diff(rng.normal(size=len(t)+1))*np.exp(-t*kind)
    mix[i:i+len(t)]+= (y*amp*np.minimum(1,(dur-t)*50))[:,None]*np.array([1-pan,1+pan])
for bar in range(32):
    s=bar*3
    root,ch=[(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[57,60,64,67]),(36,[55,59,62,64])][bar%4]
    for j,n in enumerate(ch):note(s,4.4,n,.055,'pad',j*.32-.48)
    for k in [0,1.125,1.875,2.625]:note(s+k,.95,root+(12 if k==1.875 else 0),.24,'bass')
    for j in range(8):
        if bar<8 and j%2:continue
        n=ch[[2,0,1,3,2,1,0,1][j]]+(12 if j in (0,3,6) else 0)
        for delay in range(3):note(s+j*.375+delay*.5625,2,n,.114*.4**delay,'bell',(-1)**(j+delay)*.32)
    if bar not in (16,17,30,31):
        for k in ([0,1.5,2.625] if bar<8 else [0,.75,1.5,2.25]):note(s+k,.55,36,.62,'kick')
        for k in [.75,2.25]:note(s+k,.32,36,.092,19)
        for k in range(8):note(s+k*.375,.19,36,.024 if k%2 else .009,49,k%2-.5)
mix[-sr*5:]*=np.linspace(1,0,sr*5)[:,None]
subprocess.run('ffmpeg -loglevel error -y -f f32le -ar 32000 -ac 2 -i - -b:a 128k drift.mp3'.split(),input=np.tanh(mix*1.3).astype('f').tobytes(),check=True)
