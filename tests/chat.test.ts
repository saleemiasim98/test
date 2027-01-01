import { describe, expect, it } from 'vitest';
import { cards, general, near, type ChatCtx } from '../src/core/chat';
import { KNOW } from '../src/data/know';
const x = { fen: '', habits: [], mood: null, profile: null, goal: 1000, quiz: null, free: true } as unknown as ChatCtx;
const ASK: [string, string][] = [
  ['col nero non so mai cosa fare contro e4, cosa mi consigli?', 'nero-e4'], ['cosa gioco col nero contro d4', 'nero-d4'], ['perdo sempre col nero', 'nero'], ['che apertura mi consigli col bianco', 'bianco'],
  ['come faccio ad arrivare a mille?', 'mille'], ['come arrivo a 1000', 'mille'], ['mi sto incazzando perdo sempre', 'rabbia'], ['ne ho perse 5 di fila che palle', 'rabbia'], ['meglio alfiere o cavallo?', 'alf-cav'],
  ['chi è il più forte giocatore di sempre secondo te?', 'forte'], ['ciao come va', 'come-stai'], ['come paro il matto del barbiere', 'barbiere'], ['mi fanno sempre donna h5 e alfiere', 'barbiere'], ['come mi alleno?', 'allenamento'], ['quante partite al giorno devo fare', 'allenamento'],
  ['cosa sai fare', 'chi'], ['quando devo arroccare', 'arrocco'], ['meglio blitz o rapid', 'cadenza'], ['perdo sempre i pezzi come faccio a non regalarli', 'regalo'], ['come faccio a smettere di regalare i pezzi', 'regalo'], ['non riesco a chiudere le partite', 'vantaggio'],
  ['sono sotto di una torre cosa faccio', 'svantaggio'], ['come do matto con la torre', 'matto-torre'], ['come si da matto con la donna', 'matto-donna'], ['faccio schifo agli scacchi', 'scarso'], ['come faccio a vedere più mosse avanti', 'calcolo'], ['che apertura dovrei studiare', 'regole-apertura'],
  ['vale la pena la stafford?', 'stafford'], ['quando porto fuori la donna', 'donna-presto'], ['non vedo le minacce', 'minaccia'], ['conviene scambiare le donne?', 'scambi'], ['come attacco il re arroccato', 'attacco'], ['come funziona l’elo', 'elo'], ['non servi a niente', 'insulto'], ['come si legge la notazione', 'notazione'], ['finisco sempre il tempo', 'tempo'],
];
describe('la chat senza aiuti', () => {
  for (const [q, id] of ASK) it(q, () => expect(cards(q)[0]?.id).toBe(id));
  it('le definizioni hanno la precedenza quando si chiede cos’è', () => { expect(general('cos’è una forchetta?', x)?.text).toMatch(/due insieme/); expect(general('cosa vuol dire zugzwang', x)?.text).toMatch(/obbligato/); });
  it('se non capisce non inventa, e propone domande a cui sa rispondere', () => { expect(general('che tempo fa domani a lugano', x)).toBeNull(); const n = near('parlami del re'); expect(n.length).toBe(3); for (const q of n) expect(general(q, x)).not.toBeNull(); });
  it('ogni scheda risponde alla sua domanda, a parole e senza sigle', () => { for (const c of KNOW) { if (c.ask) expect(cards(c.ask)[0]?.id, c.ask).toBe(c.id); if (c.id !== 'notazione') expect(c.text, c.id).not.toMatch(/\b[CATDR][a-h]?[1-8]?x?[a-h][1-8]\b/); } });
});
