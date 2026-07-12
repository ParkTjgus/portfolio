// PDF -> static image website (each page rendered to PNG, exact design)
const fs = require("fs");
const path = require("path");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const { createCanvas } = require("@napi-rs/canvas");

const PDF = path.join(__dirname, "portfolio.pdf");
const OUT_HTML = path.join(__dirname, "index.html");
const IMG_DIR = path.join(__dirname, "pages");
const SCALE = 2.5; // 72dpi * 2.5 = 180dpi, 선명하게
const ONLY_FIRST = process.argv.includes("--first");

class NodeCanvasFactory {
  create(w, h) {
    const canvas = createCanvas(w, h);
    return { canvas, context: canvas.getContext("2d") };
  }
  reset(cc, w, h) {
    cc.canvas.width = w;
    cc.canvas.height = h;
  }
  destroy(cc) {
    cc.canvas.width = 0;
    cc.canvas.height = 0;
  }
}

(async () => {
  fs.mkdirSync(IMG_DIR, { recursive: true });
  const data = new Uint8Array(fs.readFileSync(PDF));
  const canvasFactory = new NodeCanvasFactory();
  const doc = await pdfjs.getDocument({ data, canvasFactory }).promise;
  const total = doc.numPages;
  const last = ONLY_FIRST ? 1 : total;
  console.log(`pages: ${total}, rendering: ${last} @ scale ${SCALE}`);

  const pages = [];
  for (let n = 1; n <= last; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: SCALE });
    const { canvas, context } = canvasFactory.create(viewport.width, viewport.height);
    await page.render({ canvasContext: context, viewport, canvasFactory }).promise;
    const png = canvas.toBuffer("image/png");
    const file = `page-${String(n).padStart(2, "0")}.png`;
    fs.writeFileSync(path.join(IMG_DIR, file), png);
    const base = page.getViewport({ scale: 1 });
    pages.push({ file, w: Math.round(base.width), h: Math.round(base.height) });
    console.log(`  page ${n}: ${file}, ${(png.length / 1024).toFixed(0)} KB`);
    page.cleanup();
  }

  const imgs = pages
    .map(
      (p) =>
        `  <img class="page" src="pages/${p.file}" width="${p.w}" height="${p.h}" alt="포트폴리오 ${p.file}" loading="lazy" />`
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>박서현 | 프론트엔드 개발자 포트폴리오</title>
<meta name="description" content="박서현 프론트엔드(React·Next.js) 개발자 포트폴리오" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #e9eaed; padding: 24px 12px; display: flex; flex-direction: column; align-items: center; gap: 18px; }
  .page {
    width: 100%;
    max-width: 900px;
    height: auto;
    background: #fff;
    box-shadow: 0 6px 22px rgba(0,0,0,0.16);
    border-radius: 6px;
  }
</style>
</head>
<body>
${imgs}
</body>
</html>
`;

  fs.writeFileSync(OUT_HTML, html);
  console.log(`\nwrote ${OUT_HTML} (${pages.length} pages)`);
})().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
