import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";

const ROOT = resolve(import.meta.dirname, "..");
const OUTPUT = resolve(ROOT, "output", "playwright");
const BASE_URL = "http://127.0.0.1:4174";

if (!OUTPUT.startsWith(resolve(ROOT, "output"))) throw new Error("Refusing to clean outside project output.");
await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });

const server = spawn(process.execPath, [resolve(ROOT, "node_modules", "vite", "bin", "vite.js"), "preview", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], {
  cwd: ROOT,
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});

let serverLog = "";
server.stdout.on("data", (chunk) => { serverLog += chunk.toString(); });
server.stderr.on("data", (chunk) => { serverLog += chunk.toString(); });

const waitForServer = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Preview exited early (${server.exitCode}).\n${serverLog}`);
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 200));
  }
  throw new Error(`Preview did not become ready.\n${serverLog}`);
};

const results = {
  status: "running",
  startedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  viewports: [],
  screenshots: [],
  assertions: [],
  runtimeErrors: [],
  externalRequests: [],
};

const expect = (condition, message) => {
  if (!condition) throw new Error(message);
  results.assertions.push(message);
};

const monitor = (page) => {
  page.on("console", (message) => {
    if (message.type() === "error") results.runtimeErrors.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => results.runtimeErrors.push(`pageerror: ${error.message}`));
  page.on("request", (request) => {
    if (!request.url().startsWith(`${BASE_URL}/`)) results.externalRequests.push(request.url());
  });
};

const screenshot = async (page, name) => {
  const path = resolve(OUTPUT, `${name}.png`);
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await page.waitForTimeout(50);
  await page.screenshot({ path });
  results.screenshots.push(path);
};

const assertNoHorizontalOverflow = async (page, label) => {
  const dimensions = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    body: document.body.scrollWidth,
    html: document.documentElement.scrollWidth,
  }));
  expect(dimensions.body <= dimensions.innerWidth && dimensions.html <= dimensions.innerWidth, `${label}: no horizontal overflow`);
};

const assertHeroHeadingWrapsCleanly = async (page, label) => {
  const metrics = await page.locator(".landing-copy h1").evaluate((heading) => {
    const countLines = (range) => {
      const tops = Array.from(range.getClientRects(), (rect) => Math.round(rect.top));
      return new Set(tops).size;
    };
    const lockedPhrase = heading.querySelector(".landing-title-lock");
    const headingRange = document.createRange();
    headingRange.selectNodeContents(heading);
    const lockedRange = document.createRange();
    if (lockedPhrase) lockedRange.selectNodeContents(lockedPhrase);
    return {
      headingLines: countLines(headingRange),
      lockedPhrase: lockedPhrase?.textContent ?? null,
      lockedLines: lockedPhrase ? countLines(lockedRange) : null,
    };
  });
  expect(metrics.headingLines <= 2, `${label}: hero heading uses at most two lines`);
  expect(metrics.lockedPhrase === "光下。" && metrics.lockedLines === 1, `${label}: hero heading never orphans 下。`);
};

const fillFrame = async (page) => {
  await page.getByRole("button", { name: "进入分岔室" }).click();
  await page.getByLabel("我现在必须决定什么？").fill("接受远程实习，还是继续把个人产品做完？");
  await page.getByLabel("为什么必须现在处理？").fill("对方周五前需要答复，而两条路争夺同一段精力。");
  await page.getByLabel("最晚决定日期").fill("2026-07-17");
  await page.getByLabel("不可牺牲条件 1").fill("毕业项目不能停");
  await page.getByLabel("不可牺牲条件 2").fill("每周保留两晚深度工作");
};

const addBranch = async (page, title, index, gain, cost, reversibility) => {
  await page.getByLabel("新路径名称").fill(title);
  await page.getByRole("button", { name: "加入分岔" }).click();
  await page.getByLabel(`路径 ${index} 会给我什么`).fill(gain);
  await page.getByLabel(`路径 ${index} 要我支付什么`).fill(cost);
  await page.getByLabel(`路径 ${index} 可逆性`).selectOption(reversibility);
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });

  for (const viewport of [
    { width: 1440, height: 900, name: "landing-1440x900" },
    { width: 1280, height: 820, name: "landing-1280x820-tauri-default" },
    { width: 1280, height: 800, name: "landing-1280x800" },
    { width: 1024, height: 720, name: "landing-1024x720" },
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    monitor(page);
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "把决定放到光下。" }).waitFor();
    expect((await page.locator(".app-header").count()) === 1, `${viewport.name}: one application header`);
    expect((await page.locator("aside, nav").filter({ hasText: "项目" }).count()) === 0, `${viewport.name}: no workbench sidebar`);
    await assertNoHorizontalOverflow(page, viewport.name);
    await assertHeroHeadingWrapsCleanly(page, viewport.name);
    await screenshot(page, viewport.name);
    results.viewports.push(viewport);
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  monitor(page);
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await fillFrame(page);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("forkroom.state.v1")).activeCase.phase)) === "frame", "frame autosaves locally");
  await screenshot(page, "flow-01-frame");
  await page.getByRole("button", { name: "放弃这个决定" }).click();
  await page.getByRole("dialog", { name: "放弃这个决定？" }).waitFor();
  await screenshot(page, "flow-01b-discard-confirm");
  await page.keyboard.press("Escape");
  expect((await page.getByRole("dialog", { name: "放弃这个决定？" }).count()) === 0, "Escape cancels the destructive confirmation");
  await page.getByRole("button", { name: "进入分岔" }).click();
  await addBranch(page, "接受实习", 1, "真实行业经验和协作反馈", "个人产品推进速度降低", "costly");
  await addBranch(page, "继续产品", 2, "一件完整且属于自己的作品", "错过这次行业机会", "easy");
  await screenshot(page, "flow-02-branches");
  await assertNoHorizontalOverflow(page, "branch stage");
  await page.getByRole("button", { name: "预演失败" }).click();
  await page.getByLabel("路径 1：90 天后为什么失败？").fill("会议和碎片沟通把精力耗尽，核心承诺都没有兑现。");
  await page.getByLabel("路径 1：最早预警信号").fill("连续两周没有完整深度工作块");
  await page.getByLabel("路径 2：90 天后为什么失败？").fill("闭门造车，没有真实用户愿意继续使用。");
  await page.getByLabel("路径 2：最早预警信号").fill("两周没有一次外部访谈");
  await screenshot(page, "flow-03-premortem");
  await page.getByRole("button", { name: "设计证据探针" }).click();
  await page.getByLabel("当前最大的不确定假设").fill("远程实习会吞掉所有晚间深度工作。");
  await page.getByLabel("最小行动或观察").fill("按实习作息模拟七天，并保留两个 90 分钟工作块。");
  await page.getByLabel("什么结果支持它").fill("仍能完成两个工作块且睡眠不下降");
  await page.getByLabel("什么结果反驳它").fill("取消两个工作块或睡眠连续不足");
  await page.getByLabel("时间或金钱上限").fill("7 天，0 元");
  await page.getByLabel("停止条件").fill("连续两晚睡眠少于 6 小时");
  await page.getByRole("button", { name: "开始探针" }).click();
  await screenshot(page, "flow-04-probe-running");

  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("进行中", { exact: true }).waitFor();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("forkroom.state.v1")).activeCase.probe.status)) === "running", "running probe survives reload");
  await page.getByLabel("探针真实结果").fill("七天内完成了两个工作块，平均睡眠 7.2 小时。");
  await page.getByLabel("证据让判断如何移动").selectOption("toward");
  await page.getByRole("button", { name: "记录结果" }).click();
  await page.getByRole("button", { name: "进入封存" }).click();
  await page.getByLabel("最终选择").selectOption({ label: "接受实习" });
  await page.getByLabel("为什么现在这样决定").fill("真实探针表明节奏可承受，并且行业反馈是当前最缺的证据。");
  await page.getByLabel("主动接受的代价").fill("个人产品的推进速度会降低，我接受这个速度损失。");
  await page.getByLabel("什么新证据会让我改判").fill("连续两周无法完成深度工作，或睡眠平均低于 6.5 小时。");
  await page.getByLabel("复查日期").fill("2026-08-15");
  await page.getByRole("button", { name: "封存为决策收据" }).click();
  await page.getByText("这张收据已经封存，不能原地修改。").waitFor();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("forkroom.state.v1")).activeCase)) === undefined, "sealed receipt removes active mutable case");
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("forkroom.state.v1")).receipts.length)) === 1, "sealed receipt persists once");
  await screenshot(page, "flow-05-receipt");
  await page.locator(".cabinet-button").click();
  await page.getByRole("heading", { name: "封存柜" }).waitFor();
  await screenshot(page, "flow-06-cabinet");
  await context.close();

  const branchCountContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const branchCountPage = await branchCountContext.newPage();
  monitor(branchCountPage);
  await branchCountPage.goto(BASE_URL, { waitUntil: "networkidle" });
  await fillFrame(branchCountPage);
  await branchCountPage.getByRole("button", { name: "进入分岔" }).click();
  await addBranch(branchCountPage, "接受实习", 1, "真实行业经验", "个人产品变慢", "costly");
  await addBranch(branchCountPage, "继续产品", 2, "完成自己的作品", "错过行业机会", "easy");
  await addBranch(branchCountPage, "延后决定", 3, "争取更多信息", "对方可能撤回机会", "easy");
  expect((await branchCountPage.locator(".branch-columns").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length)) === 3, "3-path grid uses three columns");
  expect((await branchCountPage.locator(".branch-stage .stage-branch-group").count()) === 3, "3-path stage renders three routes");
  await assertNoHorizontalOverflow(branchCountPage, "3-path branch stage");
  await screenshot(branchCountPage, "flow-02b-three-branches");
  await addBranch(branchCountPage, "换一个方向", 4, "重新打开可能性", "放弃已投入的路径", "one-way");
  expect((await branchCountPage.locator(".branch-columns").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length)) === 4, "4-path grid uses four columns");
  expect((await branchCountPage.locator(".branch-stage .stage-branch-group").count()) === 4, "4-path stage renders four routes");
  await assertNoHorizontalOverflow(branchCountPage, "4-path branch stage");
  await screenshot(branchCountPage, "flow-02c-four-branches");
  await branchCountContext.close();

  const keyboardContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const keyboardPage = await keyboardContext.newPage();
  monitor(keyboardPage);
  await keyboardPage.goto(BASE_URL, { waitUntil: "networkidle" });
  await fillFrame(keyboardPage);
  await keyboardPage.keyboard.press("Alt+ArrowRight");
  await keyboardPage.getByRole("heading", { name: "每条路都要付出代价。" }).waitFor();
  expect(true, "Alt+ArrowRight advances a valid phase");
  await keyboardContext.close();

  const recoveryContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const recoveryPage = await recoveryContext.newPage();
  monitor(recoveryPage);
  await recoveryPage.goto(BASE_URL, { waitUntil: "networkidle" });
  await recoveryPage.evaluate(() => localStorage.setItem("forkroom.state.v1", "{broken"));
  await recoveryPage.reload({ waitUntil: "networkidle" });
  await recoveryPage.getByRole("heading", { name: "数据没有消失，但需要你决定怎么处理。" }).waitFor();
  expect((await recoveryPage.getByLabel("原始恢复数据").inputValue()) === "{broken", "corrupt raw data remains exportable");
  await screenshot(recoveryPage, "recovery-gate");
  await recoveryContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const reducedPage = await reducedContext.newPage();
  monitor(reducedPage);
  await reducedPage.goto(BASE_URL, { waitUntil: "networkidle" });
  const reduced = await reducedPage.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  expect(reduced, "reduced-motion preference is observable by the app");
  await reducedContext.close();

  expect(results.runtimeErrors.length === 0, "no browser console or page errors");
  expect(results.externalRequests.length === 0, "zero external network requests");
  results.status = "pass";
  results.finishedAt = new Date().toISOString();
  await writeFile(resolve(OUTPUT, "report.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
} catch (error) {
  results.status = "fail";
  results.finishedAt = new Date().toISOString();
  results.failure = error instanceof Error ? error.stack ?? error.message : String(error);
  await writeFile(resolve(OUTPUT, "report.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
  throw error;
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) server.kill();
}
