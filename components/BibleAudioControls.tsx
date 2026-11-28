'use client';

import {useEffect,useRef,useState} from "react";
import {getRvr60Audio} from "@/lib/rvr60-audio";

type AudioPayload={ok:boolean;audioUrl?:string;error?:string};

export default function BibleAudioControls({language,bookCode,chapter}:{language:"qeqchi"|"rvr60";bookCode?:string;chapter?:number}){
 const label=language==="qeqchi"?"Q’eqchi’ · Li Santil Hu":"Español · RVR1960";
 const audioRef=useRef<HTMLAudioElement|null>(null); const cardRef=useRef<HTMLElement|null>(null);
 const [payload,setPayload]=useState<AudioPayload|null>(null); const [speed,setSpeed]=useState(1); const [playing,setPlaying]=useState(false); const [progress,setProgress]=useState(0); const [showFloating,setShowFloating]=useState(false);
 useEffect(()=>{setPlaying(false);setProgress(0);setShowFloating(false);const localAudio=language==="rvr60"&&bookCode&&chapter?getRvr60Audio(bookCode,chapter):null;setPayload(localAudio?{ok:true,audioUrl:localAudio}:{ok:false,error:"Todavía no hemos subido el audio de este capítulo."});},[language,bookCode,chapter]);
 useEffect(()=>{const update=()=>{const card=cardRef.current;setShowFloating(Boolean(card&&card.getBoundingClientRect().bottom<0));};update();window.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);return()=>{window.removeEventListener("scroll",update);window.removeEventListener("resize",update);};},[]);
 const ready=Boolean(payload?.ok&&payload.audioUrl);
 function startOffset(a:HTMLAudioElement){return language==="rvr60"&&Number.isFinite(a.duration)&&a.duration>15?15:0;}
 function updateProgress(){const a=audioRef.current;if(!a)return;const offset=startOffset(a);setProgress(Number.isFinite(a.duration)&&a.duration>offset?Math.max(0,Math.min(100,(a.currentTime-offset)/(a.duration-offset)*100)):0);}
 function skip(s:number){const a=audioRef.current;if(!a)return;a.currentTime=Math.max(startOffset(a),Math.min(a.duration||Infinity,a.currentTime+s));updateProgress();}
 function togglePlay(){const a=audioRef.current;if(!a)return;if(a.paused){if(a.currentTime<startOffset(a)||a.ended)a.currentTime=startOffset(a);void a.play().catch(()=>setPlaying(false));}else a.pause();}
 function toggleSpeed(){const opts=[1,1.25,1.5,.75];const next=opts[(opts.indexOf(speed)+1)%opts.length];setSpeed(next);if(audioRef.current)audioRef.current.playbackRate=next;}
 function controls(floating=false){return <div className={floating?"bibleAudioControls bibleAudioFloatingControls":"bibleAudioControls"}><button type="button" className="audioSkip" onClick={()=>skip(-10)} disabled={!ready}>↶</button><button type="button" className="audioPlay" onClick={togglePlay} disabled={!ready}>{playing?"❚❚":"▶"}</button><button type="button" className="audioSkip" onClick={()=>skip(10)} disabled={!ready}>↷</button><div className="audioProgress"><span style={{width:`${progress}%`}} /></div><button type="button" className="audioSpeed" onClick={toggleSpeed} disabled={!ready}>{speed}×</button></div>;}
 return <><section ref={cardRef} className="bibleAudioCard"><div className="bibleAudioHeader"><div className="bibleAudioIcon">🎧</div><div><small>ESCUCHAR LA BIBLIA</small><strong>{label}</strong></div><span className="bibleAudioBadge">Audio</span></div>{ready?<audio key={payload?.audioUrl} ref={audioRef} src={payload?.audioUrl} preload="metadata" onPlay={()=>{setPlaying(true);updateProgress();}} onPause={()=>setPlaying(false)} onLoadedMetadata={()=>{const a=audioRef.current;if(a){a.playbackRate=speed;a.currentTime=startOffset(a);updateProgress();}}} onTimeUpdate={updateProgress} onSeeked={updateProgress} onEnded={()=>setPlaying(false)} />:null}{controls()}<p className="bibleAudioStatus">{ready?"Audio conectado.":(payload?.error||"Audio no disponible.")}</p></section>{showFloating&&ready?<aside className="bibleAudioFloating"><div className="bibleAudioFloatingTitle"><span>🎧</span><strong>{label}</strong></div>{controls(true)}</aside>:null}</>;
}
