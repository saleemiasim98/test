import { useEffect, useMemo, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import type { Color } from '../core/board';
import { sayMove, type Demo } from '../core/words';
import { knockSan } from './audio';

export type Step = { fen: string; uci: string; text: string; san: string };
export function useSteps(d: Demo | null, me: Color): Step[] {
  return useMemo(() => {
    if (!d) return [];
    const out: Step[] = [], c = new Chess(d.start);
    for (const u of d.ucis) {
      const text = sayMove(c.fen(), u, me);
      try {
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' });
        out.push({ fen: c.fen(), uci: u, text, san: m.san });
      } catch { break; }
    }
    return out;
  }, [d, me]);
}
/** Fa scorrere da sola una sequenza di mosse. `at` = quante mosse sono già sulla scacchiera. */
export function useDemo(d: Demo | null, me: Color) {
  // la posizione raggiunta vale solo per la sequenza a cui appartiene
  const steps = useSteps(d, me), [st, setSt] = useState<{ d: Demo | null; at: number; auto: boolean }>({ d, at: 0, auto: true });
  const at = st.d === d ? Math.min(st.at, steps.length) : 0, auto = st.d === d ? st.auto : true;
  const setAt = (n: number, a = auto) => setSt({ d, at: n, auto: a });
  useEffect(() => {
    if (!d || !auto || at >= steps.length) return;
    const t = setTimeout(() => (knockSan(steps[at].san), setAt(at + 1)), at === 0 ? 650 : 1500);
    return () => clearTimeout(t);
  }, [d, at, auto, steps]);
  return { steps, at, fen: d ? (at ? steps[at - 1].fen : d.start) : '', uci: at ? steps[at - 1].uci : null, done: at >= steps.length, jump: (n: number) => setAt(n, false), replay: () => setAt(0, true) };
}
export function DemoSteps({ demo, title, tone, onClose, close = 'Torna alla partita' }: { demo: ReturnType<typeof useDemo>; title: string; tone: string; onClose: () => void; close?: string }) {
  return (
    <div class={'demo ' + tone}>
      <h2>{title}</h2>
      <ol>
        {demo.steps.map((s, i) => (
          <li key={i} class={i === demo.at - 1 ? 'on' : i < demo.at ? 'past' : ''}><button onClick={() => demo.jump(i + 1)}>{s.text}</button></li>
        ))}
      </ol>
      <div class="row"><button class="btn" onClick={demo.replay}>Rivedi</button><button class="btn main" onClick={onClose}>{close}</button></div>
    </div>
  );
}
