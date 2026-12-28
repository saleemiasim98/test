// Crea Secondo.html: tutto il programma, motore compreso, in un file che si apre con doppio clic.
import fs from 'node:fs';
const d = 'docs/';
// Vite copia anche il motore delle voci non compresso: qui si usa quello compresso in engine/
for (const f of fs.readdirSync(d + 'assets')) if (f.endsWith('.wasm')) fs.rmSync(d + 'assets/' + f);
let h = fs.readFileSync(d + 'index.html', 'utf8');
const js = h.match(/src="\.\/(assets\/[^"]+\.js)"/)[1], css = h.match(/href="\.\/(assets\/[^"]+\.css)"/)[1];
const b64 = (f) => fs.readFileSync(d + f).toString('base64');
h = h.replace(/<script[^>]+src=[^>]+><\/script>/, '').replace(/<link[^>]+(stylesheet|manifest|icon)[^>]*>/g, '');
h = h.replace('</head>', () => `<link rel="icon" href="data:image/svg+xml;base64,${b64('icon.svg')}"><style>${fs.readFileSync(d + css, 'utf8')}</style></head>`);
h = h.replace('</body>', () => `<script type="text/plain" id="sf-js">${b64('engine/stockfish.js')}</script><script type="text/plain" id="sf-wasm">${b64('engine/stockfish.wasm')}</script><script type="module">${fs.readFileSync(d + js, 'utf8').replace(/<\/script/g, '<\\/script')}</script></body>`);
h = h.replace('</title>', '</title><meta name="claude:search" content="Istruttore di scacchi in italiano. Si incolla il PGN di una partita, Stockfish la analizza e un istruttore a voce si ferma sui momenti chiave, fa domande, aspetta la mossa sulla scacchiera e risponde. Contiene revisione della partita, allenamento sui propri errori e profilo del giocatore.">').replace(', viewport-fit=cover', '');
fs.mkdirSync('release', { recursive: true });
fs.writeFileSync('release/Secondo.html', h);
console.log('release/Secondo.html', (h.length / 1e6).toFixed(1) + ' MB');
