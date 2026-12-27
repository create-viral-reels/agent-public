// NOT RUN YET. A manual check with a real voice and a real draft render (not part of the test suite): the two persona
// voices, the hashes in the draft, and the project step of the three 3D templates. Claude is a fake here.
//   node test/manual/narration-proof.mjs <reelcreator folder> <output folder with in.json> [style]
// in.json = {"curious_friend": <narration payload>, "calm_mystic": <narration payload>} from reels_api.narration.payload_of
// (voicebox, kokoro:hf_alpha). It needs the installed Mac app (read only: the engine is cloned) and the Kokoro model.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import http from 'node:http'; import { spawn, execFileSync } from 'node:child_process';
const A=process.argv[2], OUT=process.argv[3], T=path.join(A,'test/helpers.mjs');
const { makeEnv }=await import(T); const N=await import(path.join(A,'lib/jobs/narration.mjs')); const F=await import(path.join(A,'lib/jobs/narration_files.mjs'));
const R=await import(path.join(A,'lib/jobs/studio_render.mjs')); const { sha256File }=await import(path.join(A,'lib/jobs/quality.mjs'));
const APP=path.join(os.homedir(),'Library/Application Support/CreateViralReels'), IN=JSON.parse(fs.readFileSync(path.join(OUT,'in.json')));
const E=makeEnv({ ffmpeg:'real', engine:false }), P=E.P; E.t.renderWorkers=2; E.t.renderTimeoutMs=30*60_000;
// the engine: a clone of the installed one (nothing is written in the app), the runtime parts by link
fs.mkdirSync(P.engineDir,{recursive:true}); execFileSync('cp',['-Rc',path.join(APP,'engine/studio'),path.join(P.engineDir,'studio')]);
const rt=path.join(P.root,'runtime'); fs.mkdirSync(rt,{recursive:true});
for (const x of ['ms-playwright','whisper','node']) if (!fs.existsSync(path.join(rt,x))) fs.symlinkSync(path.join(APP,'runtime',x),path.join(rt,x));
console.log('root',P.root,'node',fs.existsSync(path.join(P.nodeDir,'node')),'whisper',fs.existsSync(path.join(rt,'whisper')));
process.env.STUDIO_MODELS_DIR=path.join(os.homedir(),'Library/Application Support/CVR Studio/models');
const PORT=17599; process.env.CVR_VOICEBOX_BASE=`http://127.0.0.1:${PORT}`;
const mac=path.join(APP,'runtime/voicebox/Voicebox.app/Contents/MacOS'), data=path.join(E.root,'vbdata'); fs.mkdirSync(data);
const vlog=fs.openSync(path.join(OUT,'voicebox.log'),'w');
const vb=spawn(path.join(mac,'voicebox-server'),['--data-dir',data,'--port',String(PORT),'--parent-pid',String(process.pid)],{cwd:mac,stdio:['ignore',vlog,vlog],env:{...process.env,VOICEBOX_FFMPEG_DIR:mac,VOICEBOX_BACKEND_VARIANT:'cpu',HF_HUB_OFFLINE:'1'}});
let vbCalls=0; const srv=http.createServer((q,r)=>{const f=files[q.url.slice(1)]; r.writeHead(f?200:404); r.end(f&&fs.readFileSync(f));}); const files={};
await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${srv.address().port}/`;
let n=0; const ctxOf=(type,data,keep)=>{const dir=path.join(E.root,`job-${++n}`); fs.mkdirSync(dir); const c={up:[],result:null,logs:[]};
  return {c,dir,ctx:{id:`p${n}`,type,data,dir,P,t:E.t,secrets:{},signal:new AbortController().signal,progress:(s,t)=>console.log('  ·',s,t),log:(k,t)=>{c.logs.push(t);console.log('   ',k,t);},setStatus(){},removeWorkDir(){},
    async upload(L){fs.mkdirSync(keep,{recursive:true});for(const f of L){const to=path.join(keep,f.name);fs.copyFileSync(f.path,to);c.up.push({name:f.name,file:to,sha256:sha256File(to),size:fs.statSync(to).size});}},async complete(r){c.result=r;},authCheck:async()=>true}};};
const report={};
try {
  const t0=Date.now(); while(true){ try{ if((await fetch(process.env.CVR_VOICEBOX_BASE+'/health')).ok) break;}catch{} if(vb.exitCode!=null||Date.now()-t0>180e3) throw new Error('voice server did not start'); await new Promise(r=>setTimeout(r,1000)); }
  console.log('voice server up',(Date.now()-t0)/1000,'s');
  for (const p of ['curious_friend','calm_mystic']) {
    console.log('==',p); const j=ctxOf('narration',IN[p],path.join(OUT,p)); const t=Date.now(); await N.run(j.ctx);
    const words=JSON.parse(fs.readFileSync(path.join(OUT,p,'words_raw.json'))), sil=(await F.silencesOf(j.ctx,path.join(OUT,p,'vo.mp3'),{db:-36,min:0.1})).map(x=>+(x.b-x.a).toFixed(2));
    report[p]={result:j.c.result,wanted:IN[p].speech.map(x=>x.pauseMs),speed:IN[p].voiceSettings.speed,silences:sil,marksInWords:words.some(w=>/^\/+$/.test(w.w)||w.w.includes('/')),files:j.c.up,sec:(Date.now()-t)/1000};
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,1)); console.log(JSON.stringify({r:j.c.result,sil}));
  }
} finally { vb.kill('SIGTERM'); }
await new Promise(r=>vb.exitCode!=null||vb.signalCode?r():vb.on('exit',r));   // NO voice server from here on
// the draft render of calm_mystic, by the real render handler. Claude is a fake that writes one scene file
const p='calm_mystic', up=report[p].files; for(const f of up) files[f.name]=f.file;
const tpl=fs.readFileSync(path.join(P.engineDir,'studio/engine/template/scenes/index.js'),'utf8');
fs.writeFileSync(path.join(E.root,'fake','config.json'),JSON.stringify({replies:[{text:'done',write:{'videos/reel/scenes/index.js':tpl+'\n// the proof of package F\n'}}]}));
const nar={key:report[p].result.key,sha256:report[p].result.sha256,wordsSha256:report[p].result.wordsSha256,files:up.map(f=>({name:f.name,url:base+f.name,sha256:f.sha256,size:f.size}))};
const st=process.argv[4]||'swiss-grid', pay={style:st,scriptText:IN[p].scriptText,lang:'hi',lenSec:30,draft:true,voiceSettings:IN[p].voiceSettings,notes:'rain at the window',theme:null,narration:nar};
const j=ctxOf('render',pay,path.join(OUT,'draft'));
let keep; const real=j.ctx.upload; j.ctx.upload=async L=>real(L);
try { await R.run(j.ctx); report.draft={result:j.c.result,files:j.c.up}; } catch(e){ report.draft={error:e.message}; console.log(e); }
// the 3D templates: their own project step after the voice must keep the voice and the word times
report.three={};
for (const id of ['3d-story','cvr-film','cvr-animation']) {
  const x=ctxOf('render',{},path.join(OUT,'x')), ws=path.join(x.dir,'ws'), proj=path.join(ws,'videos','reel'); fs.mkdirSync(path.join(ws,'.studio'),{recursive:true}); fs.symlinkSync(path.join(P.engineDir,'studio'),path.join(ws,'studio'));
  const run=(args)=>{ try { return execFileSync(path.join(P.nodeDir,'node'),[path.join(ws,'studio/tools/studio.mjs'),...args],{cwd:ws,env:R.studioEnv(P,ws),stdio:'pipe',timeout:300e3}).toString(); } catch(e){ throw new Error(String(e.stderr||e.message).slice(-400)); } };
  const o=report.three[id]={};
  try { run(['new','reel','--style',id,'--lang','hi']); fs.writeFileSync(path.join(proj,'script.txt'),IN[p].scriptText);
    await F.useNarration(x.ctx,proj,nar,async a=>run(a)); o.voice='same';
    if (id!=='3d-story') { try { run(id==='cvr-film'?['film','new','reel']:['animation','new','reel']); o.step='ok'; } catch(e){ o.step=e.message; } }
    F.checkNarration(proj,nar); o.after='same';
    const own=execFileSync('find',[proj,'-name','words.json','-o','-name','vo.mp3']).toString().trim().split('\n'); o.copies=own.map(f=>[path.relative(proj,f),sha256File(f)===(f.endsWith('.mp3')?nar.sha256:nar.wordsSha256)]);
  } catch(e){ o.error=e.message; }
  console.log(id,JSON.stringify(o));
}
fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,1)); srv.close();
fs.writeFileSync(path.join(OUT,'root'),E.root); console.log('DONE',JSON.stringify(report.draft.result||report.draft)); process.exit(0);
