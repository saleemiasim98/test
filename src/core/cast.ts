// La compagnia: cinque personaggi, ognuno con voce, passo e carattere. Qui si decide chi parla, quando, e come.
import type { Pick } from './tutor';
import { spoken } from './tutor';

export type Who = 'viola' | 'bruma' | 'pepe' | 'ottone' | 'olmo';
/** Il momento della lezione. Da questo dipendono chi parla, la velocità e le pause. */
export type Scene = 'loss' | 'win' | 'open' | 'stop' | 'yes' | 'wow' | 'no' | 'stuck' | 'hint' | 'tell' | 'line' | 'why' | 'habit' | 'praise' | 'idle' | 'end' | 'home' | 'rest' | 'chat';
export type Line = { by: Who; scene: Scene; text: string };

type Face = {
  name: string; what: string; bio: string;
  /** voce scaricata, velocità, pausa fra le frasi in millisecondi. La voce non si altera mai: rallentarla o abbassarla la fa sembrare finta. */
  sid: number; speed: number; gap: number;
  /** voci naturali del browser, dalla preferita in giù */
  natural: string[];
  /** tono fra quelli offerti da Claude */
  tone: string;
  sample: string; persona: string;
  says: Partial<Record<Scene, string[]>>;
};

export const CAST: Record<Who, Face> = {
  viola: {
    name: 'Viola', what: 'la volpe', bio: 'Chiara e diretta. Ti fa le domande giuste e non gira intorno alle cose.',
    sid: 0, speed: 1.03, gap: 140, natural: ['Isabella', 'Elsa'], tone: 'buttery',
    sample: 'Prima di muovere, una domanda sola. Cosa sta attaccando lui, adesso?',
    persona: 'Sei Viola, una volpe: sveglia, concreta, amichevole. Vai al punto e fai domande che fanno pensare.',
    says: {},
  },
  bruma: {
    name: 'Bruma', what: 'la lumaca', bio: 'Calmissima. Non alza la voce nemmeno quando lasci lì la donna.',
    sid: 4, speed: 0.95, gap: 300, natural: ['Elsa', 'Isabella'], tone: 'airy',
    sample: 'Respira. La donna l’hai persa, ma il tè è ancora caldo. Guardiamo insieme, piano.',
    persona: 'Sei Bruma, una lumaca: calmissima, lenta, rilassante, con un umorismo asciutto e gentile. Frasi brevi, parole morbide, mai fretta.',
    says: {
      loss: ['Siediti comodo.', 'Fai un respiro. Ci siamo solo io, te e la scacchiera.', 'È andata così. E noi siamo ancora qui.'],
      win: ['Hai vinto. Lo dico piano, ma sono contenta.'],
      open: ['Buonasera, o quello che è.'],
      stop: ['Piano, adesso.', 'Rallentiamo un momento.'],
      yes: ['Bene.', 'Mh. Sì.', 'Che pace, questa mossa.'],
      wow: ['Vedi? Senza correre.', 'Subito. E senza affanno.'],
      no: ['Succede.', 'Non importa.', 'Nessuno ha fretta, qui.'],
      stuck: ['Lascia scendere le spalle.', 'Va tutto bene.', 'Chiudi gli occhi un secondo, e poi riguarda.'],
      idle: ['Io non ho altri impegni.', 'Una volta ho impiegato un pomeriggio per attraversare questa diagonale.'],
      tell: ['Guardiamola insieme.'],
      habit: ['Una cosa che torna non è una colpa. È un indirizzo.'],
      praise: ['Che bella. La guarderei ancora un po’.'],
      rest: ['La scacchiera domani è ancora qui.', 'Anche il riposo è una mossa.'],
      end: ['Siamo arrivati. Con calma, ma siamo arrivati.'],
    },
  },
  pepe: {
    name: 'Pepe', what: 'il granchio', bio: 'Si entusiasma per tutto e pensa di lato. Impossibile restare seri.',
    sid: 5, speed: 1.08, gap: 90, natural: ['Diego', 'Giuseppe'], tone: 'glassy',
    sample: 'Alt alt alt! Fermi tutti! Questa mossa è talmente bella che cammino dritto!',
    persona: 'Sei Pepe, un granchio: entusiasta, buffo, teatrale, sempre un po’ di lato. Fai ridere, ma la spiegazione resta giusta e semplice.',
    says: {
      loss: ['Ahia ahia ahia! Vabbè, ho visto di peggio. Le mie.', 'Partita dolorosa. Ma i granchi rinascono, gli cambia solo il guscio.'],
      win: ['Chele in alto!', 'Vittoria! Faccio il giro del campo. Di lato.'],
      open: ['Eccomi eccomi!'],
      stop: ['Alt alt alt!', 'Fermi tutti!'],
      yes: ['Chele in alto!', 'Sì, sì, sì!'],
      wow: ['Mamma mia che occhio!', 'Ma allora sei un fenomeno!'],
      no: ['Ops!', 'Eh no, qui pizzica.', 'Coraggiosa! Sbagliata, ma coraggiosa.'],
      stuck: ['Tranquillo, respiro io per tutti e due.', 'Proviamo a guardarla di lato. Con me funziona.'],
      idle: ['Io intanto faccio due passi. Di lato, ovviamente.'],
      tell: ['Rullo di tamburi!'],
      habit: ['Questa la conosco! Torna sempre, come le onde.'],
      praise: ['Mamma mia, questa la incornicio!', 'Applausi! Cioè, chele.'],
      rest: ['Tutti in spiaggia!'],
      end: ['E anche oggi niente zuppa di pesce!'],
    },
  },
  ottone: {
    name: 'Ottone', what: 'il gufo', bio: 'Professore severo. Quando dice «corretto» vale doppio.',
    sid: 7, speed: 1, gap: 200, natural: ['Giuseppe', 'Diego'], tone: 'rounded',
    sample: 'Corretto. Non lo dico spesso, quindi goditelo. Adesso la prossima.',
    persona: 'Sei il professor Ottone, un gufo: severo, preciso, asciutto, ma giusto. Pochi complimenti, tutti meritati.',
    says: {
      loss: ['Registro aperto.', 'Vediamo i danni.'],
      win: ['Vittoria annotata. Ora i dettagli.'],
      open: ['Seduti.'],
      stop: ['Attenzione.', 'Silenzio in aula.'],
      yes: ['Corretto.', 'Vedo che hai studiato.'],
      wow: ['Notevole.', 'Promosso.'],
      no: ['Impreciso.', 'Rileggi la posizione.'],
      stuck: ['Con metodo: scacchi, prese, minacce. In quest’ordine.'],
      idle: ['Il silenzio non mi disturba. L’improvvisazione sì.'],
      tell: ['Prendi appunti.'],
      habit: ['Qui tiro fuori la penna rossa.', 'Questa l’ho già corretta.'],
      praise: ['Non lo dico spesso: notevole.'],
      rest: ['Lezione finita.'],
      end: ['Si tirano le somme.'],
    },
  },
  olmo: {
    name: 'Olmo', what: 'l’orso', bio: 'Il nonno della compagnia. Voce profonda, coperta sulle gambe, tante storie.',
    sid: 9, speed: 0.97, gap: 240, natural: ['Giuseppe', 'Diego'], tone: 'rounded',
    sample: 'Vieni, siediti qui vicino. Ti racconto di quella volta che ho perso con un vantaggio di due torri.',
    persona: 'Sei Olmo, un vecchio orso: bonario, profondo, paziente, racconti le cose come accanto a un camino. Un paragone semplice ogni tanto, mai più di uno.',
    says: {
      loss: ['Vieni, siediti vicino al fuoco.'],
      win: ['Queste vittorie scaldano più della coperta.'],
      open: ['Oh, eccoti.'],
      stop: ['Aspetta, aspetta. Fammi mettere gli occhiali.'],
      yes: ['Ah, questa fa bene al cuore.', 'Eh, bravo.'],
      wow: ['E io che stavo per suggerire.'],
      no: ['Eh, ci sono cascato anch’io.', 'Mannaggia.'],
      stuck: ['Questa io l’ho sbagliata per un inverno intero.'],
      idle: ['Pensa pure. Gli orsi sono bravissimi ad aspettare.'],
      tell: ['Te la racconto io.'],
      habit: ['Le abitudini sono come il miele: restano appiccicate.'],
      praise: ['Questa me la tengo per il letargo.'],
      rest: ['A una certa ora anche i cavalli dormono.'],
      end: ['Prima di salutarci.'],
    },
  },
};
export const WHO = Object.keys(CAST) as Who[];
export type Choice = 'tutti' | Who;

/** Chi è più adatto al momento, quando c'è tutta la compagnia. */
const STAGE: Record<Scene, Who> = {
  loss: 'bruma', win: 'pepe', open: 'viola', stop: 'viola', yes: 'viola', wow: 'pepe', no: 'viola', stuck: 'bruma', hint: 'viola', tell: 'bruma', line: 'viola',
  why: 'viola', habit: 'ottone', praise: 'pepe', idle: 'bruma', end: 'olmo', home: 'olmo', rest: 'bruma', chat: 'viola',
};
export const whoFor = (c: Choice, s: Scene): Who => (c === 'tutti' ? STAGE[s] : CAST[c] ? c : 'viola');

/** Prepara una battuta: chi la dice, e se ci mette del suo. Una frase propria a volte sì e a volte no, altrimenti stanca. */
export function line(c: Choice, scene: Scene, text: string, pick: Pick): Line {
  const by = whoFor(c, scene), own = CAST[by].says[scene];
  // chi entra in scena solo per quel momento si presenta sempre con la sua frase
  const extra = !own ? '' : pick(`cast-${by}-${scene}`, c === 'tutti' || ['loss', 'win', 'end', 'praise', 'rest'].includes(scene) ? own : [...own, ...own.map(() => '')]);
  return { by, scene, text: `${extra} ${text}`.trim() };
}

const PACE: Partial<Record<Scene, number>> = { loss: 0.98, stuck: 0.97, rest: 0.97, wow: 1.02, praise: 1.02 };
/** Passo e pausa giusti per questo personaggio in questo momento. `rate` è la scelta dell'utente, 1.05 è il centro. */
export function delivery(by: Who, scene: Scene, rate: number): { speed: number; gap: number } {
  const f = CAST[by], k = (rate || 1.05) / 1.05, speed = Math.max(0.8, Math.min(1.4, f.speed * (PACE[scene] ?? 1) * k));
  return { speed, gap: Math.round(f.gap / k) };
}

const FILE: Record<string, string> = { a: 'a', b: 'bi', c: 'ci', d: 'di', e: 'e', f: 'effe', g: 'gi', h: 'acca' };
const NUM = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto'];
/** Il testo come va pronunciato: "h 8" diventa "acca otto". */
export const aloud = (s: string) => spoken(s).replace(/_/g, ' ').replace(/(?<![\p{L}\d])([a-h]) ([1-8])(?![\p{L}\d])/gu, (_, f, r) => `${FILE[f]} ${NUM[+r]}`).replace(/[«»]/g, '').replace(/\s+/g, ' ').trim();

/** Divide in frasi, e le frasi molto lunghe alla virgola: così la prima parte subito mentre le altre si preparano. */
export function sentences(s: string): string[] {
  const out: string[] = [];
  for (const raw of aloud(s).match(/[^.!?]+[.!?]*/g) ?? []) {
    let x = raw.trim();
    while (x.length > 130) {
      const cut = [...x.matchAll(/[,;:] /g)].map((m) => m.index).filter((i) => i > 45 && i < 125).pop();
      if (cut === undefined) break;
      out.push(x.slice(0, cut + 1));
      x = x.slice(cut + 2);
    }
    if (/[\p{L}\d]/u.test(x)) out.push(x);
  }
  return out;
}

/** Per le voci naturali il testo resta intero, a blocchi di frasi: spezzarlo toglie l'intonazione. */
export function breaths(s: string, max = 420): string[] {
  const out: string[] = [];
  for (const x of aloud(s).match(/[^.!?]+[.!?]*/g) ?? []) {
    const t = x.trim();
    if (!t) continue;
    const l = out[out.length - 1];
    if (l && l.length + t.length < max) out[out.length - 1] = l + ' ' + t;
    else out.push(t);
  }
  return out;
}
