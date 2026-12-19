import {newStocks} from "./market-data.js";
import {changeBetween, createChart, element, markDirection, pct, price, renderSources, shortDate} from "./view.js";

const caseList = document.getElementById("case-list");
const detail = document.querySelector(".ipo-detail");
const chart = createChart(document.getElementById("ipo-chart"));
const periods = document.getElementById("ipo-periods");
const periodButtons = Array.from(periods.querySelectorAll("button"));
const sources = document.getElementById("ipo-sources");
let active = newStocks[0];
let range = "all";

function text(id, value, className) {
  const field = document.getElementById(id);
  field.textContent = value;
  if (className !== undefined) field.className = className;
}

function listedDay(date) {
  const [year, month, day] = date.split("-");
  return year + " 年 " + Number(month) + " 月 " + Number(day) + " 日";
}

function fromLocation() {
  const code = new URLSearchParams(location.search).get("stock");
  return newStocks.find(stock => stock.code === code) ?? newStocks[0];
}

for (const stock of [...newStocks].sort((a, b) => b.listed.localeCompare(a.listed))) {
  const link = element("a", "", "case-card");
  link.href = "?stock=" + stock.code;
  link.dataset.code = stock.code;
  const change = changeBetween(stock.values.at(-1), stock.values.at(-2));
  const quote = element("span", "", "case-quote");
  quote.append(element("strong", price(stock.values.at(-1)) + " 元"), element("span", pct(change), markDirection(change)));
  link.append(
    element("span", stock.name, "case-name"),
    element("span", stock.code + " · " + stock.exchange + " · " + shortDate(stock.listed) + " 上市", "case-meta"),
    element("span", stock.field, "case-meta"),
    quote
  );
  caseList.append(link);
}

function renderChart() {
  const begin = range === "all" ? 0 : Math.max(0, active.dates.length - 5);
  const dates = active.dates.slice(begin);
  const chartName = range === "all" ? "上市以来走势" : "近 5 个交易日走势";
  text("ipo-chart-title", chartName);
  text("ipo-range", "每日收盘价（元） · " + shortDate(dates[0]) + " 至 " + shortDate(dates.at(-1)) + " · " + dates.length + " 个交易日");
  periods.hidden = active.dates.length <= 5;
  for (const button of periodButtons) button.setAttribute("aria-pressed", String(button.dataset.period === range));
  chart.set({
    name: active.name + " " + chartName, unit: "元", dates,
    series: [{name: active.name, values: active.values.slice(begin)}]
  });
}

function render(stock) {
  active = stock;
  range = "all";
  for (const link of caseList.querySelectorAll("[data-code]")) link.setAttribute("aria-current", String(link.dataset.code === stock.code));
  const latest = stock.values.at(-1);
  const change = changeBetween(latest, stock.values.at(-2));
  const sinceListing = changeBetween(latest, stock.values[0]);
  text("ipo-name", stock.name);
  text("ipo-meta", stock.code + " · " + stock.exchange + " · " + listedDay(stock.listed) + " 上市");
  text("ipo-close", price(latest) + " 元");
  text("ipo-change", pct(change), markDirection(change));
  text("ipo-issue", price(stock.issue) + " 元");
  text("ipo-debut", price(stock.values[0]) + " 元");
  text("ipo-since", pct(sinceListing), markDirection(sinceListing));
  text("ipo-business", stock.business);
  text("ipo-trend", stock.trend);
  text("ipo-upside", stock.upside);
  text("ipo-watch", stock.watch);
  renderSources(sources, stock.sources);
  renderChart();
}

caseList.addEventListener("click", event => {
  const link = event.target.closest("[data-code]");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  if (link.dataset.code !== active.code) {
    history.pushState(null, "", link.href);
    render(fromLocation());
  }
  if (matchMedia("(max-width: 560px)").matches) detail.scrollIntoView({block: "start"});
});
window.addEventListener("popstate", () => render(fromLocation()));
for (const button of periodButtons) {
  button.addEventListener("click", () => { range = button.dataset.period; renderChart(); });
}
render(fromLocation());
