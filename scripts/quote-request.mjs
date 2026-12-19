import {execFile} from "node:child_process";
import {promisify} from "node:util";

const execute = promisify(execFile);

export async function fetchQuoteJson(url, timeoutSeconds) {
  const {stdout} = await execute("curl", [
    "--fail", "--silent", "--show-error", "--max-time", String(timeoutSeconds),
    "--proto", "=https", "--header", "Accept: application/json", String(url)
  ], {maxBuffer: 2 * 1024 * 1024});
  return JSON.parse(stdout);
}
