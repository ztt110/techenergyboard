import {describe} from "./analysis.js";
import {element,sourceLink} from "./view.js";
const ok=Number.isFinite;
const n=v=>ok(v)?v.toFixed(1):"—";
const yoy=v=>ok(v)?(v>0?"+":v<0?"−":"")+Math.abs(v).toFixed(1)+"%":"—";
const direction=v=>ok(v)?(v>0?"增长 ":v<0?"下降 ":"持平 ")+Math.abs(v).toFixed(1)+"%":"暂无数据";
const period=p=>!p?"未确认":p.includes("-Q")?p.slice(0,4)+" 年第 "+p.at(-1)+" 季度":p.slice(0,4)+" 年 "+Number(p.slice(5))+" 月";
function timeLabel(value){if(!value)return "尚未检查";try{return new Date(value).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});}catch{return value;}}
const rateLabel=v=>ok(v)?v.toFixed(2)+"%":"—";
export function macroReading(snapshot,market){
  if(!snapshot)return {label:"宏观资料待核实",lead:"暂无宏观经济数据，暂不判断经济形势。",cards:[],sections:[],policy:null,watch:"等待已公布的经济数据。"};
  const {activity:a,pmi,cpi,ppi,gdp,energy,lpr,fed,policy}=snapshot;
  const cards=[
    gdp&&{label:"GDP 经济增速",value:yoy(gdp.value),period:period(gdp.period)+" · 同比",detail:"当季实际经济产出",record:gdp},
    a&&{label:"工业增加值",value:yoy(a.industry),period:period(a.period)+" · 同比",detail:"规模以上工业实际产出",record:a},
    a&&{label:"社会消费品零售总额",value:yoy(a.retail),period:period(a.period)+" · 同比",detail:"商品与餐饮零售规模",record:a},
    pmi&&{label:"制造业 PMI",value:n(pmi.value),period:period(pmi.period)+" · 50 为分界线",detail:"制造业景气程度（非增长率）",record:pmi},
    cpi&&{label:"CPI 居民物价",value:yoy(cpi.value),period:period(cpi.period)+" · 同比",detail:"居民购买商品和服务的价格",record:cpi},
    ppi&&{label:"PPI 工业出厂价格",value:yoy(ppi.value),period:period(ppi.period)+" · 同比",detail:"工业企业出售产品的价格",record:ppi},
    a&&{label:"货物出口额",value:yoy(a.exports),period:period(a.period)+" · 同比",detail:"人民币计价，名义金额变化",record:a},
    lpr&&{label:"1 年 / 5 年以上 LPR",value:rateLabel(lpr.one)+" / "+rateLabel(lpr.five),period:lpr.release+" 公布",detail:"银行贷款定价参考",record:lpr}
  ].filter(Boolean);
  const mixed=a&&a.industry>0&&a.retail<a.industry&&a.investment<0;
  const strong=a&&a.highTech>a.industry;
  const label=mixed?"生产增长，但内需与投资仍有压力":a&&a.industry>0&&a.retail>0?"生产与消费保持增长":a&&a.industry<0?"生产方面存在压力":"经济表现需分项判断";
  let lead=a?`${period(a.period)}的官方数据中，规模以上工业增加值${direction(a.industry)}，社会消费品零售总额${direction(a.retail)}；年初至当月固定资产投资${direction(a.investment)}。`:"暂无同一时期的生产、消费和投资数据。";
  if(mixed)lead+=" 生产端增速快于消费零售，而投资下降，说明经济的不同部分表现并不均衡；不能仅凭某一天股市上涨就认为实体经济已全面转强。";
  if(strong)lead+=` 高技术制造业增加值${direction(a.highTech)}，快于整体工业增速，体现了结构性增长。`;
  const sections=[];
  if(a){
    let demand=`${period(a.period)}：社会消费品零售总额${direction(a.retail)}，货物出口额${direction(a.exports)}；年初至当月房地产开发投资${direction(a.property)}。${a.investment<0?"投资收缩可能限制建材、地产链和部分传统制造的订单恢复。":"投资变化可能影响工程建设与相关工业订单。"}`;
    demand+=" 出口金额也受价格、汇率等影响，并不代表全部企业订单同比同幅增长。消费、投资和出口共同观察，才能判断增长来源。";
    sections.push({title:"实体经济与需求",text:demand,records:[a]});
  }
  if(pmi){const mood=pmi.value>50?"位于扩张区间":pmi.value<50?"仍低于荣枯分界线，制造业景气偏弱":"处在荣枯分界线";
    let text=`${period(pmi.period)}制造业 PMI 为 ${n(pmi.value)}，${mood}。PMI 是调查企业经营改善或恶化的广度指标，50 以上通常意味着相较上月扩张，它不是产量同比增速。`;
    if(ok(pmi.production)&&ok(pmi.orders))text+=` 生产指数 ${n(pmi.production)}，新订单指数 ${n(pmi.orders)}。${pmi.production>50&&pmi.orders<50?"生产扩张而订单仍偏弱，需继续观察需求是否跟上。":"两者共同反映供给和订单的景气变化。"}`;
    sections.push({title:"制造业景气与订单",text,records:[pmi]});}
  if(cpi||ppi){let text=cpi?`${period(cpi.period)}居民物价 CPI 同比${direction(cpi.value)}、较上月${direction(cpi.mom)}。`:"";
    if(ppi)text+=`${period(ppi.period)}工业出厂价格 PPI 同比${direction(ppi.value)}、较上月${direction(ppi.mom)}；工业购进价格同比${direction(ppi.input)}。`;
    if(ppi&&ok(ppi.input)&&ppi.input>ppi.value)text+=" 原材料购进价格涨幅高于出厂价格涨幅，部分中下游企业如果不能把成本转嫁给客户，利润可能承压；资源企业也要结合实际售价和成本判断。";
    if(cpi&&ppi&&cpi.period===ppi.period&&ppi.value>cpi.value)text+=" 工业价格与居民物价走势存在差别，不等于居民消费价格发生同等幅度的变化。";
    sections.push({title:"物价、原料成本与企业利润",text,records:[cpi,ppi].filter(Boolean)});}
  if(lpr||fed){let text="";if(lpr){const same=lpr.one===lpr.previousOne&&lpr.five===lpr.previousFive;text+=`${lpr.release} 公布的 1 年期 LPR 为 ${rateLabel(lpr.one)}，5 年期以上为 ${rateLabel(lpr.five)}${same?"，与上次报价相同":""}。LPR 是贷款定价参考，实际借款利率会因企业和银行而异。`;}
    if(fed)text+=` ${fed.release} 美联储${fed.direction}，联邦基金目标区间 ${rateLabel(fed.lower)}—${rateLabel(fed.upper)}。美国利率可能通过美元、跨境资本和估值折现影响全球资产；其方向和影响程度取决于实际汇率、资金流及预期，不代表 A 股必然同向变化。`;
    sections.push({title:"国内货币环境与海外利率",text,records:[lpr,fed].filter(Boolean)});}
  if(a||energy){let text=a?`${period(a.period)}高技术制造业产出${direction(a.highTech)}。技术产业的生产景气可以为行业收入提供背景，但不能证明个别技术企业的利润或估值合理。`:"";
    if(energy){text+=` ${period(energy.period)}规上工业原煤产量${direction(energy.coal)}、原油${direction(energy.oil)}、发电量${direction(energy.power)}${ok(energy.wind)&&ok(energy.solar)?`，风电发电量${direction(energy.wind)}、太阳能发电量${direction(energy.solar)}`:""}。能源供给增加或减少可能影响价格与成本；产量变化不等于煤炭、电力或设备企业的利润变化。`;}
    if(ppi&&energy&&ppi.period===energy.period&&ok(ppi.fuel))text+=` 同期燃料动力购进价格${direction(ppi.fuel)}，需结合电力价格制度、燃料成本和新能源设备订单，区分上游与下游企业的经营环境。`;
    sections.push({title:"科技与能源的经济基本面",text,records:[a,energy,ppi].filter(Boolean)});}
  const ov=market?.overview;
  let link="当日完整全市场行情尚未核实，暂不将宏观数据与零散个股涨跌作比较。";
  if(ov?.date===market?.date&&ov?.industryComplete&&ov?.breadth?.total>0&&ov?.industries?.length===31){
    const share=ov.breadth.up/ov.breadth.total*100,rank=[...ov.industries].sort((a,b)=>b.change-a.change),ups=rank.filter(r=>r.change>0).length;
    link=`${market.date} 全市场统计中上涨股票占 ${share.toFixed(1)}%，31 个一级行业中 ${ups} 个上涨；领涨行业为${rank.slice(0,3).map(r=>r.name+describe(r.change)).join("、")}。`;
    if(mixed&&share>=55)link+=" 股市当日表现较强，但此前宏观数据仍显示增长结构不均衡；股票市场在交易未来预期，而经济统计反映已经发生的经营活动，二者的时间尺度不同。";
    else link+=" 将市场广度与宏观数据对照，有助于避免用某只股票的涨跌代表经济走势。";
    link+=" 当前没有足够证据确认上述政策或经济指标是当天涨跌的直接原因。";
  }
  sections.push({title:"为什么经济与今日股市不一定同步？",text:link,records:[]});
  return {label,lead,cards,sections,policy,watch:"后续核对制造业新订单是否持续改善、居民消费与房地产投资的变化、原料成本及企业利润、国内政策实施进度和海外利率。在数据发布前不预测具体增长率或股票涨跌。"};
}
export function renderMacro(market){
  const result=market.macro,reading=macroReading(result?.snapshot,market);
  const statusText={checked:"已检查官方发布来源",partial:"部分来源本次未核实新数据，保留上次已核实记录",checking:"正在检查经济数据来源",seed:"已核对的初始数据",unavailable:"自动核对暂不可用，保留原发布日期"}[result?.status]||"来源待核实";
  const el=id=>document.getElementById(id);
  el("macro-status").textContent=statusText+" · 核对时间（北京时间）："+timeLabel(result?.checkedAt);
  el("macro-state").textContent=reading.label;
  el("macro-lead").textContent=reading.lead;
  el("macro-cards").replaceChildren(...reading.cards.map(card=>{
    const node=element("div","","macro-metric");
    node.append(element("span",card.label,"metric-label"),element("strong",card.value,"metric-value"),element("span",card.period,"metric-period"),element("p",card.detail,"metric-detail"),sourceLink("来源 · "+card.record.release,card.record.source));
    return node;
  }));
  el("macro-sections").replaceChildren(...reading.sections.map(section=>{
    const node=element("article","","macro-reading"),src=element("div","","source-row");node.append(element("h3",section.title),element("p",section.text));
    const unique=[...new Map(section.records.map(r=>[r.source,r])).values()];
    for(const r of unique)src.append(sourceLink((r.period?period(r.period)+" · ":"")+r.release+" 原文",r.source));
    if(unique.length)node.append(src);return node;
  }));
  const policy=reading.policy;
  el("macro-policy").hidden=!policy;
  if(policy){el("macro-policy-title").textContent=policy.title;el("macro-policy-date").textContent=policy.release+" · 已核实的政策文件（不代表完整每日新闻）";el("macro-policy-text").textContent=policy.summary;el("macro-policy-impact").textContent=policy.meaning;el("macro-policy-link").replaceChildren(sourceLink("会议原文",policy.source));}
  el("macro-watch").textContent=reading.watch;
  const feed=result?.policyFeed,feedSection=el("daily-policy-feed");
  if(feedSection){
    const state=el("daily-policy-state");state.textContent=feed?((feed.status==="checked"?"官方发布目录已核对":"本次目录核对未完成，保留上次已核实消息")+" · 检查时间（北京时间）："+timeLabel(feed.checkedAt)+"。以下为主题相关的官方公告及其经济观察方向，不等同于直接股市利好或利空。"):"近期政策目录暂待核对。";
    el("daily-policy-items").replaceChildren(...(feed?.items||[]).map(item=>{const row=element("article","","policy-feed-item");row.append(element("span",item.release+" · "+item.topic,"subtle"),sourceLink(item.title,item.source),element("p",item.meaning));return row;}));
  }
  if(result?.checks){const checkLabels={stats:"国家统计局",lpr:"国内贷款报价",fed:"美联储"};el("macro-check-detail").textContent=Object.entries(result.checks).map(([k,v])=>(checkLabels[k]||k)+"："+v).join("；")+"。";}else el("macro-check-detail").textContent="本次还没有检查记录。";
}
