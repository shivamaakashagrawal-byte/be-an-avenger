import { useEffect, useRef, useState } from 'react';
import { assignHandSlots, classify, defaultCal, isPinching, stabilize } from '../utils/gestures.js';
import './AvengersPage.css';

const WASM='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const BONES=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
const ROSTER=[
{id:'cyclops',name:'CYCLOPS',team:'X-MEN',trigger:'Touch your head',power:'Optic visor + red beam',color:'#ff465d',symbol:'◉',kind:'visor'},
{id:'ironman',name:'IRON MAN',team:'AVENGERS',trigger:'Open hand',power:'Face mask + repulsor glow',color:'#ffb34f',symbol:'✦',kind:'mask'},
{id:'captain',name:'CAPTAIN AMERICA',team:'AVENGERS',trigger:'Make a fist',power:'Vibranium shield projection',color:'#65bfff',symbol:'⛨',kind:'shield'},
{id:'hulk',name:'HULK',team:'AVENGERS',trigger:'Show your biceps',power:'Green gamma transformation',color:'#83ed75',symbol:'◆',kind:'gamma'},
{id:'hawkeye',name:'HAWKEYE',team:'AVENGERS',trigger:'Arrow sign',power:'Bow + target lock overlay',color:'#c79cff',symbol:'➶',kind:'bow'},
{id:'thor',name:'THOR',team:'AVENGERS',trigger:'Raise both hands',power:'Storm aura + Mjolnir effect',color:'#78caff',symbol:'ϟ',kind:'storm'},
{id:'strange',name:'DOCTOR STRANGE',team:'AVENGERS',trigger:'Rotate both wrists',power:'Mystic spell rings',color:'#ff9b58',symbol:'◎',kind:'mystic'},
{id:'panther',name:'BLACK PANTHER',team:'AVENGERS',trigger:'Cross your arms',power:'Violet kinetic suit aura',color:'#b79aff',symbol:'♜',kind:'panther'},
{id:'spider',name:'SPIDER-MAN',team:'AVENGERS',trigger:'Spider-Man hand sign',power:'Web-shooting trails',color:'#ff5c68',symbol:'✳',kind:'web'},
{id:'antman',name:'ANT-MAN',team:'AVENGERS',trigger:'Pinch fingers',power:'Shrink / grow perspective effect',color:'#f0b77a',symbol:'⌁',kind:'quantum'},
{id:'wanda',name:'SCARLET WITCH',team:'AVENGERS',trigger:'Both palms forward',power:'Red chaos-magic aura',color:'#ff536b',symbol:'✺',kind:'chaos'},
{id:'torch',name:'HUMAN TORCH',team:'FANTASTIC FOUR',trigger:'Raise both arms',power:'Full-frame flame aura',color:'#ff8849',symbol:'♨',kind:'flame'},
{id:'reed',name:'MISTER FANTASTIC',team:'FANTASTIC FOUR',trigger:'Stretch your arms',power:'Elastic arm-trail illusion',color:'#73baff',symbol:'↝',kind:'stretch'},
{id:'sue',name:'INVISIBLE WOMAN',team:'FANTASTIC FOUR',trigger:'Cover your face',power:'Cloaking shimmer + blue outline',color:'#8bdfff',symbol:'◇',kind:'cloak'},
{id:'thing',name:'THE THING',team:'FANTASTIC FOUR',trigger:'Make two fists',power:'Rock-texture transformation overlay',color:'#e5a16e',symbol:'▦',kind:'rock'},
{id:'wolverine',name:'WOLVERINE',team:'X-MEN',trigger:'Show three fingers',power:'Virtual claw glints',color:'#ffe06a',symbol:'✣',kind:'claws'},
{id:'magneto',name:'MAGNETO',team:'X-MEN',trigger:'Raise one hand',power:'Magnetic field + floating-metal illusion',color:'#c58aff',symbol:'⟡',kind:'magnet'},
{id:'storm',name:'STORM',team:'X-MEN',trigger:'Raise both hands',power:'Wind + lightning atmosphere',color:'#b6d8ff',symbol:'ϟ',kind:'weather'},
{id:'nightcrawler',name:'NIGHTCRAWLER',team:'X-MEN',trigger:'Snap your fingers',power:'Blue-smoke teleport transition',color:'#71a9ff',symbol:'✧',kind:'teleport'},
{id:'professor',name:'PROFESSOR X',team:'X-MEN',trigger:'Touch your temple',power:'Psychic scan wave',color:'#9de4ff',symbol:'◎',kind:'psychic'},
{id:'doom',name:'DOCTOR DOOM',team:'DOOM PROTOCOL',trigger:'Touch both shoulders',power:'Metal mask + green mystic aura',color:'#75e6a0',symbol:'♛',kind:'doom',locked:true}
];
const GROUPS=['ALL','AVENGERS','FANTASTIC FOUR','X-MEN','DOOM PROTOCOL'];

export default function AvengersPage(){
 const videoRef=useRef(null),canvasRef=useRef(null),audioRef=useRef(null);
 const [cameraOn,setCameraOn]=useState(false),[cameraState,setCameraState]=useState('standby'),[cameraError,setCameraError]=useState('');
 const [delegate,setDelegate]=useState('GPU'),[hands,setHands]=useState([null,null]);
 const [selected,setSelected]=useState('cyclops'),[group,setGroup]=useState('ALL'),[doomUnlocked,setDoomUnlocked]=useState(false);
 const [clock,setClock]=useState('--:--:--');
 const [entered,setEntered]=useState(false),[soundOn,setSoundOn]=useState(true);
 const hero=ROSTER.find(x=>x.id===selected)||ROSTER[0];
 const playTone=(kind='select')=>{if(!soundOn)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ac=audioRef.current||(audioRef.current=new AC());if(ac.state==='suspended')ac.resume();const now=ac.currentTime;const notes=kind==='enter'?[110,165,247,330]:kind==='doom'?[73,110,146,220]:[180,260,390];notes.forEach((hz,i)=>{const osc=ac.createOscillator(),gain=ac.createGain();osc.type=kind==='doom'?'sawtooth':'triangle';osc.frequency.setValueAtTime(hz,now+i*.075);osc.frequency.exponentialRampToValueAtTime(hz*.72,now+i*.075+.24);gain.gain.setValueAtTime(.0001,now+i*.075);gain.gain.exponentialRampToValueAtTime(kind==='enter'?.075:.045,now+i*.075+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+i*.075+.32);osc.connect(gain);gain.connect(ac.destination);osc.start(now+i*.075);osc.stop(now+i*.075+.34)})}catch{}};
 useEffect(()=>{const tick=()=>setClock(new Date().toLocaleTimeString('en-GB',{hour12:false}));tick();const id=setInterval(tick,1000);return()=>clearInterval(id)},[]);
 useEffect(()=>{
  if(!cameraOn)return;
  let dead=false,raf=0,lastDetect=0,lastVideo=-1,lastHud=0,stream=null,landmarker=null;
  const video=videoRef.current,canvas=canvasRef.current,ctx=canvas.getContext('2d');
  const tracks=[0,1].map(()=>({stable:{active:null,candidate:null,since:0},seen:0,pinch:false}));
  const resize=()=>{const dpr=Math.min(window.devicePixelRatio||1,1.5);canvas.width=Math.round(canvas.clientWidth*dpr);canvas.height=Math.round(canvas.clientHeight*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)};
  resize();window.addEventListener('resize',resize);
  const boot=async()=>{
   try{
    setCameraState('requesting');setCameraError('');
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:960},height:{ideal:540},frameRate:{ideal:24,max:30}}});
    if(dead){stream.getTracks().forEach(t=>t.stop());return}
    video.srcObject=stream;await video.play();setCameraState('loading');
    const vision=await import('@mediapipe/tasks-vision');const files=await vision.FilesetResolver.forVisionTasks(WASM);
    const options={baseOptions:{modelAssetPath:MODEL,delegate:'GPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.58};
    try{landmarker=await vision.HandLandmarker.createFromOptions(files,options);setDelegate('GPU')}
    catch{landmarker=await vision.HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:MODEL,delegate:'CPU'}});setDelegate('CPU')}
    if(dead){landmarker.close();return}setCameraState('online');
    const frame=now=>{
     if(dead)return;raf=requestAnimationFrame(frame);const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;ctx.clearRect(0,0,w,h);
     if(video.readyState<2||video.currentTime===lastVideo||now-lastDetect<42)return;lastVideo=video.currentTime;lastDetect=now;
     let result;try{result=landmarker.detectForVideo(video,now)}catch{return}
     const vw=video.videoWidth,vh=video.videoHeight;if(!vw||!vh)return;const scale=Math.max(w/vw,h/vh),map=p=>({x:(1-p.x)*vw*scale+(w-vw*scale)/2,y:p.y*vh*scale+(h-vh*scale)/2});
     const found=(result.landmarks||[]).map((points,i)=>{const label=result.handedness?.[i]?.[0]?.categoryName;return{points,world:result.worldLandmarks?.[i]||points,c:map(points[9]),side:label==='Left'?1:label==='Right'?0:null}});
     const assigned=assignHandSlots(found,w,'two');
     assigned.forEach((hand,index)=>{const t=tracks[index];if(!hand){t.pinch=false;return}t.seen=now;const pose=classify(hand.world,defaultCal);stabilize(t.stable,pose.gesture,now);t.pinch=isPinching(hand.world,t.pinch);hand.element=t.stable.active;hand.confidence=pose.confidence});
     assigned.forEach((hand,index)=>{if(!hand)return;const pts=hand.points.map(map),color=index===0?'#68e8ff':'#b49aff';ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor=color;ctx.shadowBlur=12;ctx.strokeStyle=color+'aa';ctx.lineWidth=2;BONES.forEach(b=>{ctx.beginPath();b.forEach((j,i)=>ctx[i?'lineTo':'moveTo'](pts[j].x,pts[j].y));ctx.stroke()});pts.forEach((p,j)=>{ctx.beginPath();ctx.fillStyle=j===8?'#fff':color;ctx.arc(p.x,p.y,j===8?4.5:2,0,Math.PI*2);ctx.fill()});ctx.restore()});
     tracks.forEach(t=>{if(now-t.seen>500){t.stable.active=null;t.pinch=false}});
     if(now-lastHud>220){setHands(assigned.map((hand,i)=>hand?{element:tracks[i].stable.active,confidence:hand.confidence,pinch:tracks[i].pinch}:null));lastHud=now}
    };raf=requestAnimationFrame(frame);
   }catch(error){if(!dead){setCameraState('error');setCameraError(error?.name==='NotAllowedError'?'Camera permission was blocked. Allow camera access, then retry.':error?.name==='NotFoundError'?'No camera was found.':error?.message||'Camera could not be started.')}}
  };
  boot();return()=>{dead=true;cancelAnimationFrame(raf);window.removeEventListener('resize',resize);landmarker?.close();stream?.getTracks().forEach(t=>t.stop());video.srcObject=null};
 },[cameraOn]);
 const activate=id=>{if(id==='doom'&&!doomUnlocked){setDoomUnlocked(true);setSelected(id);playTone('doom');return}setSelected(id);playTone(id==='doom'?'doom':'select')};
 const visible=ROSTER.filter(x=>group==='ALL'||x.team===group);
 const exit=()=>{setCameraOn(false);window.location.href='/'};
 if(!entered)return <main className="avengers-shell transformer-shell transformer-home">
  <div className="home-nebula"/><div className="home-grid"/><div className="home-scanline"/>
  <header className="avengers-topbar"><a className="avengers-brand" href="/"><span className="brand-reactor">✦</span><span>BE A <b>AVENGER</b></span></a><div className="avengers-top-center"><i/> MULTIVERSE INITIATIVE <b>/</b> HERO PROTOCOL</div><div className="avengers-top-right"><button className="sound-toggle" onClick={()=>setSoundOn(v=>!v)}>{soundOn?'♫ SOUND ON':'♪ SOUND OFF'}</button><button onClick={exit}>EXIT ↗</button></div></header>
  <section className="home-hero"><div className="home-eyebrow"><i/> CLASSIFIED INITIATIVE <span>•</span> EARTH-616</div><h1>AVENGERS<br/><em>TRANSFORMER</em></h1><p className="home-subtitle">ONE HUMAN. TWENTY-ONE HERO PROFILES.<br/>YOUR MOVEMENT UNLOCKS THE MULTIVERSE.</p>
   <div className="home-orbit-art"><div className="home-orbit orbit-one"/><div className="home-orbit orbit-two"/><div className="home-orbit orbit-three"/><div className="home-core">A<span>✦</span></div><div className="home-orbit-caption caption-left">HERO PROTOCOL <b>21 ACTIVE</b></div><div className="home-orbit-caption caption-right">BIOMETRIC LINK <b>READY</b></div></div>
   <button className="enter-transformer" onClick={()=>{playTone('enter');setEntered(true)}}><span>ENTER TRANSFORMER</span><b>↗</b></button><div className="home-footnote">WEBCAM REQUIRED · GESTURE-DRIVEN VFX · SOUND OPTIONAL</div>
  </section>
  <section className="home-guide"><div className="guide-title"><div><span>FIELD MANUAL / 01</span><h2>KNOW YOUR <b>ACTIVATION SIGNS</b></h2><p>Learn the pose before entering the transformation stage.</p></div><span className="guide-total">21 CHARACTER PROFILES</span></div>
   <div className="guide-grid">{ROSTER.map((x,i)=><article className="guide-card" key={x.id} style={{'--hero-color':x.color}}><div className="guide-card-top"><span>{String(i+1).padStart(2,'0')} / {x.team}</span><b>{x.symbol}</b></div><strong>{x.name}</strong><div className="guide-sign"><span>{({'Touch your head':'☝️','Open hand':'✋','Make a fist':'✊','Show your biceps':'💪','Arrow sign':'🏹','Raise both hands':'🙌','Rotate both wrists':'🌀','Cross your arms':'❎','Spider-Man hand sign':'🕸️','Pinch fingers':'🤏','Both palms forward':'👐','Stretch your arms':'↔️','Cover your face':'🫣','Show three fingers':'🤟','Raise one hand':'🖐️','Snap your fingers':'👆','Touch your temple':'🫡','Touch both shoulders':'🙆'}[x.trigger]||'✦')}</span><b>{x.trigger}</b></div><small>{x.power}</small></article>)}</div>
  </section>
  <footer className="home-footer"><span>STARK-LEVEL INTERFACE / EXPERIMENTAL VISUAL EFFECTS</span><span>CAMERA PROCESSING STAYS IN YOUR BROWSER</span></footer>
 </main>;
 return <main className={'avengers-shell transformer-shell effect-'+hero.kind}>
  <video ref={videoRef} className="avengers-camera" playsInline muted/>
  <div className="avengers-vignette"/><canvas ref={canvasRef} className="avengers-tracking"/><div className="avengers-grid"/>
  <header className="avengers-topbar"><a className="avengers-brand" href="/"><span className="brand-reactor">✦</span><span>AVENGERS <b>TRANSFORMER</b></span></a><div className="avengers-top-center"><i/> LIVE BIOMETRIC EXPERIENCE <b>/</b> MULTIVERSE PROTOCOL</div><div className="avengers-top-right"><span>{clock}</span><b>{cameraState.toUpperCase()}</b><button onClick={exit}>EXIT ↗</button></div></header>
  <section className="transformer-layout">
   <div className="transformer-heading"><div><span>YOUR CAMERA. YOUR HERO PROTOCOL.</span><h1>CHOOSE YOUR <b>ALTER EGO</b></h1><p>Activate a character to preview its signature visual effect.</p></div><div className="transformer-counter"><strong>{ROSTER.length-1}</strong><span>HERO PROFILES</span></div></div>
   <div className="transformer-main">
    <section className="transformer-preview" style={{'--hero-color':hero.color}}>
     <div className="preview-top"><span>01 / LIVE TRANSFORMATION STAGE</span><b>{hero.team}</b></div>
     <div className={'hero-aura aura-'+hero.kind}><div className="aura-ring"/><div className="aura-ring ring-two"/><div className="aura-symbol">{hero.symbol}</div><div className="aura-scan"/></div>
     <div className="hero-effect-label"><span>{hero.name}</span><b>{hero.power}</b></div>
     <div className="preview-bottom"><span>CAMERA: {cameraState.toUpperCase()}</span><span>TRACKER: {delegate} / HAND LANDMARKS</span></div>
     {cameraError&&<div className="camera-error">{cameraError}</div>}
     <button className="camera-launch" onClick={()=>{setCameraOn(v=>!v);playTone('enter')}}><span>{cameraOn?'DISCONNECT CAMERA':cameraState==='error'?'RETRY CAMERA LINK':'INITIALIZE CAMERA'}</span><b>{cameraOn?'×':'↗'}</b></button>
    </section>
    <aside className="transformer-detail" style={{'--hero-color':hero.color}}>
     <div className="detail-kicker">SELECTED PROFILE / {hero.team}</div><div className="detail-symbol">{hero.symbol}</div><h2>{hero.name}</h2><p>{hero.power}</p>
     <div className="trigger-panel"><span>ACTIVATION POSE</span><strong>{hero.trigger}</strong><small>Hand tracking is active, but character-specific gesture triggers are not connected yet. This build previews profiles and tracking only.</small></div>
     <div className="detail-status"><i/> VISUAL PROFILE LOADED</div>
     <button className="doom-protocol" onClick={()=>{setDoomUnlocked(true);setSelected('doom');playTone('doom')}}> {doomUnlocked?'ENTER DOOM PROTOCOL':'UNLOCK DOOM PROTOCOL'} <b>♛</b></button>
    </aside>
   </div>
   <section className="roster-section"><div className="roster-heading"><div><span>02 / CHARACTER DATABASE</span><h2>THE MULTIVERSE ROSTER</h2></div><div className="roster-count">{visible.length} PROFILES</div></div>
    <nav className="roster-filters">{GROUPS.map(g=><button key={g} className={group===g?'filter-active':''} onClick={()=>setGroup(g)}>{g}</button>)}</nav>
    <div className="hero-grid">{visible.map((x,i)=><button key={x.id} className={'hero-card'+(selected===x.id?' hero-selected':'')+(x.locked&&!doomUnlocked?' hero-locked':'')} style={{'--hero-color':x.color}} onClick={()=>activate(x.id)}><span className="hero-card-index">{String(i+1).padStart(2,'0')}</span><span className="hero-card-symbol">{x.symbol}</span><strong>{x.name}</strong><small>{x.team}</small><em>{x.locked&&!doomUnlocked?'CLASSIFIED':x.trigger}</em></button>)}</div>
   </section>
  </section>
  <footer className="avengers-footer"><div><span>BE A AVENGER</span><b>EXPERIMENTAL WEBCAM VFX</b></div><div className="footer-instruction"><i/> SELECT HERO <i/> ACTIVATE CAMERA <i/></div><div><span>LOCAL PROCESSING</span><b>VIDEO IS NOT STORED</b></div></footer>
 </main>;
}
