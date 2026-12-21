import {hongKong, indices, stocks} from "../web/market-data.js";

const marketDataApi = "https://api.ashareapi.com/v1/quote";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const postCloseMinute = 16 * 60 + 45;
const shanghaiClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

const sectorIndices = [
  {name: "半导体", note: "国证芯片", ticker: "sz980017", source: "https://www.cnindex.com.cn/html2pdf/preview/jj_980017.pdf"},
  {name: "煤炭", note: "中证煤炭", ticker: "sz399998", source: "https://www.csindex.com.cn/#/indices/family/detail?indexCode=399998"},
  {name: "新能源", note: "中证新能", ticker: "sz399808", source: "https://www.csindex.com.cn/#/indices/family/detail?indexCode=399808"}
];

function ticker(symbol) {
  const [exchange, code] = symbol.split(":");
  const prefixes = {SSE: "sh", SZSE: "sz", HSI: "hk"};
  return prefixes[exchange] + code;
}

export const requestGroups = {
  indices: indices.map(index => ticker(index.symbol)),
  tech: stocks.filter(stock => stock.group === "科技").map(stock => ticker(stock.symbol)),
  energy: stocks.filter(stock => stock.group === "能源").map(stock => ticker(stock.symbol)),
  sectors: sectorIndices.map(sector => sector.ticker),
  hk: hongKong.map(index => ticker(index.symbol))
};

let officialClosures = new Set();
export function setOfficialClosures(dates) { officialClosures = new Set(dates); }
export function latestEligibleDate(now) {
  const fields = Object.fromEntries(shanghaiClock.formatToParts(now).map(({type, value}) => [type, value]));
  const candidate = new Date(Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)));
  if (Number(fields.hour) * 60 + Number(fields.minute) < postCloseMinute) {
    candidate.setUTCDate(candidate.getUTCDate() - 1);
  }
  while (candidate.getUTCDay() === 0 || candidate.getUTCDay() === 6 || officialClosures.has(candidate.toISOString().slice(0,10))) {
    candidate.setUTCDate(candidate.getUTCDate() - 1);
  }
  return candidate.toISOString().slice(0, 10);
}

function asDailySeries(document, allowed, latestDate) {
  if (!document?.ok || !Array.isArray(document.data)) return new Map();
  const seriesByTicker = new Map(allowed.map(symbol => [symbol, new Map()]));
  for (const record of document.data) {
    if (!record || !datePattern.test(record.date) || record.date > latestDate) continue;
    const series = seriesByTicker.get(record.symbol);
    const close = Number(record.last);
    if (series && Number.isFinite(close) && close > 0) series.set(record.date, close);
  }
  return seriesByTicker;
}

function commonDates(series, codes) {
  return [...(series.get(codes[0])?.keys() ?? [])]
    .filter(date => codes.every(code => series.get(code)?.has(date)))
    .sort();
}

function dailyMove(series, date) {
  const close = series?.get(date);
  const previousDate = [...(series?.keys() ?? [])].filter(day => day < date).sort().at(-1);
  const previous = series?.get(previousDate);
  return {
    close: close ?? null,
    change: close && previous ? (close / previous - 1) * 100 : null
  };
}

export function buildSnapshot(documents, latestDate, updatedAt) {
  const mainHistory = asDailySeries(documents.indices, requestGroups.indices, latestDate);
  const tradingDates = commonDates(mainHistory, requestGroups.indices);
  if (tradingDates.length < 6) throw new Error("Mainland indices returned fewer than six common trading sessions");
  const date = tradingDates.at(-1);
  const dates = tradingDates.slice(-5);

  const stockHistory = new Map([
    ...asDailySeries(documents.tech, requestGroups.tech, date),
    ...asDailySeries(documents.energy, requestGroups.energy, date)
  ]);
  const sectorHistory = asDailySeries(documents.sectors, requestGroups.sectors, date);
  const hkHistory = asDailySeries(documents.hk, requestGroups.hk, latestDate);
  const hkDate = commonDates(hkHistory, requestGroups.hk).at(-1) ?? null;

  const marketIndices = indices.map(({name, code, symbol}) => {
    const history = mainHistory.get(ticker(symbol));
    return {name, code, symbol, ...dailyMove(history, date), values: dates.map(day => history.get(day))};
  });
  const marketStocks = stocks.map(({name, code, symbol, group, field, source}) => {
    const history = stockHistory.get(ticker(symbol));
    return {name, code, symbol, group, field, source, ...dailyMove(history, date),
      values: dates.map(day => history?.get(day) ?? null)};
  });
  const marketSectors = sectorIndices.map(({name, note, ticker, source}) => ({
    name, note, source, ...dailyMove(sectorHistory.get(ticker), date)
  }));
  const marketHongKong = hongKong.map(({name, symbol}) => ({
    name, symbol, ...dailyMove(hkHistory.get(ticker(symbol)), hkDate)
  }));

  const complete = [...marketStocks, ...marketSectors].every(item => item.close !== null && item.change !== null)
    && marketHongKong.every(item => item.close !== null && item.change !== null);
  return {date, dates, updatedAt, breadth:parseBreadth(documents.breadth,date), indices: marketIndices, stocks: marketStocks,
    sectors: marketSectors, hongKong: marketHongKong, hkDate, complete};
}

async function fetchMarketGroup(symbols) {
  const url = new URL(marketDataApi);
  url.searchParams.set("code", symbols.join(","));
  const response = await fetch(url, {
    headers: {Accept: "application/json"},
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error("Quote source returned HTTP " + response.status);
  const result = await response.json();
  if (!result.ok || result.stale || result.degraded || !Array.isArray(result.data)) {
    throw new Error("Quote source did not return fresh daily records");
  }
  return result;
}

// Do not label an undated or intraday distribution as a same-day closing value.
export function parseBreadth(doc, date) {
  if (!doc?.ok || doc.stale || doc.degraded || !Array.isArray(doc.structured)) return null;
  const row=doc.structured.find(r=>r && r["上涨"]!==undefined && r["下跌"]!==undefined);
  if (!row) return null;
  const recorded=String(row["数据日期"]||row["日期"]||doc.date||"").slice(0,10);
  if(recorded!==date) return null;
  const parse=v=>/^\d+$/.test(String(v??"").replaceAll(",",""))?Number(String(v).replaceAll(",","")):null;
  const up=parse(row["上涨"]),down=parse(row["下跌"]);
  if(up===null||down===null||up+down<1000||up+down>10000)return null;
  const amount=String(row["成交额"]||row["总成交额"]||"");
  return {date,up,down,amount:/^[\d,.]+\s*(万亿|亿|万)?元$/.test(amount)?amount:null};
}
export async function fetchSnapshot(latestDate, now = new Date()) {
  const entries = Object.entries(requestGroups);
  const results = await Promise.allSettled(entries.map(([, symbols]) => fetchMarketGroup(symbols)));
  const documents = {};
  for (const [position, result] of results.entries()) {
    const [group] = entries[position];
    if (result.status === "fulfilled") documents[group] = result.value;
    else console.warn("Market quote group unavailable", group, result.reason?.message ?? "request failed");
  }
  return buildSnapshot(documents, latestDate, now.toISOString());
}
