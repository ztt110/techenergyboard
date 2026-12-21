import {curlFetch} from './transport.mjs';
const [url,expected]=process.argv.slice(2);if(!url||!expected)throw Error('Expected published URL and check timestamp');
const base=url.endsWith('/')?url:url+'/';let report;
for(let i=0;i<5;i++){
 try{const get=async f=>{const u=new URL(f,base);u.searchParams.set('validate',expected+'-'+i);const r=await curlFetch(u);if(!r.ok)throw Error(f+' HTTP '+r.status);return r.json();};
  const [check,market,ipo,macro]=await Promise.all(['update.json','market.json','ipo.json','macro.json'].map(get));
  if(check.checkedAt!==expected||market.dailyCheck?.checkedAt!==expected||ipo.dailyCheck?.checkedAt!==expected||macro.checkedAt!==market.snapshot?.macro?.checkedAt)throw Error('published cache is not the latest completed check');
  report=check;console.log('Published data readback:',check.checkedFor,check.marketDate,check.overviewDate,check.macroStatus,check.ipoStatus);break;
 }catch(e){console.warn('Readback attempt '+(i+1)+': '+e.message);if(i<4)await new Promise(r=>setTimeout(r,15000));}
}
if(!report)throw Error('Unable to verify newly published snapshots');
if(!report.allOk)throw Error('Page published with honest cached/partial state. Failed modules: '+report.issues.join('；'));
