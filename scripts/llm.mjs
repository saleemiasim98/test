// Mette accanto al sito il motore del cervello: la libreria WebLLM e il suo lavorante.
import fs from 'node:fs';
const d = 'docs/engine/llm/';
fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(d + 'web-llm.js', fs.readFileSync('node_modules/@mlc-ai/web-llm/lib/index.js', 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/m, ''));
for (const f of ['worker.js', 'LICENSE']) fs.copyFileSync('vendor/llm/' + f, d + f);
