# Secondo

Rivede le tue partite di scacchi e ti spiega **perché** una mossa era sbagliata, in italiano e sulla scacchiera.

![La pagina iniziale](media/oggi.png)

![La revisione di una partita](media/revisione.png)

## Usarlo

Aprilo qui: **https://saleemiasim98.github.io/secondo/**. Si aggiorna da solo a ogni modifica su `main`, e dal menu di Chrome si può installare come app, sul computer e sul telefono.

Per usarlo senza sito c'è [`release/Secondo.html`](release/Secondo.html): un file solo, si apre con doppio clic.

Inserisci il tuo nickname di chess.com, oppure incolla un PGN.

## Cosa fa

- **Revisione.** Un istruttore commenta *ogni* mossa, buona o cattiva, e dice a cosa serve o cosa è andato storto. *Prossimo momento* salta dove la partita è cambiata.
- **Riprova.** Sui tuoi errori torni alla posizione e cerchi la mossa giusta, con indizi. Alla fine vedi la precisione con gli errori corretti.
- **Cosa succede, La migliore.** La sequenza si gioca da sola, spiegata mossa per mossa, con il conto finale.
- **E se…** Muovi i pezzi in qualsiasi momento, di tutti e due i colori: ogni prova viene commentata e resta nella lista delle mosse.
- **Analisi.** Tre linee del motore dal vivo, pezzi in pericolo, linee aperte, controllo delle case, e cosa hai giocato tu in quella posizione nelle altre partite.
- **Domande.** Chiedi scrivendo o parlando. Dentro Claude risponde Claude, con Stockfish in mano.
- **Ginevra o Lorenzo.** Scegli chi ti fa lezione, una donna o un uomo, e parla sempre lei o lui. La voce gira sulla scheda video, dentro il browser, gratis e senza connessione (921 MB, si scarica una volta).
- **Gioca.** Undici avversari dal principiante a Stockfish, più uno su misura. Con l'istruttore accanto ti ferma prima di un errore grave.
- **Problemi.** 10.800 posizioni con punteggio, problema del giorno, raffiche e 27 temi, oltre ai tuoi errori a ripetizione distanziata.
- **Impara.** Quindici lezioni da giocare, dieci aperture da ripetere a memoria, coordinate e notazione, finali, tredici partite celebri in cui indovinare la mossa.
- **Mosse geniali.** Nella lista delle partite il segno **!!** porta dritto alla mossa, e il filtro *Geniali* le raccoglie tutte.
- **Analisi libera.** Componi o incolla una posizione, muovi, salva, gioca da lì.
- **Istruttore.** Errori ordinati per quanto ti costano, stile di gioco, resa per fascia oraria e dopo due sconfitte di fila.
- **Errori di apertura che ripeti.** Trova le posizioni in cui torni sempre e la mossa sbagliata che ci giochi ogni volta.
- **Com'eri, come sei.** Confronta le partite vecchie con le recenti.
- **Conviene giocare adesso?** Un semaforo basato sui tuoi risultati.

Il confronto con chess.com, funzione per funzione, è in [FUNZIONI.md](FUNZIONI.md).

Partite e analisi restano nel browser. L'unico servizio esterno è l'API pubblica di chess.com. Usalo solo a partita finita.

## Per chi sviluppa

```sh
npm install
npm run dev     # sviluppo
npm test        # prove
npm run build   # docs/ (sito) e release/Secondo.html (file unico)
```

Preact, TypeScript, Vite. La logica è in `src/core`, l'interfaccia in `src/ui`.

## Licenze

Codice GPL-3.0, come [Stockfish.js](https://github.com/nmrugg/stockfish.js), il motore incluso. Pezzi Merida di Armando Hernandez Marroquin (GPLv2+) e classici di Colin M.L. Burnett (GPL/CC BY-SA). Problemi dal [database di Lichess](https://database.lichess.org/#puzzles) (CC0). Nomi delle aperture da [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). Caratteri Bodoni Moda e Hanken Grotesk (OFL). Progetto non collegato a chess.com.

## Metterlo online

A ogni push su `main`, `.github/workflows/sito.yml` esegue le prove, costruisce il sito e lo mette online su GitHub Pages. Se una prova fallisce resta online la versione di prima. Da Chrome su Android si può poi installare come app: compare nel menu *Condividi* di chess.com e apre direttamente la partita.

## Chat

Le domande sulla posizione le risolve Stockfish, quelle generali le schede in `src/data/know.ts`, scritte e controllate a mano: funzionano ovunque, telefono compreso. Dal sito, su un computer con una scheda video adatta, si può aggiungere un modello di linguaggio open per chiacchierare liberamente: [Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it) di Google (Apache 2.0), 2,8 GB, eseguito nel browser da [WebLLM](https://github.com/mlc-ai/web-llm) (Apache 2.0). Riceve solo appunti già verificati, e le frasi con case che non stanno negli appunti vengono tolte.

WebLLM resta alla versione 0.2.86: dalla 0.2.87 in poi, su alcune schede video, i modelli scrivono parole a caso.

## Voci

Il modello è [ZONOS3-Mini](https://github.com/Zyphra/ZONOS3-Mini) di Zyphra: pesi Apache 2.0, codice MIT. Il motore WebGPU compilato, con licenza e note, è in `vendor/zonos` (commit `9d9dfaa`); i pesi non sono inclusi: il programma li scarica da Hugging Face a una revisione fissa e controlla l'impronta di ogni file. Funziona in Chrome ed Edge con una scheda video recente, anche aprendo il file dal disco. Dentro Claude no, perché lì non si può scaricare niente.

Si usano le due voci italiane originali, senza regolazioni: la richiesta è in `src/core/voices.ts`. I ritratti sono disegnati per questo progetto. Senza una scheda video adatta restano le voci italiane di Edge, oppure il testo.
