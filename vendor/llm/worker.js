// Il cervello in disparte, così la scacchiera non si blocca mentre pensa.
import { MLCEngine } from './web-llm.js';
let engine = null, line = Promise.resolve(), newest = 0;
const say = (m) => self.postMessage(m);
self.onmessage = ({ data: m }) => {
  if (m.t === 'load') void load(m.model);
  if (m.t === 'stop') { newest++; engine?.interruptGenerate(); }
  if (m.t === 'ask') { const mine = ++newest; engine?.interruptGenerate(); line = line.then(() => ask(m, () => mine === newest)); }
};
async function load(model) {
  try {
    engine = new MLCEngine({ appConfig: { model_list: [model] }, initProgressCallback: (p) => say(/fetch/i.test(p.text) ? { t: 'get', part: p.progress } : { t: 'wake' }) });
    await engine.reload(model.model_id);
    // la prima risposta prepara la scheda video e ci mette qualche secondo: meglio farlo adesso
    await engine.chat.completions.create({ messages: [{ role: 'user', content: 'Ciao' }], max_tokens: 1 });
    say({ t: 'ready' });
  } catch (e) { say({ t: 'fail', why: String((e && e.message) || e) }); }
}
async function ask(m, live) {
  if (!live()) return say({ t: 'end', id: m.id, why: 'fermato' });
  try {
    const s = await engine.chat.completions.create({ messages: m.messages, stream: true, temperature: 0.4, top_p: 0.9, max_tokens: 170, frequency_penalty: 0.3 });
    for await (const c of s) { const text = c.choices[0]?.delta?.content; if (text) say({ t: 'word', id: m.id, text }); }
    say({ t: 'end', id: m.id });
  } catch (e) { say({ t: 'end', id: m.id, why: String((e && e.message) || e) }); }
}
