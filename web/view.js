const twoDecimals = new Intl.NumberFormat("zh-CN", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const axisNumber = new Intl.NumberFormat("zh-CN", {maximumFractionDigits: 2});
const chartColors = ["#244bba", "#a16613"];

export const price = value => twoDecimals.format(value);
export const pct = value => (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value).toFixed(2) + "%";
export const markDirection = value => value > 0 ? "gain" : value < 0 ? "loss" : "";
export const changeBetween = (latest, earlier) => (latest / earlier - 1) * 100;
export const shortDate = date => date.slice(5).replace("-", "/");

export function element(tag, value = "", className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

export function sourceLink(name, url) {
  const anchor = element("a", name);
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

export function renderSources(parent, sources) {
  parent.replaceChildren(...sources.map(([name, url]) => sourceLink(name, url)));
}

export function createChart(root) {
  const surface = root.querySelector(".chart-plot");
  const canvas = surface.querySelector("canvas");
  const tooltip = surface.querySelector(".chart-tooltip");
  const legend = root.querySelector(".chart-legend");
  const records = root.querySelector(".table-wrap");
  const context = canvas.getContext("2d");
  let chart = null;
  let graph = null;

  function valueLabel(value) {
    if (!Number.isFinite(value)) return "—";
    return chart.unit === "%" ? pct(value) : price(value) + " 元";
  }

  function draw(pointIndex = null) {
    if (!chart || !context) return;
    const width = Math.floor(surface.getBoundingClientRect().width);
    const height = Math.floor(canvas.getBoundingClientRect().height);
    if (width <= 0 || height <= 0) return;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const values = chart.series.flatMap(item => item.values).filter(Number.isFinite);
    if (!values.length) {
      graph = null;
      return;
    }
    const lower = Math.min(...values);
    const upper = Math.max(...values);
    const span = Math.max(upper - lower, 0.1);
    const idealStep = span * 0.29;
    const magnitude = 10 ** Math.floor(Math.log10(idealStep));
    const step = [1, 2, 2.5, 5, 10].find(option => option * magnitude >= idealStep) * magnitude;
    const offset = span * 0.07;
    const first = Math.floor((lower - offset) / step);
    const last = Math.ceil((upper + offset) / step);
    const left = width < 360 ? 51 : 63;
    const right = width - 18;
    const top = 14;
    const bottom = height - 33;
    const count = chart.dates.length;
    const x = index => count === 1 ? (left + right) / 2 : left + index * (right - left) / (count - 1);
    const y = value => bottom - (value / step - first) * (bottom - top) / (last - first);
    graph = {left, right, x, count, width};

    context.font = "12px system-ui, sans-serif";
    context.textBaseline = "middle";
    context.textAlign = "right";
    context.fillStyle = "#516077";
    for (let tick = first; tick <= last; tick++) {
      const value = Number((tick * step).toPrecision(10));
      const row = y(value);
      context.strokeStyle = Math.abs(value) < 1e-10 ? "#b8c5d8" : "#dce4ef";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(left, row);
      context.lineTo(right, row);
      context.stroke();
      context.fillText(axisNumber.format(value) + (chart.unit === "%" ? "%" : ""), left - 8, row);
    }

    context.textAlign = "center";
    const ticks = Math.min(count, width < 370 ? 3 : 5);
    for (let tick = 0; tick < ticks; tick++) {
      const index = ticks === 1 ? 0 : Math.round(tick * (count - 1) / (ticks - 1));
      context.fillText(shortDate(chart.dates[index]), x(index), height - 13);
    }

    if (pointIndex !== null) {
      context.strokeStyle = "#899bb5";
      context.setLineDash([3, 3]);
      context.beginPath();
      context.moveTo(x(pointIndex), top);
      context.lineTo(x(pointIndex), bottom);
      context.stroke();
      context.setLineDash([]);
    }

    for (const [index, item] of chart.series.entries()) {
      const color = chartColors[index];
      context.strokeStyle = color;
      context.lineWidth = 2.5;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.setLineDash(index === 1 ? [6, 4] : []);
      context.beginPath();
      let connected = false;
      for (const [day, value] of item.values.entries()) {
        if (!Number.isFinite(value)) {
          connected = false;
          continue;
        }
        if (connected) context.lineTo(x(day), y(value));
        else context.moveTo(x(day), y(value));
        connected = true;
      }
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = color;
      for (const [day, value] of item.values.entries()) {
        if (!Number.isFinite(value)) continue;
        context.beginPath();
        context.arc(x(day), y(value), day === pointIndex || day === count - 1 ? 4 : 2.7, 0, 2 * Math.PI);
        context.fill();
      }
    }
  }

  function showPoint(event) {
    if (!graph) return;
    const offset = event.clientX - canvas.getBoundingClientRect().left;
    const index = Math.max(0, Math.min(graph.count - 1, Math.round(
      (offset - graph.left) * (graph.count - 1) / (graph.right - graph.left)
    )));
    draw(index);
    tooltip.textContent = [
      chart.dates[index],
      ...chart.series.map(item => item.name + " " + valueLabel(item.values[index]))
    ].join("\n");
    tooltip.hidden = false;
    const left = Math.max(0, Math.min(graph.x(index) + 10, graph.width - tooltip.offsetWidth));
    tooltip.style.left = left + "px";
    tooltip.style.top = "8px";
  }

  function hidePoint() {
    tooltip.hidden = true;
    draw();
  }

  function set(data) {
    chart = data;
    tooltip.hidden = true;
    canvas.setAttribute("aria-label", data.name + "，" + data.dates.length + " 个交易日。图下方可查看逐日数值。");
    legend.replaceChildren(...data.series.map((item, index) => {
      const key = element("span", "", "chart-key");
      const sample = element("i");
      sample.style.color = chartColors[index];
      sample.style.borderTopStyle = index === 1 ? "dashed" : "solid";
      sample.setAttribute("aria-hidden", "true");
      key.append(sample, item.name, element("strong", valueLabel(item.values.at(-1))));
      return key;
    }));

    const table = element("table");
    const head = table.createTHead().insertRow();
    for (const name of ["日期", ...data.series.map(item => item.name)]) {
      const label = element("th", name);
      label.scope = "col";
      head.append(label);
    }
    const body = table.createTBody();
    for (const [index, date] of data.dates.entries()) {
      const row = body.insertRow();
      row.insertCell().textContent = shortDate(date);
      for (const item of data.series) row.insertCell().textContent = valueLabel(item.values[index]);
    }
    records.replaceChildren(table);
    draw();
  }

  canvas.addEventListener("pointermove", showPoint);
  canvas.addEventListener("pointerleave", hidePoint);
  new ResizeObserver(hidePoint).observe(surface);
  return {set, redraw: draw};
}

const widgetScripts = {
  ticker: "https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js",
  chart: "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"
};

function tradingViewUrl(symbol) {
  return "https://www.tradingview.com/symbols/" + symbol.replace(":", "-") + "/";
}

export function mountMarketWidget(mount, kind, options, symbol) {
  const shell = element("div", "", "tradingview-widget-container");
  const slot = element("div", "", "tradingview-widget-container__widget");
  const attribution = element("div", "", "tradingview-widget-copyright");
  attribution.append(sourceLink("行情原站", tradingViewUrl(symbol)), " · TradingView");
  const script = element("script");
  script.src = widgetScripts[kind];
  script.async = true;
  script.textContent = JSON.stringify(options);
  if (kind === "chart") {
    shell.style.height = "100%";
    shell.style.width = "100%";
    slot.style.height = "calc(100% - 24px)";
    slot.style.width = "100%";
  }
  shell.append(slot, attribution, script);
  mount.replaceChildren(shell);

  function showUnavailable() {
    if (!mount.contains(shell) || shell.querySelector("iframe")) return;
    const message = element("p", "行情组件暂时无法加载。", "widget-loading");
    message.append(sourceLink("在行情原站查看", tradingViewUrl(symbol)));
    mount.replaceChildren(message);
  }
  script.addEventListener("error", showUnavailable);
  window.setTimeout(showUnavailable, 10000);
}
