import {cp, readFile, rm, writeFile} from "node:fs/promises";

const front = new URL("../web/", import.meta.url);
const output = new URL("../dist/", import.meta.url);
const state = JSON.parse(await readFile(new URL("../data/market.json", import.meta.url), "utf8"));
const home = await readFile(new URL("index.html", front), "utf8");
const snapshotMarker = "<!-- closing-snapshot -->";
if (!home.includes(snapshotMarker)) throw new Error("找不到首页收盘快照入口");

await rm(output, {force: true, recursive: true});
await cp(front, output, {recursive: true});
const data = JSON.stringify(state).replaceAll("<", "\\u003c");
const page = home.replace(snapshotMarker, () =>
  '<script id="closing-snapshot" type="application/json">' + data + "</script>");
await writeFile(new URL("index.html", output), page);
await writeFile(new URL("market.json", output), JSON.stringify(state) + "\n");
console.log("已构建 GitHub Pages 版本，收盘数据日期 " + state.snapshot.date);
