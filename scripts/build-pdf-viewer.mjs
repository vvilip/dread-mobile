import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');

const lib = read('node_modules/pdfjs-dist/legacy/build/pdf.min.mjs');
const worker = read('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs');
const transpile = (path) =>
  ts
    .transpileModule(read(path), {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace(/^export \{\};?$/gm, '')
    .replace(/^export /gm, '');
const geometry = ['src/lib/pdfGeometry.ts', 'src/lib/quoteAnchor.ts'].map(transpile).join('\n');
const runtime = read('scripts/pdf-viewer/runtime.js');
const css = read('scripts/pdf-viewer/viewer.css');

const scriptSafe = (source) => source.replace(/<\/script/gi, '<\\/script');
if (/<\/script/i.test(lib)) throw new Error('pdf.js library contains a closing script tag');

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=5, user-scalable=yes">
<style>${css}</style>
</head>
<body>
<div id="scroller"></div>
<script type="module">${lib}</script>
<script type="module">
const PDF_WORKER_SOURCE = ${scriptSafe(JSON.stringify(worker))};
${scriptSafe(geometry)}
${scriptSafe(runtime)}
</script>
</body>
</html>
`;

const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
const out = `export const PDF_VIEWER_VERSION = '${version}';\nexport const PDF_VIEWER_HTML = ${JSON.stringify(html)};\n`;
writeFileSync(join(root, 'src/components/reader/pdfViewerHtml.generated.ts'), out);
console.log(`pdf viewer ${version}: ${(out.length / 1024 / 1024).toFixed(2)} MB`);
