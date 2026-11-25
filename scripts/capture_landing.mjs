// Pictures for frontend/public/about from synthetic data. Needs the Vite dev server and Chrome.
// node scripts/capture_landing.mjs [http://127.0.0.1:5175] [output folder]
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const base=process.argv[2]??'http://127.0.0.1:5175',out=process.argv[3]??'frontend/public/about';
const width=390,height=800,port=9333;
const chrome=spawn(process.env.CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',`--remote-debugging-port=${port}`,`--user-data-dir=${mkdtempSync(join(tmpdir(),'landing-'))}`,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 let page;
 for(let i=0;i<40&&!page;i++){await wait(250);page=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json()).then(list=>list.find(item=>item.type==='page')).catch(()=>undefined)}
 const socket=new WebSocket(page.webSocketDebuggerUrl),pending=new Map();let id=0;
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
 socket.onmessage=({data})=>{const message=JSON.parse(data);pending.get(message.id)?.(message.result);pending.delete(message.id)};
 const send=(method,params={})=>new Promise(resolve=>{pending.set(++id,resolve);socket.send(JSON.stringify({id,method,params}))});
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
 for(const screen of ['registration','review','application','done']){
  await send('Page.navigate',{url:`${base}/tests/landing-screens-fixture.html?screen=${screen}`});
  for(let i=0;i<40;i++){await wait(250);const {result}=await send('Runtime.evaluate',{expression:"!!document.querySelector('.bottom-nav')"});if(result.value)break}
  await wait(1200);
  const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:86});
  writeFileSync(join(out,`${screen}.jpg`),Buffer.from(data,'base64'));
  console.log(screen,Buffer.from(data,'base64').length);
 }
 socket.close();
}finally{chrome.kill()}
