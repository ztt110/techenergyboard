import {newStocks} from "./market-data.js";
import {changeBetween, createChart, element, markDirection, pct, price, renderSources, shortDate, sourceLink} from "./view.js";
const initial = JSON.parse(document.getElementById("ipo-snapshot")?.textContent || "null") || {
  status:"unavailable",snapshot:{stocks:newStocks,candidates:[],upcoming:[],history:[],result:"暂未完成评估；保留原名单。",checkedFor:null,checkedAt:null}
};
let snapshot=initial.snapshot, stocks=snapshot.stocks;
const caseList=document.getElementById("case-list");
const detail=document.querySelector(".ipo-detail");
const chart=createChart(document.getElementById("ipo-chart"));
const periods=document.getElementById("ipo-periods");
const periodButtons=Array.from(periods.querySelectorAll("button"));
const sources=document.getElementById("ipo-sources");
let active=stocks[0], range="all", checking=false;
const fmtPrice=v=>Number.isFinite(v)?price(v)+" 元":"暂无";
const change=(v,p)=>Number.isFinite(v)&&Number.isFinite(p)&&p>0?changeBetween(v,p):null;
const fmtChange=v=>Number.isFinite(v)?pct(v):"暂无";
const formatDate=d=>d?d.slice(0,10):"暂无";
const text=(id,value,className)=>{const field=document.getElementById(id);field.textContent=value;if(className!==undefined)field.className=className;};
function listedDay(date) {
  if(!date)return "日期待核实";
  const [year,month,day]=date.split("-");
  return year+" 年 "+Number(month)+" 月 "+Number(day)+" 日";
}
function fromLocation() {
  const code=new URLSearchParams(location.search).get("stock");
  return stocks.find(stock=>stock.code===code)??stocks[0];
}
function renderList(items,id,empty,render) {
  const parent=document.getElementById(id);
  parent.replaceChildren();
  if(!items?.length) {parent.append(element("p",empty,"subtle"));return;}
  for(const item of items) parent.append(render(item));
}
function candidateRow(stock,desc) {
  const node=element("div","","candidate-row");
  const href="https://data.eastmoney.com/xg/xg/detail/"+stock.code+".html";
  node.append(sourceLink(stock.name+"（"+stock.code+"）",href),element("p",desc,"subtle"));
  return node;
}
function renderEvaluation(status) {
  text("ipo-check-date",snapshot.checkedFor ? listedDay(snapshot.checkedFor)+" 评估" : "尚未完成新评估");
  const label={current:"新股资料与收盘价已检查",partial:"部分资料暂缺 · 保留原数据",waiting:"等待新数据",unavailable:"评估接口暂不可用",updating:"正在检查 · 显示最近结果"}[status]||"等待更新";
  text("ipo-check-status",label);
  const updated=snapshot.checkedAt?new Date(snapshot.checkedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"暂无";
  text("ipo-coverage","最近评估： "+updated+"（北京时间） · 新股日历："+(snapshot.calendarOk?"已检查":"未核实")+" · 观察名单行情已核对 "+(snapshot.quoteOkCount??0)+"/"+stocks.length+" 只");
  const changed=(snapshot.changes||[]).length>0;
  text("ipo-decision",changed?"有名单变化":snapshot.calendarOk?"保留原名单":"保留 · 待核实","status-tag"+(changed?" changed":""));
  text("ipo-result",snapshot.result||"尚未评估，保留原名单。");
  const cNote=snapshot.calendarOk?"暂无满足行业条件的近期候选。":"新股日历未核实，不代表没有新股。";
  renderList(snapshot.candidates,"ipo-candidates",cNote,s=>candidateRow(s,formatDate(s.listed)+" 上市 · "+s.field+" · "+s.assessment));
  renderList(snapshot.upcoming,"ipo-upcoming",snapshot.calendarOk?"暂未找到相关待上市候选。":"暂未取得最新申购信息。",s=>candidateRow(s,s.listed ? "计划上市 "+s.listed+" · "+s.field : "申购 "+formatDate(s.apply)+" · "+s.field+" · 上市时间待公布"));
  renderList([...(snapshot.history||[])].reverse(),"ipo-history","尚无自动新增或替换记录。",c=>element("p",c.date+" · "+c.type+" "+c.name+(c.removed?"（移出 "+c.removed+"）":"")+"： "+c.reason,"candidate-row"));
}
function renderCards() {
  caseList.replaceChildren();
  for(const stock of [...stocks].sort((a,b)=>b.listed.localeCompare(a.listed))){
    const link=element("a","","case-card");link.href="?stock="+stock.code;link.dataset.code=stock.code;
    const daily=change(stock.values.at(-1),stock.values.at(-2));
    const quote=element("span","","case-quote");
    quote.append(element("strong",fmtPrice(stock.values.at(-1))),element("span",fmtChange(daily),markDirection(daily)));
    link.append(element("span",stock.name,"case-name"),element("span",stock.code+" · "+stock.exchange+" · "+shortDate(stock.listed)+" 上市","case-meta"),
      element("span",stock.field+" · "+(stock.score==null?"待完整评估":stock.score+" 分"),"case-meta"),
      element("span","行情 "+formatDate(stock.quoteDate||stock.dates.at(-1))+(stock.quoteOk?"":" · 最近可用"),"case-meta"),quote);
    caseList.append(link);
  }
}
function renderChart() {
  if(!active)return;
  const begin=range==="all"?0:Math.max(0,active.dates.length-5);
  const dates=active.dates.slice(begin);
  const chartName=range==="all"?"上市以来走势":"近 5 个交易日走势";
  text("ipo-chart-title",chartName);
  text("ipo-range",dates.length?"每日收盘价（元） · "+shortDate(dates[0])+" 至 "+shortDate(dates.at(-1))+" · "+dates.length+" 个有效交易日":"暂无已核实收盘价");
  periods.hidden=active.dates.length<=5;
  for(const button of periodButtons)button.setAttribute("aria-pressed",String(button.dataset.period===range));
  chart.set({name:active.name+" "+chartName,unit:"元",dates,series:[{name:active.name,values:active.values.slice(begin)}]});
}
function render(stock) {
  if(!stock)return;
  active=stock;range="all";
  for(const link of caseList.querySelectorAll("[data-code]"))link.setAttribute("aria-current",String(link.dataset.code===stock.code));
  const latest=stock.values.at(-1), daily=change(latest,stock.values.at(-2)), since=change(latest,stock.values[0]), premium=change(latest,stock.issue), recent=change(latest,stock.values.slice(-5)[0]);
  text("ipo-name",stock.name);
  text("ipo-meta",stock.code+" · "+stock.exchange+" · "+listedDay(stock.listed)+" 上市");
  text("ipo-quote-date","收盘价 · "+formatDate(stock.quoteDate||stock.dates.at(-1))+(stock.quoteOk?"":"（未核实为最新）")+(stock.quoteSource?" · "+stock.quoteSource:""));
  text("ipo-close",fmtPrice(latest));text("ipo-change",fmtChange(daily),markDirection(daily));
  text("ipo-issue",fmtPrice(stock.issue));text("ipo-debut",fmtPrice(stock.dates[0]===stock.listed?stock.values[0]:null));text("ipo-since",stock.dates[0]===stock.listed?fmtChange(since):"暂无",markDirection(since));
  text("ipo-business",stock.business||"主营业务资料待核实。");
  const lastDate=stock.quoteDate||stock.dates.at(-1);
  text("ipo-trend",lastDate?formatDate(lastDate)+" 最新可用收盘价 "+fmtPrice(latest)+"，相邻收盘变动 "+fmtChange(daily)+"；最近 "+Math.min(5,stock.values.length)+" 个已记录交易日相对首日 "+fmtChange(recent)+"。"+(stock.quoteOk?"":" 当前行情未核实为最新。"):"尚无上市收盘数据。");
  text("ipo-upside",stock.upside||"重点查阅招股书中的主营业务、收入利润、客户结构、订单与研发，确认能否持续增长；目前不根据短期涨幅推断未来收益。");
  text("ipo-watch",(Number.isFinite(premium)?"最新可用收盘较发行价 "+fmtChange(premium)+"。发行价不是股价上限，也不代表合理估值。 ":"")+ (stock.watch?"历史披露参考："+stock.watch:"关注定期财报、估值、客户或业务集中度风险。"));
  text("ipo-assessment",stock.assessment||"仍是原观察案例。待最新数据核实后再评估，不因为短期涨跌而移出。");
  renderSources(sources,stock.sources||[]);
  renderChart();
}
function apply(result) {
  snapshot=result.snapshot;stocks=snapshot.stocks;
  renderEvaluation(result.status);renderCards();render(fromLocation());
}
caseList.addEventListener("click",event=>{
  const link=event.target.closest("[data-code]");
  if(!link||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
  event.preventDefault();
  if(link.dataset.code!==active.code){history.pushState(null,"",link.href);render(fromLocation());}
  if(matchMedia("(max-width: 560px)").matches)detail.scrollIntoView({block:"start"});
});
window.addEventListener("popstate",()=>render(fromLocation()));
for(const button of periodButtons)button.addEventListener("click",()=>{range=button.dataset.period;renderChart();});
async function check(){
  if(checking||document.hidden)return;checking=true;
  try {
    const response=await fetch("../ipo.json",{cache:"no-store"});
    if(!response.ok)throw Error("IPO unavailable");
    apply(await response.json());
  } catch {text("ipo-check-status","评估服务暂不可用 · 保留最近数据");}
  finally {checking=false;}
}
apply(initial);
window.setInterval(check,5*60*1000);document.addEventListener("visibilitychange",check);
