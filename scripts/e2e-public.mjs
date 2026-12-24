import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://localhost:3103";
const shots = process.env.SHOT_DIR;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.BROWSER_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const out = { steps: [], errors: [] };
page.on("pageerror", (error) => out.errors.push(String(error)));

const step = async (name, fn) => {
  try {
    await fn();
    if (shots) await page.screenshot({ path: `${shots}/${out.steps.length}.png` });
    out.steps.push({ name, ok: true });
  } catch (error) {
    out.steps.push({ name, ok: false, error: String(error).slice(0, 400) });
    process.exitCode = 1;
  }
};

const search = async (text) => {
  await page.goto(base);
  await page.getByLabel(/Program adı/).fill(text);
  await page.getByRole("button", { name: "Ara", exact: true }).click();
};

const noDeveloperUi = async () => {
  const text = await page.locator("header, main > :not(section), footer").allInnerTexts();
  const found = text.join("\n").match(/token|commit|issue|branch|\bdal(lar)?\b/i);
  if (found) throw new Error(`developer UI still visible: ${found[0]}`);
};

await step("home has no token screen", async () => {
  await page.goto(base);
  await page.getByLabel(/Program adı/).waitFor();
  await noDeveloperUi();
});

await step("search by name, open project", async () => {
  await search("obs studio");
  await page.locator('a[href*="repo=obs-studio"]').first().click();
  await page.waitForURL(/\/repo\?/);
  await page.getByRole("heading", { level: 1, name: "obs-studio" }).waitFor();
});

await step("Windows visitor gets a Windows download", async () => {
  const link = page.getByRole("link", { name: "Windows için indir" });
  await link.waitFor();
  out.download = await link.getAttribute("href");
  if (!/^https:\/\/github\.com\/obsproject\/obs-studio\/releases\/download\/.+\.(exe|msi|zip)$/i.test(out.download)) {
    throw new Error(`unexpected download: ${out.download}`);
  }
  await page.locator(".readme").waitFor();
  await noDeveloperUi();
});

await step("the download button really downloads", async () => {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.getByRole("link", { name: "Windows için indir" }).click(),
  ]);
  out.downloadedAs = download.suggestedFilename();
  await download.cancel();
});

await step("other files open", async () => {
  await page.getByText("Diğer cihazlar ve dosyalar").click();
  await page.getByRole("heading", { name: "Mac", exact: true }).first().waitFor();
});

await step("pasted link opens a project without releases", async () => {
  await search("https://github.com/octocat/Hello-World");
  await page.getByText("Hazır indirme yok").waitFor();
});

await step("a link submitted before the script loads still opens", async () => {
  await page.goto(`${base}/?q=${encodeURIComponent("https://github.com/octocat/Hello-World")}`);
  await page.waitForURL(/\/repo\?owner=octocat&repo=Hello-World/);
});

await step("a new search keeps keyboard focus", async () => {
  await page.goto(`${base}/?q=vlc`);
  const box = page.getByLabel(/Program adı/);
  await page.getByText(/proje listelendi/).waitFor();
  if ((await box.inputValue()) !== "vlc") throw new Error("search text not shown");
  await box.fill("audacity");
  await box.press("Enter");
  await page.waitForURL(/q=audacity/);
  await page.locator('a[href*="repo=audacity"]').first().waitFor();
  if (!(await box.evaluate((el) => el === document.activeElement))) {
    throw new Error("focus lost");
  }
});

await step("unknown project shows an error", async () => {
  await page.goto(`${base}/repo?owner=octocat&repo=yok-boyle-bir-proje`);
  await page.getByText("Bu proje bulunamadı", { exact: false }).waitFor();
});

await step("phone width does not overflow", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/repo?owner=obsproject&repo=obs-studio`);
  await page.locator(".readme").waitFor();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  if (overflow > 0) throw new Error(`page is ${overflow}px too wide`);
});

console.log(JSON.stringify(out, null, 2));
await browser.close();
