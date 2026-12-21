import {readFile,rename,writeFile} from 'node:fs/promises';
import {fetchSnapshot,latestEligibleDate,setOfficialClosures} from '../worker/snapshot.js';
import {loadIpo} from '../worker/ipo.js';
import {loadMarketOverview,industryNames} from '../worker/overview.js';
import {loadMacro,mergeRelease} from '../worker/macro.js';
import {curlFetch} from './transport.mjs';
import {getCalendar} from './calendar.mjs';
import {refreshPolicy} from './policy-news.mjs';
import {openState} from './d1.mjs';
const base=new URL('../data/',import.meta.url),reserveBase='https://china-tech-energy-board.beaminghippo5.chatgpt.site';
const dayOf=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(t));
const now=new Date(),today=dayOf(now),force=process.argv.includes('--force');
const date=/^\d{4}-\d{2}-\d{2}$/;
const validDay=x=>typeof x==='string'&&date.test(x)&&!isNaN(Date.parse(x));
const finite=Number.isFinite;
const read=async n=>JSON.parse(await readFile(new URL(n,base),'utf8'));
async function save(n,o){const to=new URL(n,base),tmp=new URL(n+'.tmp',base);await writeFile(tmp,JSON.stringify(o,null,2)+'\n');await rename(tmp,to);}
// All worker requests use bounded HTTPS curl, including on runner proxy networks.
globalThis.fetch=curlFetch;
const calendar=await getCalendar(today,curlFetch);setOfficialClosures(calendar.dates);const target=latestEligibleDate(now);
const prior=await read('market.json'),priorIpo=await read('ipo.json');
function validMarket(s){return validDay(s?.date)&&s.date<=target&&Array.isArray(s.dates)&&s.dates.length===5&&s.dates.at(-1)===s.date&&s.dates.every((d,i)=>validDay(d)&&(!i||d>s.dates[i-1]))&&s.indices?.length===4&&s.indices.every(x=>x.values?.length===5&&x.values.every(v=>finite(v)&&v>0)&&finite(x.close)&&finite(x.change))&&s.stocks?.length===7&&s.stocks.every(x=>x.values?.length===5&&x.values.every(v=>v===null||finite(v)&&v>0))&&s.sectors?.length===3&&s.hongKong?.length===2;}
function validOverview(s){if(!s?.complete||!s.industryComplete||!validDay(s.date)||s.date>target||s.industryCount!==31||s.industries?.length!==31)return false;
 const keys=new Set(s.industries.map(x=>x.name));if(keys.size!==31||!industryNames.every(x=>keys.has(x)))return false;
 if(!s.industries.every(x=>finite(x.change)&&finite(x.amount)&&x.amount>=0&&[x.up,x.down,x.flat].every(n=>Number.isInteger(n)&&n>=0)))return false;
 const b=s.breadth,sum=k=>s.industries.reduce((n,x)=>n+x[k],0);return b?.date===s.date&&b.up===sum('up')&&b.down===sum('down')&&b.flat===sum('flat')&&b.total===b.up+b.down+b.flat&&b.total>=4500&&b.total<=7500&&finite(b.amount)&&b.amount>0;}
function validIpo(s){return Array.isArray(s?.stocks)&&s.stocks.length>=1&&s.stocks.length<=3&&new Set(s.stocks.map(x=>x.code)).size===s.stocks.length&&s.stocks.every(x=>/^\d{6}$/.test(x.code)&&Array.isArray(x.dates)&&x.dates.length===x.values?.length&&x.dates.every((d,i)=>validDay(d)&&d<=target&&(!i||d>x.dates[i-1]))&&x.values.every(v=>finite(v)&&v>0)&&(!x.quoteDate||x.quoteDate===x.dates.at(-1)))&&validDay(s.closeDate)&&s.closeDate<=target;}
const ipoCurrent=s=>validIpo(s)&&s.checkedFor===today&&s.closeDate===target&&s.calendarOk===true&&s.quoteOkCount===s.stocks.length&&s.stocks.every(x=>x.quoteOk&&x.quoteDate===target);
const sameList=(a,b)=>a?.stocks?.map(x=>x.code).sort().join(',')===b?.stocks?.map(x=>x.code).sort().join(',');
const preferMarket=(a,b)=>validMarket(b)&&(!validMarket(a)||b.date>a.date||b.date===a.date&&b.complete)?b:a;
const preferOverview=(a,b)=>validOverview(b)&&(!validOverview(a)||b.date>=a.date)?b:a;
const marketCurrent=s=>validMarket(s)&&s.date===target&&s.complete;
const overviewCurrent=s=>validOverview(s)&&s.date===target;
function macroCurrent(m){return m?.status==='checked'&&m.checkedAt&&dayOf(m.checkedAt)===today;}
function mergeMacro(a,b){if(!b?.snapshot||!b.checkedAt||dayOf(b.checkedAt)>today)return a;if(!a?.snapshot)return b;const snapshot={...a.snapshot};for(const k of ['activity','pmi','cpi','ppi','gdp','energy','lpr','fed'])snapshot[k]=mergeRelease(snapshot[k],b.snapshot[k]);
 // The policy text stays dated. The dynamic official policy-feed is updated separately.
 if(b.snapshot.policy?.release>snapshot.policy?.release)snapshot.policy=b.snapshot.policy;
 const check=macroCurrent(b)&&(!macroCurrent(a)||b.checkedAt>=a.checkedAt)?b:a;return {...check,snapshot};}
if(!validMarket(prior.snapshot))throw Error('已保存市场快照日期或结构异常；停止覆盖');
if(!validIpo(priorIpo.snapshot))throw Error('已保存新股快照结构异常；停止覆盖');
// Independently refresh three datasets; one broken source cannot prevent the others.
let market=prior.snapshot,ov=prior.snapshot.overview,macro=prior.snapshot.macro,ipo=priorIpo;
let marketPath='最近已核实收盘快照',overviewPath='最近已核实全行业快照',macroPath='经济数据官方来源',ipoPath='最近已核实观察记录';
const db=openState(force?{...prior,snapshot:{...prior.snapshot,overview:null}}:prior,priorIpo);
const tasks=[(!marketCurrent(market)||force)?fetchSnapshot(target,now):Promise.resolve(market),loadMarketOverview(db,now),loadMacro(db,now),refreshPolicy(macro?.policyFeed,now,curlFetch)];
const res=await Promise.allSettled(tasks);
if(res[0].status==='fulfilled'){const next=res[0].value;if(validMarket(next)){const chosen=preferMarket(market,next);if(chosen!==market&&chosen.date===target&&chosen.complete)marketPath='直接行情源';market=chosen;}}else console.warn('收盘行情直接源失败：',res[0].reason?.message);
if(res[1].status==='fulfilled'){const next=res[1].value.snapshot;if(overviewCurrent(next)&&next.provenance==='行情接口自动核对')overviewPath='直接全行业行情源';ov=preferOverview(ov,next);}
else console.warn('行业统计直接源失败：',res[1].reason?.message);
if(res[2].status==='fulfilled')macro=mergeMacro(macro,res[2].value);else console.warn('宏观数据直接源失败：',res[2].reason?.message);
const policyFeed=res[3].status==='fulfilled'?res[3].value:{...(macro?.policyFeed||{items:[]}),status:'unavailable',checkedAt:now.toISOString()};
// The original public Site is an independent secondary source; its payload is
// subjected to the same date, coverage and completeness validations.
let reserve=null;
async function reserveJson(path){const r=await curlFetch(reserveBase+path,{headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json();}
if(!marketCurrent(market)||!overviewCurrent(ov)||!macroCurrent(macro)){
 try{reserve=await reserveJson('/api/market');if(validMarket(reserve.snapshot)&&reserve.snapshot.date===target){const next=preferMarket(market,reserve.snapshot);if(next!==market){market=next;marketPath='已发布站点备用行情';}}
  const next=preferOverview(ov,reserve.snapshot?.overview);if(next!==ov){ov=next;overviewPath='已发布站点备用全行业行情';}
  if(!macroCurrent(macro)&&macroCurrent(reserve.snapshot?.macro))macroPath='已发布站点备用经济来源';macro=mergeMacro(macro,reserve.snapshot?.macro);
 }catch(e){console.warn('备用站点:',e.message);}
}
try{if(!ipoCurrent(ipo.snapshot)||force){const candidate=await loadIpo(db,now,market.date);if(validIpo(candidate.snapshot)){ipo=candidate;ipoPath='直接新股日历和收盘行情';}}}catch(e){console.warn('新股评估失败：',e.message);}
if(!ipoCurrent(ipo.snapshot)){
  try{const candidate=await reserveJson('/api/ipo');
    // Never use an independent list to force a rotation or undo a verified one.
    if(ipoCurrent(candidate.snapshot)&&sameList(ipo.snapshot,candidate.snapshot)){ipo=candidate;ipoPath='已发布站点备用新股评估';}
  }catch(e){console.warn('备用新股源：',e.message);}
}
db.close();
const status=marketCurrent(market)?'current':market.date===target?'partial':'waiting';
const overviewStatus=overviewCurrent(ov)?'current':ov?.date===target?'partial':'waiting';
const macroStatus=macroCurrent(macro)&&policyFeed.status==='checked'?'checked':'partial';
const ipoStatus=ipoCurrent(ipo.snapshot)?'current':'partial';
// The daily evaluation is regenerated from current dates and actual records. A
// macro release is not invented on quiet days; the original observation period and
// publication date remain unchanged.
macro={...macro,policyFeed};
const issues=[];
if(status!=='current')issues.push('收盘行情：未取得目标日完整行情，保留真实日期');
if(overviewStatus!=='current')issues.push('全市场：未取得目标日完整31行业，未使用样本估计');
if(macroStatus!=='checked')issues.push('宏观经济：至少一个指标或政策来源未通过本次核查，保留上次有效数据');
if(ipoStatus!=='current')issues.push('新股：行情或候选日历评估未齐备，保留原名单或已验证的比较结果');
const report={checkedAt:now.toISOString(),checkedFor:today,target,calendar:{year:calendar.year,verified:calendar.verified,source:calendar.source},marketDate:market.date,marketStatus:status,overviewDate:ov?.date??null,overviewStatus,industryCount:ov?.industryCount??0,macroStatus,macroCheckedAt:macro.checkedAt,macroReleaseDates:Object.fromEntries(Object.entries(macro.snapshot||{}).filter(([,v])=>v?.release).map(([k,v])=>[k,v.release])),policyStatus:policyFeed.status,policyCount:policyFeed.items?.length||0,ipoStatus,ipoCheckedFor:ipo.snapshot.checkedFor,ipoQuoteDate:ipo.snapshot.closeDate,ipoQuoteCount:ipo.snapshot.quoteOkCount,ipoWatchCount:ipo.snapshot.stocks.length,paths:{market:marketPath,overview:overviewPath,macro:macroPath,ipo:ipoPath},issues,allOk:issues.length===0};
if(!validOverview(ov))throw Error('初始全市场完整快照异常，禁止发布错误数据');
const document={snapshot:{...market,overview:ov,overviewStatus,overviewCheckedFor:target,macro},status,checkedFor:target,overviewStatus,overviewDate:ov.date,macroStatus,macroCheckedAt:macro.checkedAt,ipoStatus,ipoCheckedAt:ipo.snapshot.checkedAt,ipoQuoteDate:ipo.snapshot.closeDate,dailyCheck:report};
await save('market.json',document);await save('ipo.json',{...ipo,status:ipoStatus,dailyCheck:report});await save('update.json',report);
console.log(JSON.stringify(report,null,2));if(issues.length)for(const issue of issues)console.warn('::warning::'+issue);
