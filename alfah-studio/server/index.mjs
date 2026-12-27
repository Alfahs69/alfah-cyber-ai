import http from 'node:http';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const data=path.join(root,'workspace-data');
await mkdir(data,{recursive:true});
const jobs=new Map();
const manifest=path.join(data,'jobs.json');
try {for(const job of JSON.parse(await readFile(manifest,'utf8')))jobs.set(job.id,job)}catch{}
const save=()=>writeFile(manifest,JSON.stringify([...jobs.values()],null,2));
const adapterPath=process.env.DUBBING_ADAPTER;
let adapter;
if(adapterPath && process.env.ELEVENLABS_API_KEY){adapter=await import(pathToFileURL(path.resolve(adapterPath)).href)}
const send=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
const publicJob=({id,name,status,progress,error,resultUrl})=>({id,name,status,progress,error,resultUrl});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp4':'video/mp4','.webm':'video/webm','.png':'image/png'};
http.createServer(async(req,res)=>{try{
const url=new URL(req.url,'http://localhost');
if(url.pathname==='/api/jobs' && req.method==='GET')return send(res,200,[...jobs.values()].reverse().map(publicJob));
if(url.pathname==='/api/jobs' && req.method==='POST'){
if(!adapter || typeof adapter.processVideo!=='function')return send(res,503,{error:'Dubbing is not connected yet. Configure the server-side ElevenLabs adapter to start processing.'});
let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>100*1024*1024)return send(res,413,{error:'Video exceeds 100 MB.'});chunks.push(chunk)}
const body=Buffer.concat(chunks);let source;
if(req.headers['content-type']?.includes('application/json')){const input=JSON.parse(body.toString());const parsed=new URL(input.url);if(!['http:','https:'].includes(parsed.protocol))return send(res,400,{error:'Invalid URL.'});source={url:parsed.href}}
else{if(!req.headers['content-type']?.startsWith('video/')||!body.length)return send(res,400,{error:'A video file is required.'});source={buffer:body,filename:decodeURIComponent(req.headers['x-filename']||'video')}}
const id=randomUUID(),job={id,name:source.filename||new URL(source.url).hostname,status:'queued',progress:0};jobs.set(id,job);await save();send(res,202,publicJob(job));
(async()=>{try{job.status='processing';await save();const output=path.join(data,id+'.mp4');await adapter.processVideo({source,outputPath:output,targetLanguage:'ha',apiKey:process.env.ELEVENLABS_API_KEY,onProgress:async value=>{job.progress=Math.max(0,Math.min(99,Math.round(value)));await save()}});await stat(output);job.status='completed';job.progress=100;job.resultUrl='/media/'+id+'.mp4'}catch{job.status='failed';job.error='The dubbing provider could not complete this project.'}await save()})();return;
}
let file;if(/^\/media\/[a-f0-9-]+\.mp4$/.test(url.pathname))file=path.join(data,path.basename(url.pathname));
else if(req.method==='GET'){const dist=path.join(root,'dist');file=path.resolve(dist,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(dist+path.sep))return send(res,404,{error:'Not found'});}
if(!file)return send(res,404,{error:'Not found'});
const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':content.length});res.end(content);
}catch{if(!res.headersSent)send(res,404,{error:'Request could not be completed.'});else res.end()}}).listen(Number(process.env.PORT||3001),'127.0.0.1',()=>console.log('Studio server listening on http://localhost:'+(process.env.PORT||3001)));
