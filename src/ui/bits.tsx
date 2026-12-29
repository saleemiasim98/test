import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Cls, Game } from '../core/game';
import { CLS } from '../core/words';
import { foeName, myRating } from '../core/coach';

export const Mark = ({ c }: { c: Cls }) => <b class={'mark c-' + c} title={CLS[c].name}>{CLS[c].mark}</b>;
export const day = (s: number) => (s ? new Date(s * 1000).toLocaleDateString('it', { day: 'numeric', month: 'short', ...(new Date(s * 1000).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }) : '');
export const RES = { win: 'Vinta', loss: 'Persa', draw: 'Patta' } as const;
export const Res = ({ g }: { g: Game }) => <span class={'res ' + (g.outcome ?? 'none')}>{g.outcome ? RES[g.outcome] : /^[01]/.test(g.result) ? g.result.replace('1/2-1/2', '½–½') : ''}</span>;
export const versus = (g: Game) => (g.me ? foeName(g) : `${g.white} – ${g.black}`);
export { myRating };

const ICON: Record<string, string> = {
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
