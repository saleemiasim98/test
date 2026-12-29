import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Cls, Game } from '../core/game';
import { CLS } from '../core/words';
import { foeName, myRating } from '../core/coach';
import { pieceUrl } from './Board';

export const Mark = ({ c }: { c: Cls }) => <b class={'mark c-' + c} title={CLS[c].name}>{CLS[c].mark}</b>;
export const day = (s: number) => (s ? new Date(s * 1000).toLocaleDateString('it', { day: 'numeric', month: 'short', ...(new Date(s * 1000).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }) : '');
export const RES = { win: 'Vinta', loss: 'Persa', draw: 'Patta' } as const;
export const Res = ({ g }: { g: Game }) => <span class={'res ' + (g.outcome ?? 'none')}>{g.outcome ? RES[g.outcome] : /^[01]/.test(g.result) ? g.result.replace('1/2-1/2', '½–½') : ''}</span>;
export const versus = (g: Game) => (g.me ? foeName(g) : `${g.white} – ${g.black}`);
export { myRating };

const ICON: Record<string, string> = {
  oggi: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', gioca: 'M9 20h8M10 20c0-4 2-5 2-8-2 1-4 2-6 1 0-4 4-8 8-9l1 2c3 2 3 8 1 14', problemi: 'M4 5h6a2 2 0 104 0h6v6a2 2 0 100 4v5h-6a2 2 0 10-4 0H4v-5a2 2 0 100-4z', impara: 'M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14',
  partite: 'M4 6h16M4 12h16M4 18h16', analisi: 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L20 20', progressi: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7', altro: 'M5 12h.01M12 12h.01M19 12h.01',
  star: 'M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z', flag: 'M6 21V4h11l-2 4 2 4H6', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', ok: 'M5 13l4 4L19 7', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3', heart: 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0112 7a4.500 4.500 0 019 1.500C21 12 19 15 12 20z', people: 'M9 5a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5.500a3 3 0 010 6M17 14c2.500.500 4 2.500 4 6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  x: 'M6 6l12 12M18 6L6 18', gear: 'M12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4zM19 12l2-1.5-1.8-3.2-2.4.8-1.6-1L14.7 4.6h-3.6l-.6 2.5-1.6 1-2.4-.8L4.700 10.500 6.500 12l-1.800 1.500 1.800 3.200 2.400-.8 1.600 1 .6 2.500h3.600l.5-2.500 1.600-1 2.400.8L21 13.500z',
  retry: 'M5 12a7 7 0 107-7H6M9 2L6 5l3 3', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0012 3z', undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 015 5v2',
  mic: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4',
  talk: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5',
  first: 'M6 5v14M19 5l-9 7 9 7z', prev: 'M16 5l-9 7 9 7z', next: 'M8 5l9 7-9 7z', last: 'M18 5v14M5 5l9 7-9 7z', flip: 'M7 4v14l-3-3M17 20V6l3 3',
  play: 'M8 5l11 7-11 7z', stop: 'M7 7h10v10H7z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z', back: 'M10 5l-6 7 6 7M4 12h16',
  sword: 'M5 19l4-4M14 4h6v6L9 21l-6-6z', sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6', mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4', sync: 'M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5',
};
export const Icon = ({ n }: { n: keyof typeof ICON | string }) => (
  <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[n]} fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" /></svg>
);
export const Bar = ({ v, tone = '' }: { v: number; tone?: string }) => <span class={'meter ' + tone}><i style={{ width: Math.max(0, Math.min(100, v)) + '%' }} /></span>;
export const Empty = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <div class="empty"><h2>{title}</h2>{children}</div>
);
export function useKeys(map: Record<string, () => void>, deps: unknown[]) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const h = map[e.key];
      if (h) e.preventDefault(), h();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, deps);
}
export function useWide(px = 900) {
  const q = `(min-width:${px}px)`, [w, set] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q), f = () => set(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return w;
}

/** Medaglione: un pezzo su un fondo tenue. */
export const Medal = ({ p, tone = 0, big }: { p: string; tone?: number; big?: boolean }) => <span class={`medal t${tone % 6}${big ? ' big' : ''}`} aria-hidden="true"><img src={pieceUrl(p)} alt="" /></span>;
export const Ring = ({ v, children }: { v: number; children?: ComponentChildren }) => (
  <span class="ringed"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle class="v" cx="22" cy="22" r="19" stroke-dasharray={`${Math.max(0, Math.min(1, v)) * 119.4} 120`} /></svg><b>{children}</b></span>
);
export const clockText = (ms: number) => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1).replace('.', ',') : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
