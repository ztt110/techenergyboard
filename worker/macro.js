import {macroSeed} from "./macro-seed.js";
const statsIndex="https://www.stats.gov.cn/sj/zxfb/";
const boc="https://www.boc.cn/fimarkets/lilv/fd32/201310/t20131031_2591219.html";
const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
const MINUTE=60000;
const groupNames=["activity","pmi","cpi","ppi","gdp","energy"];
const todayOf=now=>{const p=Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};
const finite=v=>Number.isFinite(v);
const sane=(v,min=-100,max=200)=>finite(v)&&v>=min&&v<=max;
const validDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v));
function htmlText(html){return String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&(?:nbsp|ensp|emsp|#160);/gi," ").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff))).replace(/&amp;/g,"&").replace(/\s+/gu," ").trim();}
const compact=s=>String(s).replace(/[\s\u200b,，]+/gu,"");
const releaseFrom=url=>{const m=url.match(/(?:t|monetary)(\d{4})(\d{2})(\d{2})/);return m?`${m[1]}-${m[2]}-${m[3]}`:null;};
const sign=(word,value)=>/下降|下跌|减少|回落|降低/.test(word)?-Number(value):Number(value);
function rate(text,prefix){const m=text.match(new RegExp(prefix+"(?:同比)?(增长|上涨|上升|下降|下跌|减少|降低)([0-9]+(?:\\.[0-9]+)?)%"));if(m)return sign(m[1],m[2]);if(new RegExp(prefix+"(?:同比)?(?:持平|与上年同期持平)").test(text))return 0;return null;}
function level(text,prefix){const r=text.match(new RegExp(prefix+"([0-9]+(?:\\.[0-9]+)?)%"));return r?Number(r[1]):null;}
export function statsLinks(html,nowDay) {
  const links=new Map();
  for(const a of String(html).matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi)){
    const href=a[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];if(!href)continue;
    let url;try{url=new URL(href,statsIndex);}catch{continue;}
    if(url.protocol!=="https:"||url.hostname!=="www.stats.gov.cn"||!/^\/sj\/(?:zxfb|zxfbhjd)\/\d{6}\/t\d{8}_\d+\.html$/.test(url.pathname))continue;
    const title=htmlText(a[1].match(/\btitle\s*=\s*["']([^"']+)["']/i)?.[1]||a[2]);const release=releaseFrom(url.href);
    if(!title||!validDay(release)||release>nowDay)continue;
    let kind=null;
    if(/(?:经济运行|国民经济运行)/.test(title)&&/\d{1,2}月份/.test(title)&&!/解读|答记者/.test(title))kind="activity";
    else if(/中国采购经理指数运行情况/.test(title))kind="pmi";
    else if(/居民消费价格同比/.test(title)&&!/解读/.test(title))kind="cpi";
    else if(/工业生产者出厂价格同比/.test(title)&&!/解读/.test(title))kind="ppi";
    else if(/国内生产总值初步核算结果/.test(title))kind="gdp";
    else if(/月份能源生产情况/.test(title))kind="energy";
    if(kind)links.set(url.href,{kind,title,release,source:url.href});
  }
  return [...links.values()].sort((a,b)=>b.release.localeCompare(a.release));
}
function periodFor(title,release){const m=title.match(/(?:([12]\d{3})年)?(\d{1,2})月/);if(!m)return null;const n=Number(m[2]);if(n<1||n>12)return null;const year=m[1]||String(Number(release.slice(0,4))-(n>Number(release.slice(5,7))?1:0));const period=year+"-"+String(n).padStart(2,"0");return period<=release.slice(0,7)?period:null;}
export function parseStatsArticle(link,html){
  const t=compact(htmlText(html)),{kind,release,source,title}=link;
  if(kind==="gdp"){
    const q=title.match(/(\d{4})年([一二三四])季度/);if(!q)return null;
    const row=htmlText(html).match(/\bGDP\s+([\d,]+)\s+([\d,]+)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/);
    if(!row||!sane(Number(row[3]),-30,30))return null;
    return {period:q[1]+"-Q"+({一:1,二:2,三:3,四:4}[q[2]]),release,source,value:Number(row[3]),ytd:Number(row[4])};
  }
  const period=periodFor(title,release);if(!period)return null;
  const month=Number(period.slice(5)), m=`(?<![\\d—–-])${month}月份?`, any="[^。；;]{0,100}?", base={period,release,source};
  let out=null, required=[];
  if(kind==="activity"){
    const monthly=m+any;
    out={...base,industry:rate(t,monthly+"(?:全国)?规模以上工业增加值"),highTech:rate(t,"高技术制造业增加值"),retail:rate(t,monthly+"社会消费品零售总额"+any),exports:rate(t,monthly+"货物进出口总额"+any+"(?:增长|上涨|下降)[0-9.]+%其中(?:出口|出口额)"+any),trade:rate(t,monthly+"货物进出口总额"+any),investment:rate(t,`1[—–-]${month}月份?全国固定资产投资(?:（[^）]*）|\\([^)]*\\))?`+any),property:rate(t,"房地产开发投资"),unemployment:level(t,monthly+"全国城镇调查失业率为")};
    // The trade paragraph can end its first sentence before the export breakdown.
    if(out.exports===null){const block=t.match(new RegExp(monthly+"货物进出口总额[^。]{0,90}。[^。]{0,60}"));if(block)out.exports=rate(block[0],"其中(?:出口额|出口)"+any);}
    required=["industry","highTech","retail","trade","exports","investment","property","unemployment"];
  }else if(kind==="pmi"){
    out={...base,value:level(t,m+any+"制造业采购经理指数(?:（PMI）|\\(PMI\\))为"),production:level(t,"生产指数为"),orders:level(t,"新订单指数为")};
    const d=t.match(/制造业采购经理指数(?:（PMI）|\(PMI\))为[\d.]+%比上月(上升|下降)([\d.]+)个百分点/);
    out.delta=d?sign(d[1],d[2]):null;
    required=["value","production","orders"];
  }else if(kind==="cpi"){
    out={...base,value:rate(t,m+any+"全国居民消费价格(?:（CPI）|\\(CPI\\))?同比"),mom:rate(t,m+any+"全国居民消费价格(?:（CPI）|\\(CPI\\))?环比")};required=["value","mom"];
  }else if(kind==="ppi"){
    out={...base,value:rate(t,m+any+"全国工业生产者出厂价格同比"),mom:rate(t,"全国工业生产者出厂价格同比(?:增长|上涨|下降)[\\d.]+%环比"),input:rate(t,"工业生产者购进价格同比"),fuel:rate(t,"燃料动力类价格")};required=["value","mom","input"];
  }else if(kind==="energy"){
    out={...base,coal:rate(t,m+any+"(?:规上工业)?原煤产量"+any),oil:rate(t,m+any+"(?:规上工业)?原油产量"+any),gas:rate(t,m+any+"(?:规上工业)?天然气产量"+any),power:rate(t,m+any+"(?:规上工业)?发电量"+any),wind:rate(t,"风电"),solar:rate(t,"太阳能发电")};required=["coal","oil","gas","power"];
  }
  if(!out||required.some(k=>!sane(out[k])))return null;
  if(kind==="pmi"&&[out.value,out.production,out.orders].some(v=>v<0||v>100))return null;
  if(kind==="activity"&&(out.unemployment<0||out.unemployment>30))return null;
  return out;
}
export function parseLpr(html,day){
  const t=htmlText(html),rows=[];
  for(const m of t.matchAll(/(20\d\d[-/]\d\d[-/]\d\d)\s+(\d+(?:\.\d+)?)\s*%?\s+(\d+(?:\.\d+)?)\s*%?/g)){
    const release=m[1].replaceAll("/","-"),one=Number(m[2]),five=Number(m[3]);if(validDay(release)&&release<=day&&one>0&&one<15&&five>0&&five<15)rows.push({release,one,five});
  }
  const sorted=[...new Map(rows.map(x=>[x.release,x])).values()].sort((a,b)=>b.release.localeCompare(a.release));if(!sorted.length)return null;
  return {...sorted[0],source:boc,official:macroSeed.lpr.official,previousOne:sorted[1]?.one??null,previousFive:sorted[1]?.five??null};
}
function fraction(s){const m=s.match(/^(\d+)(?:[ -](\d+)\/(\d+))?$/);return m?Number(m[1])+ (m[2]?Number(m[2])/Number(m[3]):0):Number(s);}
export function parseFed(html,source){const t=htmlText(html).replace(/¼/g,"-1/4").replace(/½/g,"-1/2").replace(/¾/g,"-3/4");const m=t.match(/target range for the federal funds rate[^.]{0,160}?\b(?:at|to|of)\s+(\d+(?:\.\d+|[- ]\d+\/\d+)?)\s+(?:to|and)\s+(\d+(?:\.\d+|[- ]\d+\/\d+)?)\s*percent/i);if(!m)return null;const lower=fraction(m[1]),upper=fraction(m[2]),release=releaseFrom(source);if(!validDay(release)||!sane(lower,0,20)||!sane(upper,lower,20))return null;const action=t.match(/decided to (raise|lower|maintain) (?:the )?target range/i)?.[1];return {release,source,lower,upper,direction:action==="raise"?"加息":action==="lower"?"降息":action==="maintain"?"维持":"公布",delta:null};}
async function fetchText(url){const r=await fetch(url,{headers:{Accept:"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error("HTTP "+r.status);const t=await r.text();if(t.length>4_000_000||t.length<200)throw Error("invalid source response");return t;}
export function mergeRelease(prior,next){return next&&(!prior||next.release>prior.release||(next.release===prior.release&&(!prior.period||next.period>=prior.period)))&&(!prior?.period||next?.period>=prior.period)?next:prior;}
async function updateStats(prior,day){
  const raw=await fetchText(statsIndex),links=statsLinks(raw,day),out={},failed=[];
  if(!links.length)throw Error("未识别国家统计局发布列表");
  // Only newer releases require another fetch, and each record carries its observation period.
  const newer=groupNames.map(k=>links.find(l=>l.kind===k)).filter(l=>l&&l.release>(prior[l.kind]?.release||""));
  const results=await Promise.allSettled(newer.map(async l=>{const doc=await fetchText(l.source), data=parseStatsArticle(l,doc);if(!data)throw Error(l.kind+" 口径或字段未核实");return [l.kind,data];}));
  for(const [i,res] of results.entries())if(res.status==="fulfilled")out[res.value[0]]=res.value[1];else failed.push(newer[i].kind);
  return {out,failed};
}
async function updateFed(prior,day){const year=day.slice(0,4),list=`https://www.federalreserve.gov/newsevents/pressreleases/${year}-press-fomc.htm`,raw=await fetchText(list);const urls=[...raw.matchAll(/href\s*=\s*["']([^"']*monetary\d{8}a\.htm)["']/gi)].map(m=>new URL(m[1],list)).filter(u=>u.hostname==="www.federalreserve.gov"&&u.protocol==="https:"&&releaseFrom(u.href)<=day).map(u=>u.href).sort((a,b)=>releaseFrom(b).localeCompare(releaseFrom(a)));if(!urls.length){if(prior.release.slice(0,4)<year)return prior;throw Error("未识别FOMC声明列表");}const u=urls[0];if(releaseFrom(u)<=prior.release)return prior;const p=parseFed(await fetchText(u),u);if(!p)throw Error("利率区间未核实");return p;}
function fromCache(row){let parsed={};try{if(row?.payload)parsed=JSON.parse(row.payload);}catch{}const result={...macroSeed};for(const k of [...groupNames,"lpr","fed"])result[k]=mergeRelease(macroSeed[k],parsed[k]);return result;}
const read=db=>db.prepare("SELECT payload,attempted_at,status,checks FROM macro_snapshot WHERE id=1").first();
function response(row,snapshot){return {snapshot,status:row?.status||"seed",checkedAt:row?.attempted_at?new Date(row.attempted_at).toISOString():macroSeed.verifiedAt,checks:row?.checks?JSON.parse(row.checks):{stats:"初始核实快照",lpr:"初始核实快照",fed:"初始核实快照"}};}
export async function loadMacro(db,now=new Date()){
  const time=now.getTime(),day=todayOf(now);let snapshot=macroSeed;
  try{
    let row=await read(db);snapshot=fromCache(row);
    if(row?.attempted_at&&time-row.attempted_at<90*MINUTE)return response(row,snapshot);
    const lease=await db.prepare("INSERT INTO macro_snapshot (id,attempted_at,status) VALUES (1,?,'checking') ON CONFLICT(id) DO UPDATE SET attempted_at=excluded.attempted_at,status='checking' WHERE macro_snapshot.attempted_at <= ?").bind(time,time-90*MINUTE).run();
    if(!lease.meta.changes){row=await read(db);return response(row,fromCache(row));}
    const checks={}, results=await Promise.allSettled([updateStats(snapshot,day),fetchText(boc).then(x=>{const y=parseLpr(x,day);if(!y)throw Error("LPR记录未核实");if(y.release<snapshot.lpr.release)throw Error("来源尚未追上已核实日期");return y;}),updateFed(snapshot.fed,day)]);
    const [stats,lpr,fed]=results;
    if(stats.status==="fulfilled"){
      for(const [k,v] of Object.entries(stats.value.out))snapshot[k]=mergeRelease(snapshot[k],v);
      checks.stats=stats.value.failed.length?"部分新发布未通过校验："+stats.value.failed.join("、"):"已检查官方发布目录";
    }else{checks.stats="官方发布目录暂不可用";console.warn("Macro stats:",stats.reason?.message);}
    for(const [k,r] of [["lpr",lpr],["fed",fed]]){if(r.status==="fulfilled"){snapshot[k]=mergeRelease(snapshot[k],r.value);checks[k]="已核对来源";}else{checks[k]="来源暂未核实新数据";console.warn("Macro "+k+":",r.reason?.message);}}
    const status=stats.status==="fulfilled"&&!stats.value.failed.length&&lpr.status==="fulfilled"&&fed.status==="fulfilled"?"checked":"partial";
    await db.prepare("UPDATE macro_snapshot SET payload=?,status=?,checks=? WHERE id=1 AND attempted_at=?").bind(JSON.stringify(snapshot),status,JSON.stringify(checks),time).run();
    row=await read(db);return response(row,fromCache(row));
  }catch(e){console.warn("Macro cache:",e.message);return {snapshot,status:"unavailable",checkedAt:macroSeed.verifiedAt,checks:{stats:"暂不可用",lpr:"暂不可用",fed:"暂不可用"}};}
}
