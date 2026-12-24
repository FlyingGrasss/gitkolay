// Draws the link preview and the phone icon. Run again after changing them.
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH || undefined,
});

const draw = async (path, width, height, body) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0 }
      body { width: ${width}px; height: ${height}px; background: #fff; color: #18181b;
        font-family: "Segoe UI", Roboto, Arial, sans-serif }
    </style>${body}`,
  );
  await page.screenshot({ path });
  await page.close();
};

await draw(
  "src/app/opengraph-image.png",
  1200,
  630,
  `<div style="height:100%;padding:80px;display:flex;flex-direction:column;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:24px;font-size:44px;font-weight:600">
      <span style="width:80px;height:80px;border-radius:20px;background:#18181b;color:#fff;display:grid;place-items:center;font-weight:700">G</span>
      GitKolay
    </div>
    <div>
      <h1 style="font-size:88px;line-height:1.1;font-weight:600;letter-spacing:-2px">GitHub'dan<br>kolayca indirin</h1>
      <p style="margin-top:28px;font-size:36px;color:#71717a">Programı bulun, cihazınıza uygun dosyayı indirin.</p>
    </div>
  </div>`,
);

await draw(
  "src/app/apple-icon.png",
  180,
  180,
  `<div style="height:100%;background:#18181b;color:#fff;display:grid;place-items:center;font-size:104px;font-weight:700">G</div>`,
);

await browser.close();
