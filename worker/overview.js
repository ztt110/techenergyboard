import {latestEligibleDate} from "./snapshot.js";
import {verifiedRows,verifiedAt,verifiedDistribution} from "./verified-overview.js";

export const industryNames = ["农林牧渔","基础化工","钢铁","有色金属","电子","汽车","家用电器","电力设备","机械设备","国防军工","计算机","通信","食品饮料","纺织服饰","轻工制造","医药生物","美容护理","公用事业","交通运输","房地产","商贸零售","社会服务","银行","非银金融","综合","建筑材料","建筑装饰","传媒","煤炭","石油石化","环保"];
const required = new Set(industryNames);
const fmt = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const retryMs = 20*60*1000;
export function shouldReplaceOverview(previous, next) {
  if(!next)return false;
  if(!previous)return true;
  if(previous.complete&&!next.complete)return false;
  return next.date>previous.date||(next.date===previous.date&&(next.complete||(next.industryCount>=previous.industryCount&&!previous.complete)));
}
const src = "https://quote.eastmoney.com/center/list.html";
const distSrc = "https://ashareapi.com/docs/endpoints/changedist/";
function stamp(value) {
  const n=Number(value);
  if (!Number.isFinite(n)||n<1000000000) return null;
  const d=new Date(n>1e12?n:n*1000);
  if (!Number.isFinite(d.getTime()))return null;
  const f=Object.fromEntries(fmt.formatToParts(d).map(({type,value})=>[type,value]));
  return {date:f.year+"-"+f.month+"-"+f.day,minute:Number(f.hour)*60+Number(f.minute),iso:d.toISOString()};
}
function num(v) { return v!==null&&v!==undefined&&v!==""&&v!=="-"&&Number.isFinite(Number(v)) ? Number(v):null; }
function count(v){const n=num(v);return Number.isInteger(n)&&n>=0?n:null;}
export function normalizeIndustries(rows, target) {
  const dateMap=new Map();
  for(const r of rows) {
    const name=String(r?.f14||"").trim(), code=String(r?.f12||"");
    const ts=stamp(r?.f124), change=num(r?.f3), amount=num(r?.f6), up=count(r?.f104),down=count(r?.f105),flat=count(r?.f106);
    if(!required.has(name)||!/^BK\d+$/.test(code)||!ts||ts.date>target||ts.minute<900||change===null||Math.abs(change)>30)continue;
    const values=dateMap.get(ts.date)||new Map();
    if(values.has(name)&&values.get(name).code!==code){values.delete(name);continue;}
    values.set(name,{name,code,change,amount:amount!==null&&amount>=0?amount:null,up,down,flat,source:"https://quote.eastmoney.com/bk/90."+code+".html",updatedAt:ts.iso});
    dateMap.set(ts.date,values);
  }
  const date=[...dateMap.keys()].sort().at(-1)||null;
  const industries=date?[...dateMap.get(date).values()].sort((a,b)=>b.change-a.change):[];
  return {date,industries,complete:industries.length===industryNames.length};
}

function aggregateIndustries(industries) {
  if(industries.length!==industryNames.length || industries.some(x=>x.up===null||x.down===null||x.flat===null))return null;
  const up=industries.reduce((a,x)=>a+x.up,0),down=industries.reduce((a,x)=>a+x.down,0),flat=industries.reduce((a,x)=>a+x.flat,0);
  if(up+down+flat<4500||up+down+flat>7500)return null;
  const amount=industries.every(x=>Number.isFinite(x.amount)&&x.amount>=0)?industries.reduce((a,x)=>a+x.amount,0):null;
  return {up,down,flat,total:up+down+flat,amount,scope:"东方财富沪深京一级行业分类股票汇总（31类）",source:src};
}
async function requestIndustryPage(pn,pz=100,fs="m:90+t:2+f:!50") {
  const url=new URL("https://push2delay.eastmoney.com/api/qt/clist/get");
  const params={pn:String(pn),pz:String(pz),po:"1",np:"1",fltt:"2",invt:"2",fid:"f3",fs,fields:"f3,f6,f12,f14,f104,f105,f106,f124",ut:"bd1d9ddb04089700cf9c27f6f7426281"};
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const res=await fetch(url,{headers:{Accept:"application/json",Referer:"https://quote.eastmoney.com/"},signal:AbortSignal.timeout(7500)});
  if(!res.ok)throw Error("industry HTTP "+res.status);
  const doc=await res.json();
  const raw=doc?.data?.diff, rows=Array.isArray(raw)?raw:raw&&typeof raw==="object"?Object.values(raw):[];
  if(doc?.rc!==0||!rows.length)throw Error("industry list empty");
  return {rows,total:Number(doc.data.total)};
}
async function fetchIndustryBatch(target) {
  // The 31 exact first-level codes were verified against all five pages.
  // Request them together; this avoids relying on the slow paginated ranking.
  const url=new URL("https://push2delay.eastmoney.com/api/qt/ulist.np/get");
  const fields={fltt:"2",invt:"2",fields:"f3,f6,f12,f14,f104,f105,f106,f124",secids:verifiedRows.map(r=>"90."+r.f12).join(",")};
  for(const [k,v] of Object.entries(fields))url.searchParams.set(k,v);
  const response=await fetch(url,{headers:{Accept:"application/json",Referer:"https://quote.eastmoney.com/"},signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error("industry batch HTTP "+response.status);
  const doc=await response.json();
  const raw=doc?.data?.diff;
  const rows=Array.isArray(raw)?raw:raw&&typeof raw==="object"?Object.values(raw):[];
  if(doc?.rc!==0||!rows.length)throw Error("industry batch empty");
  return normalizeIndustries(rows,target);
}
async function fetchIndustries(target) {
  try {
    const direct=await fetchIndustryBatch(target);
    if(direct.complete)return direct;
  }catch(e){console.warn("Industry batch unavailable",e.message);}
  const first=await requestIndustryPage(1), rows=[...first.rows];
  // Public endpoint reports several industry levels. Traverse each page once to
  // select all 31 mutually exclusive first-level industries, not just leaders.
  const pages=Number.isFinite(first.total)?Math.min(7,Math.ceil(first.total/100)):1;
  for(let page=2;page<=pages;page+=2) {
    const batch=await Promise.allSettled([requestIndustryPage(page),...(page+1<=pages?[requestIndustryPage(page+1)]:[])]);
    for(const result of batch)if(result.status==="fulfilled")rows.push(...result.value.rows);
    else console.warn("Market industry pagination:",result.reason?.message||"unavailable");
  }
  return normalizeIndustries(rows,target);
}
const regions=new Set(["北京板块","上海板块","陕西板块","浙江板块","吉林板块","西藏板块","广东板块","江苏板块","福建板块","天津板块","四川板块","黑龙江","江西板块","贵州板块","山东板块","辽宁板块","安徽板块","湖南板块","湖北板块","广西板块","新疆板块","河北板块","宁夏板块","河南板块","重庆板块","云南板块","山西板块","甘肃板块","内蒙古","海南板块","青海板块"]);
async function fetchRegionBreadth(target) {
  const {rows}=await requestIndustryPage(1,100,"m:90+t:1+f:!50");
  const groups=new Map();
  for(const r of rows) {
    const ts=stamp(r.f124),name=String(r.f14||"");
    const up=count(r.f104),down=count(r.f105),flat=count(r.f106),amount=num(r.f6);
    if(!regions.has(name)||!ts||ts.date>target||ts.minute<900||[up,down,flat,amount].some(x=>x===null)||amount<0)continue;
    const values=groups.get(ts.date)||new Map();
    values.set(name,{up,down,flat,amount});groups.set(ts.date,values);
  }
  const date=[...groups.keys()].sort().at(-1),values=groups.get(date);
  if(values?.size!==regions.size)return null;
  const list=[...values.values()],sum=key=>list.reduce((a,x)=>a+x[key],0);
  const up=sum("up"),down=sum("down"),flat=sum("flat");
  if(up+down+flat<4500||up+down+flat>7500)return null;
  return {date,up,down,flat,total:up+down+flat,amount:sum("amount"),scope:"东方财富沪深京31地区板块分类股票汇总（行业分类数据暂不齐）",source:src};
}
function parseAmount(text) {
  // Documented field is presented as Markdown (e.g. 两市成交额：13598.87亿（较上日 +132.44亿）).
  const match=String(text||"").match(/(?:两市|沪深|全市场)成交额[：:\s]*([\d,.]+)\s*(万亿|亿)(?:元)?(?:[（(]\s*较上日\s*([+＋\-−－]?[\d,.]+)\s*(万亿|亿))?/);
  if(!match)return {amount:null,delta:null};
  const amount=Number(match[1].replaceAll(",",""))*(match[2]==="万亿"?1e12:1e8);
  const delta=match[3]?Number(match[3].replaceAll(",","").replace(/[＋]/g,"+").replace(/[−－]/g,"-"))*(match[4]==="万亿"?1e12:1e8):null;
  return {amount:Number.isFinite(amount)&&amount>0?amount:null,delta:Number.isFinite(delta)?delta:null};
}

export function parseDistribution(doc,{target,now,industry}) {
  if(!doc?.ok||doc.stale||doc.degraded||!Array.isArray(doc.structured))return null;
  const row=doc.structured.find(r=>r&&r["上涨"]!==undefined&&r["下跌"]!==undefined);
  if(!row)return null;
  const parse=v=>count(typeof v==="string"?v.replaceAll(",",""):v);
  const up=parse(row["上涨"]),down=parse(row["下跌"]),flat=parse(row["平盘"]),suspended=parse(row["停牌"]),limitUp=parse(row["涨停"]),limitDown=parse(row["跌停"]);
  if(up===null||down===null||flat===null||up+down+flat<4500||up+down+flat>7500)return null;
  const declared=String(row["数据日期"]||row["日期"]||doc.date||"").slice(0,10);
  const {amount,delta}=parseAmount(doc.data);
  const fetched=stamp(now.getTime());
  const aggregate=industry?.date===target?aggregateIndustries(industry.industries):null;
  // The documented current-period endpoint has no date in some responses.
  // Never attach an undated response to a past date; only same-day post-close,
  // corroborated by dated full industry counts, may supplement the overview.
  const comparable=aggregate&&Math.abs(aggregate.up-up)<=Math.max(30,aggregate.total*.025)
    && Math.abs(aggregate.down-down)<=Math.max(30,aggregate.total*.025);
  const dated=declared===target;
  const paired=!declared&&fetched?.date===target&&fetched.minute>=1005&&comparable;
  if(!dated&&!paired)return null;
  return {date:target,up,down,flat,suspended,limitUp,limitDown,total:up+down+flat,amount,delta,source:distSrc,
    scope:"涨跌分布接口标注的沪深A股",dateVerified:dated,dateNote:dated?"接口明确标注交易日期":"当期接口未单列交易日期；收盘后取得并与同日完整行业涨跌统计交叉核对"};
}
async function fetchDistribution() {
  const r=await fetch("https://api.ashareapi.com/v1/changedist",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error("changedist HTTP "+r.status);
  return r.json();
}

export function assembleOverview(industry, distribution, target, now, prior=null,regionBreadth=null) {
  const date=[industry?.date,distribution?.date,regionBreadth?.date].filter(Boolean).sort().at(-1)||null;
  if(!date)return null;
  const industries=industry?.date===date?industry.industries:[];
  const aggregate=aggregateIndustries(industries);
  const breadth=aggregate?{...aggregate,date}:regionBreadth?.date===date?regionBreadth:distribution?.date===date&&distribution.dateVerified?distribution:null;
  const comparablePrior=prior?.date&&prior.date<date&&Number.isFinite(prior.breadth?.amount)&&prior.breadth.scope===breadth?.scope?{date:prior.date,amount:prior.breadth.amount}:prior?.previousAmount||null;
  return {date,updatedAt:now.toISOString(),checkedFor:target,industries,industryCount:industries.length,expectedIndustryCount:industryNames.length,industryComplete:industry?.date===date&&industry?.complete||false,
    breadth,distribution:distribution?.date===date?distribution:null,previousAmount:comparablePrior,source:src,provenance:"行情接口自动核对",complete:!!aggregate&&Number.isFinite(aggregate.amount)};
}
async function fetchOverview(target, now, prior) {
  // The paginated industry feed and aggregate distribution are independent.
  const [a,b]=await Promise.allSettled([fetchIndustries(target),fetchDistribution()]);
  if(a.status==="rejected")console.warn("Full industry overview:",a.reason?.message||"unavailable");
  if(b.status==="rejected")console.warn("Broad distribution:",b.reason?.message||"unavailable");
  const industry=a.status==="fulfilled"?a.value:null;
  const distribution=b.status==="fulfilled"?parseDistribution(b.value,{target,now,industry}):null;
  let regionBreadth=null;
  if(!industry?.complete)try{regionBreadth=await fetchRegionBreadth(target);}catch(e){console.warn("Region breadth fallback",e.message);}
  return assembleOverview(industry,distribution,target,now,prior,regionBreadth);
}
const read = db=>db.prepare("SELECT trade_date,payload,attempted_for,attempted_at,status FROM overview_snapshot WHERE id=1").first();
function seedSnapshot() {
  const industry=normalizeIndustries(verifiedRows,"2026-12-21");
  const now=new Date(verifiedAt);
  const distribution=parseDistribution(verifiedDistribution,{target:"2026-12-21",now,industry});
  const result=assembleOverview(industry,distribution,"2026-12-21",now,null);
  return {...result,provenance:"公开行情核对初始快照"};
}
const payload = row=>{
  const seed=seedSnapshot();
  if(!row?.payload)return seed;
  const saved=JSON.parse(row.payload);
  if(saved.date<seed.date || saved.date===seed.date&&!saved.complete)return seed;
  return saved;
};
function statusFor(row,target,snap){
  if(!snap)return row?.status==="updating"?"updating":"unavailable";
  if(snap.date<target)return "waiting";
  return snap.complete?"current":row?.status==="updating"?"updating":"partial";
}
export async function loadMarketOverview(db,now=new Date()) {
  const target=latestEligibleDate(now),time=now.getTime(),leaseKey=target+"|v3";
  let snapshot=seedSnapshot();
  try {
    let row=await read(db); snapshot=payload(row);
    if(row?.payload&&snapshot?.date===target&&snapshot.complete)return {snapshot,status:"current",checkedFor:target};
    const lease=await db.prepare("INSERT INTO overview_snapshot (id,attempted_for,attempted_at,attempts,status) VALUES (1,?,?,1,'updating') "+
      "ON CONFLICT(id) DO UPDATE SET attempted_for=excluded.attempted_for,attempted_at=excluded.attempted_at,status='updating',attempts=CASE WHEN overview_snapshot.attempted_for=excluded.attempted_for THEN overview_snapshot.attempts+1 ELSE 1 END "+
      "WHERE overview_snapshot.attempted_for<excluded.attempted_for OR (overview_snapshot.attempted_for=excluded.attempted_for AND overview_snapshot.attempted_at<=? AND overview_snapshot.attempts<3)").bind(leaseKey,time,time-retryMs).run();
    if(!lease.meta.changes){row=await read(db);snapshot=payload(row);return {snapshot,status:statusFor(row,target,snapshot),checkedFor:target};}
    const next=await fetchOverview(target,now,snapshot);
    if(shouldReplaceOverview(snapshot,next))snapshot=next;
    const status=snapshot?.date===target?(snapshot.complete?"current":"partial"):snapshot?"waiting":"unavailable";
    await db.prepare("UPDATE overview_snapshot SET trade_date=?,payload=?,status=? WHERE id=1 AND attempted_for=? AND attempted_at=?").bind(snapshot?.date||"",snapshot?JSON.stringify(snapshot):null,status,leaseKey,time).run();
    row=await read(db);snapshot=payload(row);
    return {snapshot,status:statusFor(row,target,snapshot),checkedFor:target};
  }catch(e){console.error("Market overview cache:",e.message);return {snapshot,status:"unavailable",checkedFor:target};}
}
