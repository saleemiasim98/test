import './fonts.css';
import './style.css';
import { render } from 'preact';
import { inClaude } from './platform';
import { cleanNick, connect } from './ui/Home';
import { App } from './ui/App';
import { watch } from './update';
import { boot, lastSync, nick, openText, sync, analyzeMany, mine } from './store';

render(<App />, document.getElementById('app')!);
boot().then(async () => {
  // aperto dal menu Condividi del telefono
  const q = new URLSearchParams(location.search), shared = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join(' ');
  const who = cleanNick(q.get('nick') ?? '');
  if (who && !inClaude) {
    history.replaceState(null, '', location.pathname + location.hash);
    await connect(who);
  } else if (shared) {
    history.replaceState(null, '', location.pathname + location.hash);
    await openText(shared);
  } else if (!inClaude && nick.value && Date.now() - lastSync.value > 10 * 60e3 && navigator.onLine) {
    if (await sync()) analyzeMany(mine.value.slice(0, 10).map((g) => g.id));
  }
});
watch();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !inClaude) navigator.serviceWorker.register('sw.js').catch(() => {});
