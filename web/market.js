import {marketReading} from "./analysis.js";
import {renderMacro} from "./macro-analysis.js";
import {changeBetween, createChart, element, markDirection, mountMarketWidget, pct, price, renderSources, sourceLink} from "./view.js";

const marketSource = ["收盘行情数据", "https://ashareapi.com/docs/endpoints/quote/"];
const indexSources = [
  ["上证指数走势", "https://cn.tradingview.com/symbols/SSE-000001/"],
  ["科创50走势", "https://cn.tradingview.com/symbols/SSE-000688/"]
];
const initialMarket = JSON.parse(document.getElementById("closing-snapshot").textContent);
let market = initialMarket.snapshot;

const indexCards = document.getElementById("index-cards");
const sectorList = document.getElementById("sector-list");
const hkIndices = document.getElementById("hk-indices");
const chartTitle = document.getElementById("market-chart-title");
const chartDescription = document.getElementById("trend-description");
const chartReading = document.getElementById("trend-reading");
const chartSources = document.getElementById("chart-source");
const chartPanel = document.getElementById("market-chart");
const closeView = document.getElementById("closing-chart");
const liveView = document.getElementById("live-chart");
const chartWidget = document.getElementById("chart-widget");
const quoteRows = document.getElementById("stock-rows");
const stockEmpty = document.getElementById("stock-empty");
const search = document.getElementById("stock-search");
const reset = document.getElementById("reset-market");
const filters = Array.from(document.querySelectorAll("[data-sector]"));
const modes = Array.from(document.querySelectorAll("[data-view]"));
const chart = createChart(closeView);
let selected = null;
let group = "全部";
let mode = "close";
let mountedSymbol = "";
let checking = false;

function dateLabel(date, full = false) {
  const [year, month, day] = date.split("-");
  return (full ? year + " 年 " : "") + Number(month) + " 月 " + Number(day) + " 日";
}

function moveLabel(change) {
  if (!Number.isFinite(change)) return "暂无报价";
  if (Math.abs(change) < 0.005) return "持平";
  return (change > 0 ? "上涨 " : "下跌 ") + Math.abs(change).toFixed(2) + "%";
}

function quoteLabel(value, format) {
  return Number.isFinite(value) ? format(value) : "—";
}

function changeCell(change) {
  return element("span", quoteLabel(change, pct), markDirection(change));
}

function renderStatus(status) {
  const reasons = {
    current: "收盘行情 · 北京时间",
    partial: "部分标的暂无报价 · 北京时间",
    waiting: "暂无新收盘数据 · 北京时间",
    unavailable: "行情源暂未更新 · 北京时间",
    updating: "正在核对新收盘数据 · 北京时间"
  };
  document.getElementById("snapshot-status").textContent = reasons[status] ?? reasons.waiting;
}

function renderOverview() {
  const reading=marketReading(market);
  const ov=market.overview;
  const statusText={current:"全行业收盘已核对",partial:"行业数据不完整",waiting:"等待同日行业数据",updating:"正在核对行业数据",unavailable:"全市场统计暂不可用"}[market.overviewStatus]||"全市场统计待核实";
  for(const [id,value] of Object.entries({
    "analysis-date":dateLabel(market.date,true)+" 指数收盘 · "+statusText+(ov?.date?" · 行业数据 "+ov.date+" · "+(ov.provenance||"实际行情"):""),
    "analysis-state":reading.label,"analysis-today":reading.today,"analysis-explain":reading.explanation,
    "analysis-activity":reading.activity,"analysis-rotation":reading.rotation,"analysis-sectors":reading.relative,"analysis-trend":reading.period,"analysis-next":reading.next
  }))document.getElementById(id).textContent=value;
  const b=reading.broad;
  const formatNum=v=>Number.isFinite(v)?v.toLocaleString("zh-CN",{maximumFractionDigits:2}):"—";
  for(const [id,v] of Object.entries({"breadth-up":b?.up,"breadth-down":b?.down,"breadth-flat":b?.flat,"breadth-amount":Number.isFinite(b?.amount)?b.amount/1e8:null}))document.getElementById(id).textContent=formatNum(v);
  document.getElementById("breadth-bar").hidden=!b||!b.total;
  for(const [id,v] of Object.entries({"breadth-rise":b?.up,"breadth-even":b?.flat,"breadth-fall":b?.down}))document.getElementById(id).style.width=b?.total?100*v/b.total+"%":"0";
  document.getElementById("breadth-scope").textContent=b?b.scope+" · 共 "+formatNum(b.total)+" 只有涨跌记录 · 统计日期 "+b.date:"同日全市场汇总未取得；不使用代表个股填充。";
  const rank=reading.rank;
  document.getElementById("industry-coverage").textContent=rank.length?"统计日期："+market.date+" · 覆盖 "+rank.length+"/31 个一级行业，按涨跌幅从高到低排序。":"完整行业排名待核实（最近收到 "+reading.industryCount+"/31 项），不展示不完整榜单。";
  document.getElementById("industry-ranking").replaceChildren(...rank.map(s=>{
    const row=element("tr");
    const a=sourceLink(s.name,s.source);
    row.insertCell().append(a);
    row.insertCell().append(changeCell(s.change));
    row.insertCell().textContent=formatNum(s.up)+" / "+formatNum(s.down);
    row.insertCell().textContent=formatNum(Number.isFinite(s.amount)?s.amount/1e8:null);
    return row;
  }));
  const date = document.getElementById("snapshot-date");
  date.dateTime = market.date;
  date.textContent = dateLabel(market.date, true);
  document.getElementById("sector-date").textContent = dateLabel(market.date);
  document.getElementById("stock-date").textContent = dateLabel(market.date) + "收盘 · 点击股票名称查看走势";
  document.getElementById("hk-date").textContent = market.hkDate ? dateLabel(market.hkDate) + "收盘" : "暂无报价";

  indexCards.replaceChildren(...market.indices.map(index => {
    const card = element("div", "", "index-card");
    const name = element("div", index.name, "index-name");
    name.append(element("small", index.code));
    const value = element("div", "", "index-value");
    value.append(element("strong", quoteLabel(index.close, price)), changeCell(index.change));
    card.append(name, value);
    return card;
  }));

  sectorList.replaceChildren(...market.sectors.map(sector => {
    const row = element("div", "", "sector-row");
    const name = element("div");
    name.append(element("strong", sector.name), element("small", sector.note));
    const source = sourceLink("原文", sector.source);
    source.setAttribute("aria-label", sector.note + "指数资料");
    row.append(name, changeCell(sector.change), source);
    return row;
  }));

  hkIndices.replaceChildren(...market.hongKong.map(index => {
    const item = element("div");
    item.append(element("p", index.name), element("strong", quoteLabel(index.close, price)), changeCell(index.change));
    return item;
  }));

  const moves = [...market.indices.slice(0, 3), ...market.sectors]
    .filter(item => Number.isFinite(item.change))
    .map(item => item.name + moveLabel(item.change));
  document.getElementById("market-brief").textContent =
    dateLabel(market.date) + "收盘，" + moves.slice(0, 3).join("、") + "。" + (
      moves.length > 3 ? moves.slice(3).join("、") + "。" : ""
    );
}

function renderTable() {
  const query = search.value.trim().toLowerCase();
  const matches = market.stocks.filter(stock => {
    const inGroup = group === "全部" || stock.group === group;
    return inGroup && [stock.name, stock.code, stock.field.toLowerCase(), stock.symbol.toLowerCase()]
      .some(value => value.includes(query));
  });
  quoteRows.replaceChildren(...matches.map(stock => {
    const row = element("tr");
    const nameCell = row.insertCell();
    const button = element("button", stock.name, "text-button");
    button.type = "button";
    button.dataset.stock = stock.code;
    const active = selected === stock.code;
    button.setAttribute("aria-pressed", String(active));
    row.classList.toggle("is-selected", active);
    nameCell.append(button, element("small", stock.code));
    row.insertCell().textContent = stock.field;
    row.insertCell().textContent = quoteLabel(stock.close, price);
    row.insertCell().append(changeCell(stock.change));
    return row;
  }));
  stockEmpty.hidden = matches.length > 0;
  for (const filter of filters) filter.setAttribute("aria-pressed", String(filter.dataset.sector === group));
}

function renderChart() {
  const stock = market.stocks.find(item => item.code === selected);
  reset.hidden = !stock;
  closeView.hidden = mode === "live";
  liveView.hidden = mode === "close";
  for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.view === mode));

  if (mode === "live") {
    const symbol = stock?.symbol ?? market.indices[0].symbol;
    chartTitle.textContent = stock ? stock.name + " · 行情图表" : "市场指数 · 行情图表";
    chartDescription.textContent = "TradingView 日终行情 · 可切换股票或指数";
    if (symbol !== mountedSymbol) {
      mountMarketWidget(chartWidget, "chart", {
        autosize: true, symbol, interval: "D", timezone: "Asia/Shanghai", theme: "light",
        style: "1", locale: "zh_CN", allow_symbol_change: true, hide_side_toolbar: true,
        calendar: false, support_host: "https://www.tradingview.com"
      }, symbol);
      mountedSymbol = symbol;
    }
    return;
  }

  const [firstDate] = market.dates;
  const lastDate = market.dates.at(-1);
  if (stock) {
    chartTitle.textContent = stock.name + " · 近 5 个交易日";
    chartDescription.textContent = "每日收盘价（元） · " + dateLabel(firstDate) + "至" + dateLabel(lastDate);
    chart.set({name: chartTitle.textContent, unit: "元", dates: market.dates, series: [stock]});
    const from = stock.values[0];
    const to = stock.values.at(-1);
    const fiveDayMove = Number.isFinite(from) && Number.isFinite(to)
      ? "较图中首日收盘" + moveLabel(changeBetween(to, from)) + "。" : "";
    chartReading.textContent = dateLabel(lastDate) + "收盘" + moveLabel(stock.change) + "。" + fiveDayMove;
    renderSources(chartSources, [marketSource, ["个股历史行情", stock.source]]);
    return;
  }

  chartTitle.textContent = "市场指数走势";
  chartDescription.textContent = "近 5 个交易日 · 以 " + dateLabel(firstDate) + "收盘为 0%";
  const comparisons = [market.indices[0], market.indices[3]].map(index => ({
    name: index.name, values: index.values.map(value => changeBetween(value, index.values[0]))
  }));
  chart.set({name: chartTitle.textContent, unit: "%", dates: market.dates, series: comparisons});
  chartReading.textContent = "相对 " + dateLabel(firstDate) + "收盘，"
    + comparisons.map(index => index.name + moveLabel(index.values.at(-1))).join("，") + "。";
  renderSources(chartSources, [marketSource, ...indexSources]);
}

function revealChart() {
  chartPanel.scrollIntoView({block: "nearest"});
}

for (const filter of filters) {
  filter.addEventListener("click", () => { group = filter.dataset.sector; renderTable(); });
}
search.addEventListener("input", renderTable);
quoteRows.addEventListener("click", event => {
  const button = event.target.closest("[data-stock]");
  if (!button) return;
  selected = button.dataset.stock;
  mode = "close";
  for (const row of quoteRows.rows) {
    const choice = row.querySelector("[data-stock]");
    const active = choice.dataset.stock === selected;
    choice.setAttribute("aria-pressed", String(active));
    row.classList.toggle("is-selected", active);
  }
  renderChart();
  revealChart();
});
reset.addEventListener("click", () => {
  selected = null;
  renderTable();
  renderChart();
});
for (const button of modes) {
  button.addEventListener("click", () => { mode = button.dataset.view; renderChart(); });
}
document.getElementById("live-search").addEventListener("click", () => {
  selected = null;
  mode = "live";
  renderChart();
  revealChart();
});


function renderDailyCheck(report){
  const box=document.getElementById("daily-update");if(!box)return;
  if(!report){box.hidden=false;box.textContent="暂无 GitHub 每日检查记录，请查看 Actions 中的执行状态。";return;}
  const now=new Date(),dayFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}),today=dayFmt.format(now),timeFmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const missed=report.checkedFor<today&&timeFmt.format(now)>="17:15";
  box.hidden=false;box.classList.toggle("daily-warning",missed||!report.allOk);
  const title=element("strong",missed?"今日例行核查尚未发布":report.allOk?"每日数据核查已完成":"本次核查存在未更新模块");
  const d=element("p","最近检查（北京时间）："+new Date(report.checkedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})+" · 收盘目标日："+report.target+" · 收盘数据："+report.marketDate+" · 行业数据："+report.overviewDate);
  const modules=element("p",report.allOk&&!missed?"全市场、宏观与新股核对均通过；经济指标保留原始发布日期。":(report.issues?.join("；")||"今日调度结果仍待确认。"));
  box.replaceChildren(title,d,modules,sourceLink("查看 GitHub Actions 执行记录","https://github.com/ztt110/techenergyboard/actions"));
}

async function checkForNewClose() {
  if (checking || document.hidden) return;
  checking = true;
  try {
    const response = await fetch("./market.json", {cache: "no-store"});
    if (!response.ok) throw new Error("Market snapshot unavailable");
    const result = await response.json();
    if (result.snapshot.date < market.date) return;
    if (result.snapshot.updatedAt !== market.updatedAt || result.snapshot.overview?.updatedAt !== market.overview?.updatedAt || result.snapshot.overviewStatus !== market.overviewStatus || result.snapshot.macro?.checkedAt !== market.macro?.checkedAt || result.snapshot.macro?.status !== market.macro?.status) {
      market = result.snapshot;
      renderOverview();
      renderMacro(market);
      renderTable();
      renderChart();
    }
    renderStatus(result.status);
    renderDailyCheck(result.dailyCheck);
  } catch {
    renderStatus("unavailable");
  } finally {
    checking = false;
  }
}

renderDailyCheck(initialMarket.dailyCheck);
renderOverview();
renderMacro(market);
renderStatus(initialMarket.status);
renderTable();
renderChart();
mountMarketWidget(document.getElementById("ticker-widget"), "ticker", {
  symbols: [...market.indices, ...market.hongKong].map(index => ({proName: index.symbol, title: index.name})),
  showSymbolLogo: false, colorTheme: "light", isTransparent: false, displayMode: "adaptive", locale: "zh_CN"
}, market.indices[0].symbol);
window.setInterval(checkForNewClose, 5 * 60 * 1000);
document.addEventListener("visibilitychange", checkForNewClose);
