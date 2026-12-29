// Stockfish 19 in Web Worker. Un gruppo di motori analizza più posizioni insieme.
import { turnOf, type Color } from './board';

/** Valutazione dal punto di vista del Bianco. `mate` positivo = il Bianco dà matto. */
export type Eval = { cp: number; mate?: number };
export type Line = { pv: string[]; ev: Eval };
export type Result = { fen: string; depth: number; lines: Line[] };
export type GoOpts = { nodes?: number; multipv?: number; onInfo?: (r: Result) => void; signal?: AbortSignal };

const MATE = 10000;
export function toEval(kind: string, n: number, turn: Color): Eval {
  const s = turn === 'w' ? 1 : -1;
  if (kind === 'mate') {
    const m = n * s;
    return { cp: (m > 0 ? 1 : -1) * (MATE - Math.min(99, Math.abs(m)) * 10), mate: m };
  }
  return { cp: n * s };
}

let source: Promise<{ js: string; wasm: string }> | null = null;
function engineSource() {
  source ??= (async () => {
    const js = document.getElementById('sf-js'), wasm = document.getElementById('sf-wasm');
    if (js && wasm) {
      // versione a file unico: il motore è dentro la pagina
      // aprendo il file con doppio clic il worker non può scaricare niente: il codice del motore gli arriva già in mano
      const shim = `const B=Uint8Array.from(atob(${JSON.stringify(wasm.textContent!.trim())}),c=>c.charCodeAt(0));self.fetch=async()=>new Response(B,{headers:{'content-type':'application/wasm'}});\n`;
      return { js: URL.createObjectURL(new Blob([shim, atob(js.textContent!.trim())], { type: 'text/javascript' })), wasm: 'stockfish.wasm' };
    }
    const base = new URL('.', document.baseURI).href;
    return { js: base + 'engine/stockfish.js', wasm: base + 'engine/stockfish.wasm' };
  })();
  return source;
}

type Job = { fen: string; o: GoOpts; ok: (r: Result) => void; ko: (e: Error) => void; lines: Line[]; depth: number };

export class Engine {
  private w: Worker | null = null;
  private job: Job | null = null;
  private queue: Job[] = [];
  private multipv = 0;
  private boot: Promise<void>;
  constructor(private onIdle: () => void = () => {}) {
    this.boot = this.start();
  }
  private async start() {
    const s = await engineSource();
    await new Promise<void>((ok, ko) => {
      const w = new Worker(`${s.js}#${encodeURIComponent(s.wasm)}`);
      const t = setTimeout(() => ko(new Error('Il motore non si è avviato')), 30000);
      w.onerror = (e) => ko(new Error(e.message || 'Il motore non si è avviato'));
      w.onmessage = (e) => {
        const l = String(e.data);
        if (l.startsWith('readyok')) {
          clearTimeout(t);
          ok();
        } else this.read(l);
      };
      w.postMessage('uci');
      w.postMessage('setoption name Hash value 16');
      w.postMessage('isready');
      this.w = w;
    });
  }
  get free() {
    return !this.job && !this.queue.length;
  }
  go(fen: string, o: GoOpts = {}) {
    return new Promise<Result>((ok, ko) => {
      const j: Job = { fen, o, ok, ko, lines: [], depth: 0 };
      this.queue.push(j);
      o.signal?.addEventListener('abort', () => {
        if (this.job === j) this.w?.postMessage('stop');
        else if (this.queue.includes(j)) {
          this.queue = this.queue.filter((x) => x !== j);
          ko(new DOMException('interrotto', 'AbortError'));
        }
      });
      this.next();
    });
  }
  private async next() {
    if (this.job || !this.queue.length) return;
    const j = (this.job = this.queue.shift()!);
    try {
      await this.boot;
    } catch (e) {
      this.job = null;
      j.ko(e as Error);
      this.next();
      return;
    }
    if (j.o.signal?.aborted) {
      this.job = null;
      j.ko(new DOMException('interrotto', 'AbortError'));
      return void this.next();
    }
    const mpv = j.o.multipv ?? 1;
    if (mpv !== this.multipv) this.w!.postMessage(`setoption name MultiPV value ${(this.multipv = mpv)}`);
    this.w!.postMessage('position fen ' + j.fen);
    this.w!.postMessage('go nodes ' + (j.o.nodes ?? 60000));
  }
  private read(l: string) {
    const j = this.job;
    if (!j) return;
    if (l.startsWith('info') && l.includes(' pv ') && !l.includes('bound')) {
      const m = l.match(/ depth (\d+) .*?multipv (\d+) .*?score (cp|mate) (-?\d+).*? pv (.+)/);
      if (!m) return;
      j.depth = +m[1];
      j.lines[+m[2] - 1] = { pv: m[5].trim().split(' '), ev: toEval(m[3], +m[4], turnOf(j.fen)) };
      if (+m[2] === 1 && j.o.onInfo && !j.o.signal?.aborted) j.o.onInfo({ fen: j.fen, depth: j.depth, lines: j.lines.filter(Boolean) });
    } else if (l.startsWith('bestmove')) {
      this.job = null;
      if (j.o.signal?.aborted) j.ko(new DOMException('interrotto', 'AbortError'));
      else j.ok({ fen: j.fen, depth: j.depth, lines: j.lines.filter(Boolean) });
      this.next();
      if (this.free) this.onIdle();
    }
  }
}

export interface Analyst {
  go(fen: string, o?: GoOpts): Promise<Result>;
}

export class Pool implements Analyst {
  private engines: Engine[] = [];
  private wait: (() => void)[] = [];
  constructor(private max: number) {}
  async go(fen: string, o: GoOpts = {}): Promise<Result> {
    for (;;) {
      if (o.signal?.aborted) throw new DOMException('interrotto', 'AbortError');
      let e = this.engines.find((x) => x.free);
      if (!e && this.engines.length < this.max) this.engines.push((e = new Engine(() => this.wait.shift()?.())));
      if (e) return e.go(fen, o);
      await new Promise<void>((r) => this.wait.push(r));
    }
  }
}

let pool: Pool | null = null;
let live: Engine | null = null;
export const getPool = () => (pool ??= new Pool(Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1))));
/** Motore dedicato alla posizione sotto gli occhi: risponde anche mentre il gruppo lavora. */
export const getLive = () => (live ??= new Engine());
let watch: Engine | null = null;
/** Motore della scheda Analisi: continua a pensare finché resti sulla posizione. */
export const getWatch = () => (watch ??= new Engine());
