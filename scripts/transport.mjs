import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
// HTTPS-only, bounded GET requests. curl inherits the runner's trusted TLS settings;
// do not disable certificate verification or require a private API token.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ashareQueue=Promise.resolve(),lastAshareStart=0;
export function curlFetch(input,options={}){
 const url=new URL(String(input));
 if(url.hostname!=='api.ashareapi.com')return direct(url,options);
 // The anonymous feed documents a maximum of five requests/minute. Queue all
 // quote/IPO/distribution calls (not just one module) and retry a 429 once.
 const task=ashareQueue.then(async()=>{await sleep(Math.max(0,lastAshareStart+13000-Date.now()));lastAshareStart=Date.now();let response=await direct(url,options);
  if(response.status===429){await sleep(65000);lastAshareStart=Date.now();response=await direct(url,options);}return response;});
 ashareQueue=task.catch(()=>{});return task;
}
async function direct(input,options={}){
  const url=new URL(String(input));if(url.protocol!=='https:'||options.method&&options.method!=='GET')throw Error('Only HTTPS GET is supported');
  const args=['--silent','--show-error','--location','--max-redirs','3','--max-time','20','--connect-timeout','8','--proto','=https','--proto-redir','=https','--write-out','\n%{http_code}'];
  for(const [k,v] of Object.entries(options.headers||{}))if(/^(accept|referer|user-agent)$/i.test(k))args.push('--header',`${k}: ${v}`);
  args.push(url.href);
  const {stdout}=await run('curl',args,{maxBuffer:8*1024*1024,timeout:23000});const at=stdout.lastIndexOf('\n'),status=Number(stdout.slice(at+1)),body=stdout.slice(0,at);
  if(!Number.isInteger(status)||status<100)throw Error('Invalid HTTP response');
  return {ok:status>=200&&status<300,status,text:async()=>body,json:async()=>JSON.parse(body)};
}
