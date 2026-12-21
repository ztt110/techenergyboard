const finite = Number.isFinite;
const sign = v=>v>0.005?1:v< -0.005?-1:0;
export const describe = v=>!finite(v)?"暂无数据":Math.abs(v)<0.005?"基本持平":(v>0?"上涨":"下跌")+Math.abs(v).toFixed(2)+"%";
const summarize = items=>{
  const available=items.filter(i=>finite(i.change));
  return {available:available.length, up:available.filter(i=>sign(i.change)>0).length,down:available.filter(i=>sign(i.change)<0).length,flat:available.filter(i=>sign(i.change)===0).length};
};
const integer=v=>finite(v)?v.toLocaleString("zh-CN"):"—";
export const amountLabel=v=>finite(v)?(v/1e8).toLocaleString("zh-CN",{maximumFractionDigits:2})+" 亿元":"—";
const list=(rows)=>rows.map(s=>s.name+describe(s.change)).join("、");
export function marketReading(market) {
  const idx=market.indices.filter(i=>finite(i.change)), i=summarize(idx);
  const ov=market.overview||null;
  // Do not mix stale industry breadth or pre-close data with newer index closes.
  const comparable=ov?.date===market.date;
  const broad=comparable?ov.breadth:null;
  const industries=comparable&&ov.industryComplete?ov.industries:[];
  const rank=[...industries].sort((a,b)=>b.change-a.change), moves=summarize(rank);
  const top=rank.slice(0,3), bottom=rank.slice(-3).reverse();
  const idxMoves=idx.map(x=>x.name+describe(x.change)).join("、");
  const today=idxMoves ? "主要指数："+idxMoves+"。":"暂缺主要指数收盘数据。";
  let label="全市场数据待核实",explanation="",activity="暂未取得同日全市场成交额，不能判断市场交投是否活跃。";
  if(broad&&broad.total>0) {
    const share=broad.up/broad.total;
    label=share>=.75?"普涨，市场整体较强":share>=.55?"涨多跌少":share<=.25?"普跌，市场整体较弱":share<=.45?"跌多涨少":"涨跌相对均衡";
    explanation="覆盖 "+integer(broad.total)+" 只有涨跌或平盘记录的股票。其中 "+integer(broad.up)+" 只上涨、"+integer(broad.down)+" 只下跌、"+integer(broad.flat)+" 只平盘，上涨比例 "+(share*100).toFixed(1)+"%。";
    if(share>=.55)explanation+=" 大部分股票上涨，比单看指数更能说明当天市场的普遍表现。";
    else if(share<=.45)explanation+=" 下跌面更广，即使某些大盘指数上涨，多数个股也可能没有跟涨。";
    else explanation+=" 涨跌分布接近，个股之间存在差异，不能把个别领涨股当作全市场趋势。";
    if(i.up&&i.down)explanation+=" 主要指数同时出现上涨和下跌，说明大盘、成长等不同风格表现不一致。";
    if(finite(broad.amount)) {
      activity="按上述全市场统计口径，成交额 "+amountLabel(broad.amount)+"，反映当日市场交易规模。";
      const previous=ov.previousAmount;
      // Only compare like-for-like snapshots from the previous observed trading day.
      if(previous?.date===market.dates?.at(-2)&&finite(previous.amount)&&previous.amount>0) {
        const delta=broad.amount-previous.amount;
        activity+=" 较上一交易日"+(delta>=0?"增加":"减少")+amountLabel(Math.abs(delta))+"（"+(Math.abs(delta)/previous.amount*100).toFixed(2)+"%），"+(delta>0?"成交放量，交易比上日更活跃。":delta<0?"成交缩量，交易比上日更清淡。":"成交规模基本不变。");
      } else activity+=" 尚未取得同口径的上一交易日汇总，暂不判断放量或缩量。";
    }
    const dist=ov.distribution;
    if(dist&&finite(dist.limitUp)&&finite(dist.limitDown)) activity+=" 涨跌分布来源另报涨停 "+integer(dist.limitUp)+" 只、跌停 "+integer(dist.limitDown)+" 只（"+dist.scope+"；"+dist.dateNote+"）。";
    if(dist&&finite(dist.delta)&&finite(dist.amount))activity+=" 该来源所报两市成交额 "+amountLabel(dist.amount)+"、较上日"+(dist.delta>=0?"增加":"减少")+amountLabel(Math.abs(dist.delta))+"，与一级行业汇总口径可能不同。";
  } else {
    explanation="没有取得与指数收盘日期一致、覆盖完整市场的涨跌家数，暂不判断全市场是普涨还是普跌。代表个股仅用于展示，不参与市场判断。";
    if(ov?.date&&!comparable)explanation+=" 最近行业数据日期为 "+ov.date+"，与当前指数日期不同，不混合使用。";
  }
  const fiveDay=market.indices.map(x=>{
    const a=x.values?.[0],b=x.values?.at(-1);
    return {name:x.name,change:finite(a)&&a>0&&finite(b)?(b/a-1)*100:null};
  }).filter(x=>finite(x.change));
  const recent=summarize(fiveDay);
  const period=fiveDay.length?list(fiveDay)+"。以近 5 个交易日首日收盘为起点，观察不同指数的方向是否一致。":"近 5 日资料不足。";
  const techNames=new Set(["电子","计算机","通信"]),energyNames=new Set(["电力设备","公用事业","煤炭","石油石化"]);
  const tech=rank.filter(s=>techNames.has(s.name)),energy=rank.filter(s=>energyNames.has(s.name));
  let relative, rotation;
  if(rank.length) {
    rotation=rank.length+" 个一级行业中 "+moves.up+" 个上涨、"+moves.down+" 个下跌"+(moves.flat?"、"+moves.flat+" 个持平":"")+"。";
    rotation+=" 涨幅前列："+list(top)+"；"+(bottom.every(s=>s.change>=0)?"涨幅相对靠后":"相对靠后")+ "："+list(bottom)+"。";
    relative="科技相关："+list(tech)+"；能源相关："+list(energy)+"。以上按行业整体报价，而非选取个股的均值，与其余所有一级行业共同排序。";
  } else {
    rotation="当日一级行业全集尚未取得，不能判断全行业领涨、领跌及轮动；不以仅有的几个指数代替行业排名。";
    relative="暂缺完整的全行业对照。下方重点行业指数仅供独立参考，不用于推断全市场的行业强弱。";
  }
  const next= broad?"下一交易日可对照上涨比例、全市场成交额，确认当日市场表现能否延续；若指数和上涨家数方向背离，应注意不同类型股票的差异。":"下一交易日先核对全市场涨跌家数及成交额，再判断市场表现。";
  const watch=rank.length?"同时观察今日相对领先的"+top[0].name+"和相对靠后的"+bottom[0].name+"是否继续保持原有相对表现。":"有完整行业数据后再核对板块强弱。";
  return {label,today,explanation,activity,period,relative,rotation,next:next+" "+watch+" 单凭行情不能证实具体新闻、政策或资金流向是其变化原因。",broad,rank,industryCount:ov?.industryCount??0,overviewDate:ov?.date||null};
}
