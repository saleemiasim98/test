import raw from '../data/openings.json';
const DB = raw as unknown as Record<string, [string, string, number]>;
export type Opening = { eco: string; name: string; family: string; ply: number };

const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
// chess.js segna l'en passant solo se la presa è possibile, il database a volte no
const lookup = (fen: string) => DB[key(fen)] ?? DB[key(fen).replace(/ [a-h][36]$/, ' -')];

const IT: Record<string, string> = {
  "Queen's Pawn Game": 'Partita di donna', "King's Pawn Game": 'Partita di re', 'Italian Game': 'Partita italiana',
  'Sicilian Defense': 'Difesa siciliana', 'French Defense': 'Difesa francese', 'Caro-Kann Defense': 'Difesa Caro-Kann',
  'Scandinavian Defense': 'Difesa scandinava', "Petrov's Defense": 'Difesa russa (Petrov)', 'Ruy Lopez': 'Partita spagnola',
  'Scotch Game': 'Partita scozzese', 'Four Knights Game': 'Quattro cavalli', 'Three Knights Opening': 'Tre cavalli',
  "Queen's Gambit Declined": 'Gambetto di donna rifiutato', "Queen's Gambit Accepted": 'Gambetto di donna accettato', "Queen's Gambit": 'Gambetto di donna',
  "King's Gambit": 'Gambetto di re', "King's Gambit Accepted": 'Gambetto di re accettato', "King's Gambit Declined": 'Gambetto di re rifiutato',
  'London System': 'Sistema Londra', 'English Opening': 'Partita inglese', 'Philidor Defense': 'Difesa Philidor', 'Pirc Defense': 'Difesa Pirc',
  'Modern Defense': 'Difesa moderna', 'Dutch Defense': 'Difesa olandese', "King's Indian Defense": 'Difesa indiana di re', 'Nimzo-Indian Defense': 'Difesa nimzo-indiana',
  'Vienna Game': 'Partita viennese', "Bishop's Opening": "Partita d'alfiere", 'Center Game': 'Partita del centro', 'Alekhine Defense': 'Difesa Alekhine',
  'Englund Gambit': 'Gambetto Englund', 'Englund Gambit Declined': 'Gambetto Englund rifiutato', 'Englund Gambit Complex': 'Gambetto Englund', 'Englund Gambit Complex Declined': 'Gambetto Englund rifiutato',
  "Queen's Pawn Game: Veresov Attack": 'Attacco Veresov', 'Rapport-Jobava System': 'Sistema Jobava', 'Trompowsky Attack': 'Attacco Trompowsky',
  "Van't Kruijs Opening": "Apertura Van't Kruijs", 'Mieses Opening': 'Apertura Mieses', 'Bird Opening': 'Apertura Bird', 'Slav Defense': 'Difesa slava',
  'Indian Defense': 'Difesa indiana', "King's Knight Opening": 'Partita di cavallo di re', 'Nimzowitsch Defense': 'Difesa Nimzowitsch', "Owen Defense": 'Difesa Owen',
  "King's Pawn Opening": 'Partita di re', 'Zukertort Opening': 'Apertura Zukertort', 'Ponziani Opening': 'Apertura Ponziani', 'Horwitz Defense': 'Difesa Horwitz',
};

const KINDS: Record<string, string> = { Defense: 'Difesa', Opening: 'Apertura', Gambit: 'Gambetto', Attack: 'Attacco', Game: 'Partita', System: 'Sistema', Countergambit: 'Controgambetto' };
const generic = (f: string) => {
  const m = f.match(/^(.+) (Defense|Opening|Gambit|Attack|Game|System|Countergambit)$/);
  return m ? `${KINDS[m[2]]} ${m[1]}` : f;
};
const VERESOV = "Queen's Pawn Game: Veresov Attack", JOBAVA = 'Rapport-Jobava System';
export function openingAt(fen: string): Opening | null {
  const v = lookup(fen);
  if (!v) return null;
  let fam = v[1].split(':')[0].trim();
  if (/Veresov/.test(v[1])) fam = VERESOV;
  if (/Jobava/.test(v[1])) fam = JOBAVA;
  return { eco: v[0], name: v[1], family: IT[fam] ?? generic(fam), ply: v[2] };
}

/** Il piano, in parole povere, per le aperture più comuni ai primi livelli. */
type Plan = { w: string; b: string };
const PLANS: Record<string, Plan> = {
  'Partita di donna': { w: 'Cavalli e alfieri fuori, poi spingi in e4 quando è difeso. Il pedone d4 ti dà spazio: usalo per arroccare con calma.', b: 'Tieni un pedone in d5, sviluppa Cf6, e6, Ae7 e arrocca. Poi colpisci il centro con c5.' },
  'Attacco Veresov': { w: "L'idea è spingere e4: il cavallo c3 lo sostiene, l'alfiere g5 disturba il cavallo f6 che lo impedisce. Poi Dd2 e arrocco lungo.", b: 'Difendi il centro con Cbd7 ed e6, poi spingi c5: il cavallo bianco in c3 blocca il suo pedone c.' },
  'Sistema Jobava': { w: "Cavallo c3 e alfiere f4 puntano insieme c7: controlla sempre il salto Cb5. Poi e3, Cf3 e arrocco.", b: 'Occhio a Cb5 che attacca c7: ...a6 lo impedisce. Poi e6, Ad6 per cambiare il suo alfiere forte.' },
  'Attacco Trompowsky': { w: "Prendi in f6 se rovina i pedoni del Nero, poi e3 e sviluppo tranquillo.", b: 'Ce4 attacca subito l’alfiere, oppure e6 e d5 per giocare solido.' },
  'Sistema Londra': { w: 'Af4, e3, c3, Cbd2, Ad3: la stessa struttura contro tutto. Poi Ce5 e gioco sul re.', b: 'Colpisci presto con c5 e Db6: il pedone b2 resta debole senza il suo alfiere.' },
  'Difesa russa (Petrov)': { w: 'Dopo Cxe5 e d6 torna in f3 col cavallo. Se il Nero prende subito in e4, De2 è fortissima.', b: 'Dopo Cxe5 gioca prima d6 per cacciare il cavallo, e solo dopo prendi in e4. Prendere subito è la trappola.' },
  'Partita italiana': { w: "L'alfiere c4 guarda f7. Arrocca, c3 e d4 per aprire il centro.", b: 'Cf6 e Ac5, poi arrocca subito: f7 è il tuo punto debole finché il re è al centro.' },
  "Partita d'alfiere": { w: 'Stai puntando f7. Sviluppa Cf3 e arrocca: la donna in h5 presto funziona solo se il Nero dorme.', b: 'Cf6 attacca e4 e impedisce Dh5. Poi Cc6 e arrocco.' },
  'Partita di re': { w: 'Cf3, Ac4, arrocco: attacca e5 mentre sviluppi.', b: 'Difendi e5 con Cc6 (sviluppando), poi Cf6 e arrocco. Se la donna va in h5, controlla e5 e f7.' },
  'Partita di cavallo di re': { w: 'Stai attaccando e5: continua con Ac4 o d4.', b: 'Cc6 difende e5 e sviluppa: la mossa più naturale.' },
  'Difesa siciliana': { w: 'Cf3 e d4: apri il centro e usa il vantaggio di sviluppo.', b: 'Usa la colonna c per la torre e tieni d’occhio d5, la spinta che ti libera.' },
  'Difesa francese': { w: 'Hai più spazio: tienilo con e5 e attacca sul lato di re.', b: 'Colpisci la catena bianca con c5. Il tuo alfiere c8 è il pezzo difficile: trovagli una casa.' },
  'Difesa Caro-Kann': { w: 'Occupa il centro con d4 e sviluppa in fretta.', b: 'Solida: porta fuori l’alfiere c8 prima di chiudere con e6.' },
  'Difesa scandinava': { w: 'Dopo Dxd5, Cc3 guadagna un tempo attaccando la donna. Poi d4 e sviluppo.', b: 'La donna in campo va messa al sicuro (Da5 o Dd8). Poi Cf6, Af5, c6.' },
  'Gambetto di donna': { w: 'Non è un vero sacrificio: il pedone c4 si riprende quasi sempre. Vuoi il centro.', b: 'Rifiuta con e6 e gioca solido, oppure prendi ma non cercare di tenere il pedone a tutti i costi.' },
  'Gambetto di donna accettato': { w: 'Riprendi in c4 con l’alfiere e occupa il centro con e4.', b: 'Non aggrapparti al pedone c4: sviluppa Cf6, e6, c5.' },
  'Gambetto di donna rifiutato': { w: 'Ag5, e3, Cf3, arrocco: pressione tranquilla su d5.', b: 'Cf6, Ae7, arrocco, poi c5 per liberarti.' },
  'Gambetto Englund': { w: 'Prendi in e5 e tieni il pedone con calma. Attento a Db4+ che attacca anche b2: Cc3 risolve quasi tutto.', b: 'È una trappola: se il Bianco la conosce resti sotto di un pedone.' },
  'Difesa Philidor': { w: 'd4 subito: il Nero è un po’ stretto.', b: 'Cf6, Ae7, arrocco: solida ma passiva, non farti chiudere.' },
  'Partita viennese': { w: 'f4 è l’idea: attacco rapido sul re. Oppure Ac4 per giocare tranquillo.', b: 'Cf6 e, se arriva f4, rispondi d5!' },
  'Partita scozzese': { w: 'Centro aperto: sviluppa in fretta e arrocca.', b: 'Attacca e4 con Cf6, oppure il cavallo d4 con Ac5.' },
  'Partita spagnola': { w: 'Pressione su e5 attraverso il cavallo c6. Arrocca, c3, d4.', b: 'a6 chiede all’alfiere cosa vuole fare. Poi Cf6, Ae7, arrocco.' },
};
export const planFor = (family: string, c: 'w' | 'b') => PLANS[family]?.[c] ?? null;

export function detectOpening(fens: string[]) {
  let opening: Opening | null = null, last = 0;
  for (let i = 1; i < Math.min(fens.length, 40); i++) {
    const o = openingAt(fens[i]);
    if (o) (opening = o), (last = i);
  }
  return { opening, last };
}
