import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const [baseline, candidate, fixture, output] = process.argv.slice(2).map(path => resolve(path));
if (!output) throw new Error("Provide baseline and candidate static directories, synthetic metadata, and a report directory.");

async function serve(root, port) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("../../../scripts/preview.mjs", import.meta.url))], {
    env: { ...process.env, EXPLORER_STATIC_ROOT: root, EXPLORER_PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"], windowsHide: true,
  });
  await new Promise((ok, fail) => {
    child.once("error", fail);
    child.once("exit", code => fail(new Error("Preview stopped with code " + code)));
    child.stdout.once("data", data => String(data).includes("Static preview at") ? ok() : fail(new Error("Preview did not start")));
  });
  return { child, url: "http://127.0.0.1:" + port };
}

async function record(page, action, documentNavigation = false) {
  if (!documentNavigation) await page.evaluate(() => performance.clearResourceTimings());
  const start = performance.now();
  await action();
  await page.evaluate(() => document.fonts.ready.then(() => null));
  const milliseconds = Math.round(performance.now() - start);
  const entries = await page.evaluate(includeDocument => [
    ...(includeDocument ? performance.getEntriesByType("navigation") : []),
    ...performance.getEntriesByType("resource"),
  ]
    .filter(request => new URL(request.name).origin === location.origin)
    .map(request => ({ bytes: request.transferSize, script: /\.js(?:\?|$)/.test(request.name) })), documentNavigation);
  return {
    milliseconds,
    resources: entries.length,
    transferBytes: entries.reduce((sum, request) => sum + request.bytes, 0),
    scriptTransferBytes: entries.filter(request => request.script).reduce((sum, request) => sum + request.bytes, 0),
  };
}

async function measure(browser, url, version, colorScheme, mobile) {
  const context = await browser.newContext({
    colorScheme, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false, latency: 90, downloadThroughput: 200_000, uploadThroughput: 90_000,
      });
    }
    const prefix = version + "-" + (mobile ? "mobile" : "desktop") + "-" + colorScheme;
    const cold = await record(page, async () => {
      await page.goto(url, { waitUntil: "load" });
      await page.locator("main h1").first().waitFor();
    }, true);
    await page.screenshot({ path: resolve(output, prefix + "-index.png"), fullPage: true, animations: "disabled" });
    await page.goto(url + "/methodology/");
    await page.getByLabel("Approved metadata JSON").setInputFiles(fixture);
    await page.getByText("Approved metadata loaded for this session.").waitFor();
    const navigation = page.getByRole("button", { name: "Open navigation" });
    if (await navigation.isVisible()) await navigation.click();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Datasets", exact: true }).click();
    const dataset = page.getByRole("link", { name: "Toy dataset", exact: true });
    await dataset.waitFor();
    const warm = await record(page, async () => {
      await dataset.click();
      await page.getByRole("heading", { name: "Toy dataset", exact: true }).waitFor();
      await page.getByRole("heading", { name: "Source evidence receipt" }).waitFor();
    });
    await page.screenshot({ path: resolve(output, prefix + "-dataset.png"), fullPage: true, animations: "disabled" });
    await page.goto(url + "/internals/?project=policy-shift");
    await page.getByText("Conceptual architecture walkthrough", { exact: false }).first().waitFor();
    await page.screenshot({ path: resolve(output, prefix + "-internals.png"), fullPage: true, animations: "disabled" });
    return { version, colorScheme, profile: mobile ? "mobile-4x-90ms-200kBps" : "desktop-loopback", cold, warm };
  } finally {
    await context.close();
  }
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.EXPLORER_CHROME,
  args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
});
const results = [];
try {
  for (const [version, root, port] of [["baseline", baseline, 4218], ["candidate", candidate, 4219]]) {
    const { child, url } = await serve(root, port);
    try {
      for (const colorScheme of ["light", "dark"]) {
        for (const mobile of [false, true]) results.push(await measure(browser, url, version, colorScheme, mobile));
      }
    } finally {
      child.kill();
    }
  }
} finally {
  await browser.close();
}
await writeFile(resolve(output, "measurements.json"), JSON.stringify(results, null, 2) + "\n");
