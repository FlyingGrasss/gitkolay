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

// GitHub's API is faked so that testing never uses up the real request limit.
const repo = (owner, name) => ({
  id: name.length,
  name,
  full_name: `${owner}/${name}`,
  owner: { login: owner, avatar_url: `${base}/icon.svg` },
  description: `${name} test description`,
  homepage: null,
  updated_at: "2026-12-01T00:00:00Z",
  html_url: `https://github.com/${owner}/${name}`,
  stargazers_count: 1234,
});
const release = (version, id) => ({
  id,
  name: `OBS Studio ${version}`,
  tag_name: version,
  html_url: "",
  prerelease: /beta/.test(version),
  published_at: "2026-11-22T00:00:00Z",
  created_at: "2026-11-22T00:00:00Z",
  assets: ["Windows-x64-Installer.exe", "macOS-Apple.dmg", "macOS-Intel.dmg"].map(
    (suffix, index) => ({
      id: id * 10 + index,
      name: `OBS-Studio-${version}-${suffix}`,
      size: 193776845,
      browser_download_url: `https://github.com/obsproject/obs-studio/releases/download/${version}/OBS-Studio-${version}-${suffix}`,
    }),
  ),
});
const releases = ["33.1.0-beta1", "33.0.3", "33.0.2", "33.0.1", "33.0.0", "32.1.0", "32.0.4", "32.0.3", "32.0.2", "32.0.1"].map(release);
const answers = {
  "/repos/obsproject/obs-studio": repo("obsproject", "obs-studio"),
  "/repos/obsproject/obs-studio/releases": releases,
  "/repos/octocat/Hello-World": repo("octocat", "Hello-World"),
  "/repos/octocat/Hello-World/releases": [],
};

let calls = [];
let limited = false;
await page.route("https://api.github.com/**", async (route) => {
  const url = new URL(route.request().url());
  if (route.request().method() !== "OPTIONS") calls.push(url.pathname);

  const reply = (status, body) =>
    route.fulfill({
      status,
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-expose-headers": "*",
        "x-ratelimit-remaining": limited ? "0" : "50",
        "x-ratelimit-reset": "1798135800",
      },
    });

  if (limited) return reply(403, { message: "API rate limit exceeded" });
  if (url.pathname === "/search/repositories") {
    const sent = url.searchParams.get("q");
    if (!sent.endsWith(" fork:true")) out.errors.push(`forks hidden: ${sent}`);
    const query = sent.replace(" fork:true", "");
    return reply(200, {
      items: [query === "obs studio" ? repo("obsproject", "obs-studio") : repo(query, query)],
    });
  }
  if (url.pathname.endsWith("/readme")) {
    return reply(200, '<div id="readme" data-path="README.md"><h1>About</h1><p>Text</p></div>');
  }
  const answer = answers[url.pathname];
  return answer ? reply(200, answer) : reply(404, { message: "Not Found" });
});

const step = async (name, fn) => {
  try {
    calls = [];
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
const expectCalls = (...expected) => {
  if (calls.join() !== expected.join()) {
    throw new Error(`expected requests [${expected}], got [${calls}]`);
  }
};
const windowsLink = page.getByRole("link", { name: "Windows için indir" });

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

await step("a project opened from search costs one request", async () => {
  await search("obs studio");
  await page.locator('a[href*="repo=obs-studio"]').first().click();
  await page.getByRole("heading", { level: 1, name: "obs-studio" }).waitFor();
  await windowsLink.waitFor();
  await page.waitForTimeout(500);
  expectCalls("/search/repositories", "/repos/obsproject/obs-studio/releases");
  await noDeveloperUi();
});

await step("the download button really downloads", async () => {
  out.download = await windowsLink.getAttribute("href");
  if (!out.download.endsWith("/33.0.3/OBS-Studio-33.0.3-Windows-x64-Installer.exe")) {
    throw new Error(`unexpected download: ${out.download}`);
  }
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    windowsLink.click(),
  ]);
  await download.cancel();
});

await step("other files open", async () => {
  await page.getByText("Diğer cihazlar ve dosyalar").click();
  await page.getByRole("heading", { name: "Mac", exact: true }).first().waitFor();
});

await step("the description loads on scroll", async () => {
  await page.locator("footer").scrollIntoViewIfNeeded();
  await page.locator(".readme").waitFor();
  expectCalls("/repos/obsproject/obs-studio/readme");
});

await step("reopening a project costs nothing", async () => {
  await page.reload();
  await windowsLink.waitFor();
  await page.waitForTimeout(500);
  expectCalls();
});

await step("an old answer is used when the limit is reached", async () => {
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      const entry = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...entry, time: 0 }));
    }
  });
  limited = true;
  await page.reload();
  await windowsLink.waitFor();
  if (calls.length === 0) throw new Error("did not ask GitHub again");
});

await step("a new project at the limit links to GitHub", async () => {
  await page.goto(`${base}/repo?owner=videolan&repo=vlc`);
  const href = await page
    .getByRole("link", { name: "Beklemeden GitHub'dan indir" })
    .getAttribute("href");
  if (href !== "https://github.com/videolan/vlc/releases") throw new Error(href);
});
limited = false;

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

await step("the tab title follows the project", async () => {
  const titled = (text) =>
    page.waitForFunction((expected) => document.title === expected, text);
  const project = "obs-studio indir — GitKolay";
  await search("obs studio");
  await page.locator('a[href*="repo=obs-studio"]').first().click();
  await titled(project);
  await page.waitForTimeout(1000);
  await titled(project);
  await page.getByRole("link", { name: "Yeni arama" }).click();
  await titled("GitKolay — GitHub'dan kolayca indirin");
});

await step("link previews have text and an image", async () => {
  await page.goto(base);
  const meta = (key) =>
    page.locator(`meta[property="${key}"], meta[name="${key}"]`).first().getAttribute("content");
  out.preview = {
    title: await meta("og:title"),
    description: await meta("og:description"),
    image: await meta("og:image"),
    card: await meta("twitter:card"),
  };
  const image = await page.request.get(base + new URL(out.preview.image).pathname);
  if (!image.ok() || !image.headers()["content-type"].startsWith("image/png")) {
    throw new Error(`preview image: ${image.status()}`);
  }
  for (const path of ["/robots.txt", "/sitemap.xml"]) {
    const file = await page.request.get(base + path);
    if (!file.ok()) throw new Error(`${path}: ${file.status()}`);
  }
});

await step("unknown project shows an error", async () => {
  await page.goto(`${base}/repo?owner=octocat&repo=yok-boyle-bir-proje`);
  await page.getByText("Bu proje bulunamadı", { exact: false }).waitFor();
});

await step("phone width does not overflow", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/repo?owner=obsproject&repo=obs-studio`);
  await windowsLink.waitFor();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  if (overflow > 0) throw new Error(`page is ${overflow}px too wide`);
});

if (out.errors.length > 0) process.exitCode = 1;
console.log(JSON.stringify(out, null, 2));
await browser.close();
