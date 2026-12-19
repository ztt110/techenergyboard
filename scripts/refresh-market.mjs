import {readFile, rename, writeFile} from "node:fs/promises";
import {fetchSnapshot, latestEligibleDate} from "./snapshot.mjs";

const currentFile = new URL("../data/market.json", import.meta.url);
const pendingFile = new URL("../data/market.json.tmp", import.meta.url);
const reserveApi = "https://china-tech-energy-board.beaminghippo5.chatgpt.site/api/market";
const now = new Date();
const target = latestEligibleDate(now);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function accepted(snapshot) {
  return datePattern.test(snapshot?.date)
    && snapshot.date <= target
    && Array.isArray(snapshot.dates)
    && snapshot.dates.length === 5
    && snapshot.dates.at(-1) === snapshot.date
    && snapshot.dates.every((date, index, dates) => datePattern.test(date) && (!index || date > dates[index - 1]))
    && snapshot.indices?.length === 4
    && snapshot.indices.every(index => index.values?.length === 5 && index.values.every(Number.isFinite))
    && snapshot.stocks?.length === 7
    && snapshot.stocks.every(stock => stock.values?.length === 5)
    && snapshot.sectors?.length === 3
    && snapshot.hongKong?.length === 2;
}

async function fromReserve() {
  const response = await fetch(reserveApi, {
    headers: {Accept: "application/json"},
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("备用行情接口 HTTP " + response.status);
  const market = await response.json();
  if (!accepted(market.snapshot)) throw new Error("备用行情日期或结构无法核对");
  return market.snapshot;
}

function prefer(candidate, prior) {
  return candidate.date > prior.date || (candidate.date === prior.date && candidate.complete && !prior.complete)
    ? candidate : prior;
}

const storedText = await readFile(currentFile, "utf8");
const prior = JSON.parse(storedText);
if (!accepted(prior.snapshot)) throw new Error("已保存的行情日期或结构无法核对");

if (prior.snapshot.date === target && prior.snapshot.complete && prior.status === "current") {
  console.log("已有 " + target + " 收盘行情");
} else {
  let snapshot = prior.snapshot;
  let received = false;
  try {
    const next = await fetchSnapshot(target, now);
    if (!accepted(next)) throw new Error("行情日期或结构无法核对");
    snapshot = prefer(next, snapshot);
    received = true;
  } catch (error) {
    console.warn("主要行情源取数失败", error.message);
  }

  if (snapshot.date < target || !snapshot.complete) {
    try {
      snapshot = prefer(await fromReserve(), snapshot);
      received = true;
    } catch (error) {
      console.warn("备用行情源取数失败", error.message);
    }
  }

  const status = snapshot.date === target
    ? (snapshot.complete ? "current" : "partial")
    : (received ? "waiting" : "unavailable");
  const document = {snapshot, status, checkedFor: target};
  const nextText = JSON.stringify(document, null, 2) + "\n";
  if (nextText !== storedText) {
    await writeFile(pendingFile, nextText);
    await rename(pendingFile, currentFile);
  }
  console.log("收盘数据日期 " + snapshot.date + "，检查日期 " + target + "，状态 " + status);
}
