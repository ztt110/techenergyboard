import {newStocks} from "../web/market-data.js";
import {latestEligibleDate} from "./snapshot.js";

const calendarSource = "https://data.eastmoney.com/xg/xg/default.html";
const quoteSource = "https://ashareapi.com/docs/endpoints/quote/";
const datePart = value => /^\d{4}-\d{2}-\d{2}/.test(String(value ?? "")) ? String(value).slice(0,10) : null;
const number = value => value !== null && value !== "" && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
const daysBetween = (to, from) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const retryMs = 20 * 60 * 1000;
const maxWatch = 3;
const minAdvantage = 15;
const thematic = /半导体|芯片|集成电路|光模块|光通信|光器件|人工智能|算力|软件|信息技术|数据中心|电子|智能|自动化|机器人|工业控制|工业设备|精密制造|新能源|光伏|风电|储能|锂电|电池|电力|能源|油气|煤炭|水电|氢能/;
const shanghaiDay = now => new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
const initial = {
  checkedAt: null, checkedFor: null, closeDate: "2026-12-11",
  stocks: newStocks.map(s => ({...s, quoteDate: s.dates.at(-1), quoteOk:false, score:null, assessment:"历史观察案例，尚未完成本次评估"})),
  candidates: [], upcoming: [], changes: [], history: [],
  calendarOk: false, calendarDate: null, candidateCount: null, quoteOkCount: 0,
  result: "尚未执行新的筛选；保留原观察名单。"
};

function ticker(code) {
  if (/^(6)\d{5}$/.test(code)) return "sh"+code;
  if (/^[03]\d{5}$/.test(code)) return "sz"+code;
  if (/^(8\d|4\d|92)\d{4}$/.test(code)) return "bj"+code;
  return null;
}
function exchange(code) {
  return code.startsWith("688") ? "科创板" : code.startsWith("30") ? "创业板" : ticker(code)?.startsWith("bj") ? "北交所" : ticker(code)?.startsWith("sh") ? "沪市主板" : "深市主板";
}

export function parseCalendar(rows, today, previousCodes=[]) {
  const values = new Map();
  for (const row of rows) {
    const code = String(row.SECURITY_CODE ?? "");
    const name = String(row.SECURITY_NAME_ABBR || row.SECURITY_NAME || row.f14 || "").trim();
    if (!ticker(code) || !name) continue;
    const listed = datePart(row.LISTING_DATE);
    const apply = datePart(row.APPLY_DATE);
    const business = String(row.MAIN_BUSINESS ?? "").trim();
    const industry = String(row.INDUSTRY_NAME || row.INDUSTRY || row.CSRC_INDUSTRY_NAME || "").trim();
    const match = thematic.exec(industry + " " + business);
    const isRecent = listed && daysBetween(today,listed) >= 0 && daysBetween(today,listed) <= 30;
    const isUpcoming = (!listed || listed > today) && ((apply && Math.abs(daysBetween(today,apply)) <= 30) || (listed && daysBetween(listed,today) <= 30));
    if (!isRecent && !isUpcoming && !previousCodes.includes(code)) continue;
    values.set(code, {code,name,listed,apply,exchange:exchange(code),field:match?.[0] || industry || "行业待核实",
      business:business || null, industry:industry || null, thematic:!!match,
      issue:number(row.ISSUE_PRICE), issuePE:number(row.AFTER_ISSUE_PE ?? row.ISSUE_PE_RATIO),
      industryPE:number(row.INDUSTRY_PE), isRecent:!!isRecent,isUpcoming:!!isUpcoming});
  }
  return [...values.values()];
}

async function fetchCalendar(today, previousCodes) {
  const url = new URL("https://datacenter-web.eastmoney.com/api/data/v1/get");
  const params = {reportName:"RPTA_APP_IPOAPPLY", columns:"ALL", sortColumns:"APPLY_DATE,SECURITY_CODE",sortTypes:"-1,-1",pageSize:"100",pageNumber:"1",source:"WEB",client:"WEB"};
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  const response = await fetch(url,{headers:{Accept:"application/json",Referer:"https://data.eastmoney.com/"},signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw new Error("IPO calendar HTTP "+response.status);
  const doc = await response.json();
  if (doc.success === false || !Array.isArray(doc.result?.data) || !doc.result.data.length) throw new Error("IPO calendar missing records");
  const rows = doc.result.data;
  if (!rows.some(r => datePart(r.LISTING_DATE) || datePart(r.APPLY_DATE))) throw new Error("IPO calendar missing dates");
  // A stale or incomplete feed is not proof that no new IPO exists.
  const dates = rows.flatMap(r => [datePart(r.LISTING_DATE),datePart(r.APPLY_DATE)]).filter(d => d && d <= today);
  const recent = dates.sort().at(-1);
  if (!recent || daysBetween(today,recent)>21) throw new Error("IPO calendar appears stale");
  return parseCalendar(rows,today,previousCodes);
}

async function fetchAshareQuotes(codes, target) {
  const output = new Map();
  const batches = [];
  for (let i=0;i<codes.length;i+=5) batches.push(codes.slice(i,i+5));
  await Promise.all(batches.map(async group => {
    try {
      const url = new URL("https://api.ashareapi.com/v1/quote");
      url.searchParams.set("code",group.map(ticker).join(","));
      const response = await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw new Error("quote HTTP "+response.status);
      const doc = await response.json();
      if (!doc.ok || doc.stale || doc.degraded || !Array.isArray(doc.data)) throw new Error("invalid quote response");
      for (const code of group) {
        const points = new Map();
        for (const rec of doc.data) {
          const close = number(rec.last), date = datePart(rec.date);
          if (rec.symbol === ticker(code) && date && date <= target && close) points.set(date,close);
        }
        if(points.size) output.set(code,points);
      }
    } catch (e) { console.warn("IPO quote batch:",e.message); }
  }));
  return output;
}
// Eastmoney has an independent raw daily-bar feed. Preserve actual trading dates,
// validate security identity, and never turn incomplete quotes into new closes.
export function parseEastmoneyQuotes(doc, code, target) {
  const values=new Map();
  if (String(doc?.data?.code) !== code || !Array.isArray(doc?.data?.klines)) return values;
  for(const entry of doc.data.klines) {
    const [day,,value]=String(entry).split(",");
    const date=datePart(day), close=number(value);
    if(date && date<=target && close)values.set(date,close);
  }
  return values;
}
async function fetchQuotes(codes,target,closeDate) {
  const output=new Map();
  // Bound requests and avoid hammering the upstream: only fetch at most 5 per batch.
  for(let i=0;i<codes.length;i+=5) {
    await Promise.all(codes.slice(i,i+5).map(async code=>{
      try {
        const url=new URL("https://push2his.eastmoney.com/api/qt/stock/kline/get");
        const params={secid:(ticker(code).startsWith("sh")?"1.":"0.")+code,klt:"101",fqt:"0",lmt:"80",beg:"0",end:target.replaceAll("-",""),
          fields1:"f1,f2,f3,f4,f5,f6",fields2:"f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61",ut:"7eea3edcaed734bea9cbfc24409ed989"};
        for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
        const response=await fetch(url,{headers:{Accept:"application/json",Referer:"https://quote.eastmoney.com/"},signal:AbortSignal.timeout(6000)});
        if(!response.ok)throw Error("HTTP "+response.status);
        const points=parseEastmoneyQuotes(await response.json(),code,target);
        if(points.size){points.source="东方财富日线";output.set(code,points);}
      } catch(e){console.warn("IPO Eastmoney quote:",code,e.message);}
    }));
  }
  const missing=codes.filter(code=>!output.get(code)?.has(closeDate));
  if(missing.length) {
    const secondary=await fetchAshareQuotes(missing,target);
    for(const [code,points] of secondary) if(points.size) {
      const current=output.get(code);
      if(!current || points.has(closeDate)) {points.source="A股数据API";output.set(code,points);}
    }
  }
  return output;
}
function mergeQuotes(stock, points, target, closeDate) {
  const series = new Map((stock.dates || []).map((date,i)=>[date,stock.values[i]]).filter(([date,val])=>date&&number(val)));
  for (const [date,close] of points || []) if(date >= stock.listed && date <= target) series.set(date,close);
  const dates = [...series.keys()].sort();
  const quoteDate = dates.at(-1) || null;
  return {...stock, dates, values:dates.map(d=>series.get(d)), quoteDate,quoteSource:points?.source||stock.quoteSource||"历史案例",
    quoteOk:!!points?.has(closeDate) && quoteDate >= closeDate && closeDate >= stock.listed};
}
export function scoreStock(stock, today) {
  const {issue,issuePE,industryPE,values,listed,quoteOk} = stock;
  if (!stock.thematic || !stock.businessVerified || !quoteOk || !issue || !issuePE || !industryPE || values.length < 5 || !listed) {
    return {score:null, relativePE:null, assessment:"待核实：需要主营业务、发行估值、同行估值及至少 5 个有效收盘日"};
  }
  // Estimate using IPO valuation and issue-period earnings; not live P/E.
  const ratio = issuePE * values.at(-1) / issue / industryPE;
  if (!Number.isFinite(ratio) || ratio <= 0) return {score:null,relativePE:null,assessment:"估值数据异常，暂不参与替换"};
  const age = Math.max(0,daysBetween(today,listed));
  const recent = Math.max(0, 30 - age) / 30;
  // This is a conservative research-priority heuristic, not a return forecast.
  const valuePoints = Math.max(0, Math.min(60, 60 - 25 * Math.log2(Math.max(1,ratio))));
  const score = Math.round(25 + 15*recent + valuePoints);
  return {score,relativePE:Math.round(ratio*100)/100,assessment:"观察优先级 "+score+"/100；行业相关，估值约为发行时同行的 "+ratio.toFixed(2)+" 倍（按发行盈利口径试算）"};
}
function sourceRows(stock) {
  const base = stock.sources || [];
  const entries = [...base,["东方财富新股档案", "https://data.eastmoney.com/xg/xg/detail/"+stock.code+".html"],["新股日历",calendarSource],["收盘报价接口",quoteSource],["东方财富个股行情","https://quote.eastmoney.com/"+ticker(stock.code)+".html"]];
  return entries.filter((entry,i)=>entries.findIndex(e=>e[1]===entry[1])===i);
}
function enrich(previous, row, points, target, closeDate, today) {
  let s = previous ? {...previous} : {code:row.code,name:row.name,exchange:row.exchange,listed:row.listed,field:row.field,dates:[],values:[]};
  if (row) {
    // Preserve original disclosure narrative and issue price; use calendar for comparable data.
    Object.assign(s,{thematic:row.thematic || !!previous, issue:row.issue || s.issue, issuePE:row.issuePE,industryPE:row.industryPE,
      business:s.business || row.business, businessVerified:!!row.business || (!!previous && !!previous.sources?.length && previous.businessVerified !== false), field:s.field || row.field});
  }
  if (!s.business) { s.business = "主营业务未取得，等待上市公告或招股书。"; s.businessVerified=false; }
  s.sources = sourceRows(s);
  s = mergeQuotes(s,points,target,closeDate);
  return {...s,...scoreStock(s,today)};
}

export function evaluate(previous, rows, quotes, {today,target,closeDate,now,calendarOk}) {
  const prior = previous.stocks || initial.stocks;
  const byCode = new Map(rows.map(r=>[r.code,r]));
  let stocks = prior.map(s=>enrich(s,byCode.get(s.code),quotes.get(s.code),target,closeDate,today));
  const candidateRows = rows.filter(r=>r.isRecent && (r.thematic || (!r.business && !r.industry)) && !prior.some(s=>s.code===r.code));
  const candidates = candidateRows.map(row=>enrich(null,row,quotes.get(row.code),target,closeDate,today)).sort((a,b)=>(b.score??-1)-(a.score??-1)||b.listed.localeCompare(a.listed));
  const eligible = candidates.filter(s=>s.score!==null && s.score>=65 && s.relativePE<=2.5);
  const comparable = stocks.every(s=>s.score!==null && s.quoteOk);
  const best = eligible[0];
  const weakest = [...stocks].sort((a,b)=>(a.score??Infinity)-(b.score??Infinity))[0];
  const changes = [];
  if(calendarOk && closeDate>=target && best && stocks.length < maxWatch) {
    stocks.push(best);
    changes.push({date:today,type:"新增",name:best.name,reason:"已满足观察筛选条件，且名单尚有空位。"});
  } else if(calendarOk && closeDate>=target && best && comparable && weakest && best.score >= weakest.score + minAdvantage && !previous.changes?.some(c=>c.date===today)) {
    stocks = stocks.map(s=>s.code===weakest.code?best:s);
    changes.push({date:today,type:"替换",name:best.name,removed:weakest.name,reason:"新候选 "+best.score+" 分，原案例 "+weakest.score+" 分，差值达到 "+minAdvantage+" 分；资料齐备且通过估值风险门槛。"});
  }
  const quoteOkCount = stocks.filter(s=>s.quoteOk).length;
  let result;
  if(!calendarOk) result="新股日历暂不可用，无法完成候选比较；保留原名单。已有案例的可用收盘报价独立更新。";
  else if(changes.length) result=changes.map(c=>c.type+"："+c.name+(c.removed?"，替换 "+c.removed:"")+"。"+c.reason).join(" ");
  else if(!comparable) result="已检查新股日历；现有案例的估值或收盘数据不齐，暂不能公平比较，保留原名单。";
  else if(!best) result="已检查新股日历；暂无资料齐备且达到观察门槛的新候选，继续保留原名单。";
  else result="已检查 "+candidateRows.length+" 只相关新候选；未达到明显优于现有案例的替换门槛，保留原名单。";
  const history = [...(previous.history||[]), ...changes].slice(-30);
  const upcoming = rows.filter(r=>r.isUpcoming && (r.thematic || (!r.business && !r.industry))).map(r=>({name:r.name,code:r.code,field:r.field,listed:r.listed,apply:r.apply,business:r.business})).sort((a,b)=>(a.apply||a.listed||"").localeCompare(b.apply||b.listed||""));
  return {checkedAt:now.toISOString(),checkedFor:today,closeDate,stocks,candidates:calendarOk?candidates.filter(c=>!stocks.some(s=>s.code===c.code)).map(({code,name,listed,field,score,assessment,quoteDate,relativePE})=>({code,name,listed,field,score,assessment,quoteDate,relativePE})):previous.candidates||[],
    upcoming:calendarOk?upcoming:previous.upcoming||[],changes:changes.length?changes:(previous.changes||[]).filter(c=>c.date===today),history,
    calendarOk,calendarDate:calendarOk?today:previous.calendarDate||null,candidateCount:calendarOk?candidateRows.length:null,quoteOkCount,result};
}

async function readRow(db) { return db.prepare("SELECT * FROM ipo_snapshot WHERE id = 1").first(); }
function readPayload(row) { return row?.payload ? JSON.parse(row.payload) : initial; }

export async function loadIpo(db, now=new Date(), marketDate=latestEligibleDate(now)) {
  const today=shanghaiDay(now), target=latestEligibleDate(now), stamp=now.getTime();
  const closeDate=marketDate <= target?marketDate:target;
  let data=initial;
  try {
    let row=await readRow(db); data=readPayload(row);
    // Re-check at the first new trading close, even if a morning check already ran.
    const key=today+"|"+target+"|v2";
    if(row?.status==="current" && row.attempted_for===key && data.closeDate>=closeDate) return {snapshot:data,status:"current"};
    const lease=await db.prepare("INSERT INTO ipo_snapshot (id,attempted_for,attempted_at,attempts,status) VALUES (1,?,?,1,'updating') "+
      "ON CONFLICT(id) DO UPDATE SET attempted_for=excluded.attempted_for,attempted_at=excluded.attempted_at,status='updating',attempts=CASE WHEN ipo_snapshot.attempted_for=excluded.attempted_for THEN ipo_snapshot.attempts+1 ELSE 1 END "+
      "WHERE ipo_snapshot.attempted_for<excluded.attempted_for OR (ipo_snapshot.attempted_for=excluded.attempted_for AND ipo_snapshot.attempted_at<=? AND ipo_snapshot.attempts<3)").bind(key,stamp,stamp-retryMs).run();
    if(!lease.meta.changes) { row=await readRow(db); return {snapshot:readPayload(row),status:row?.status||"waiting"}; }
    let rows=[], calendarOk=false;
    try { rows=await fetchCalendar(today,data.stocks.map(s=>s.code)); calendarOk=true; } catch(e) { console.warn("IPO calendar:",e.message); }
    const selected=[...new Set([...data.stocks.map(s=>s.code),...rows.filter(r=>r.isRecent&&r.thematic).map(r=>r.code)])].slice(0,30);
    const quotes=await fetchQuotes(selected,target,closeDate);
    const next=evaluate(data,rows,quotes,{today,target,closeDate,now,calendarOk});
    const status=calendarOk && next.quoteOkCount===next.stocks.length && closeDate >= target ? "current" : "partial";
    await db.prepare("UPDATE ipo_snapshot SET payload=?,status=? WHERE id=1 AND attempted_for=? AND attempted_at=?").bind(JSON.stringify(next),status,key,stamp).run();
    row=await readRow(db);
    return {snapshot:readPayload(row),status:row?.status||status};
  } catch(e) { console.error("IPO cache unavailable:",e.message); return {snapshot:data,status:"unavailable"}; }
}
