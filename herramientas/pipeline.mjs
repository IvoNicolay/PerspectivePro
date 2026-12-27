// Arma borradorpipeline.pdf desde documentos/pipeline.html. Uso: node herramientas/pipeline.mjs [salida.pdf]
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const n = await chromium.launch({ channel: 'chromium' });
try {
  const p = await n.newPage();
  await p.goto(pathToFileURL(resolve('documentos/pipeline.html')).href, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: process.argv[2] ?? 'borradorpipeline.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true, outline: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;padding:0 18mm;font:7.5pt monospace;color:#6B6A65;display:flex;justify-content:space-between"><span>PerspectivePro, flujo de producción. Versión 2</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>' });
} finally { await n.close(); }
