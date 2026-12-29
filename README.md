# Secondo

Rivede le tue partite di scacchi e ti spiega **perché** una mossa era sbagliata, in italiano e sulla scacchiera.

![La pagina iniziale](media/oggi.png)

![La revisione di una partita](media/revisione.png)

## Usarlo

Scarica [`release/Secondo.html`](release/Secondo.html) e aprilo con doppio clic. Non c'è niente da installare: il motore è dentro il file.

Inserisci il tuo nickname di chess.com, oppure incolla un PGN.

## Cosa fa

- **Revisione.** Un istruttore commenta *ogni* mossa, buona o cattiva, e dice a cosa serve o cosa è andato storto. *Prossimo momento* salta dove la partita è cambiata.
- **Riprova.** Sui tuoi errori torni alla posizione e cerchi la mossa giusta, con indizi. Alla fine vedi la precisione con gli errori corretti.
- **Cosa succede, La migliore.** La sequenza si gioca da sola, spiegata mossa per mossa, con il conto finale.
- **E se…** Muovi i pezzi in qualsiasi momento, di tutti e due i colori: ogni prova viene commentata e resta nella lista delle mosse.
- **Analisi.** Tre linee del motore dal vivo, pezzi in pericolo, linee aperte, controllo delle case, e cosa hai giocato tu in quella posizione nelle altre partite.
- **Domande.** Chiedi scrivendo o parlando. Dentro Claude risponde Claude, con Stockfish in mano.
- **Cinque personaggi, cinque voci.** Viola la volpe, Bruma la lumaca (calmissima), Pepe il granchio, Ottone il gufo, Olmo l'orso. Si danno il cambio secondo il momento, oppure ne scegli uno. Le voci girano sulla scheda video, dentro il browser, gratis e senza connessione (920 MB, si scaricano una volta). Ognuno ha la sua, già regolata; se vuoi, la fai più calma, più vivace o cambi voce.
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

Il sito pronto è in `docs/`. Su GitHub: *Settings → Pages → Deploy from a branch → main → /docs → Save*. Da Chrome su Android si può poi installare come app: compare nel menu *Condividi* di chess.com e apre direttamente la partita.

## Voci

Il modello principale è [ZONOS3-Mini](https://github.com/Zyphra/ZONOS3-Mini) di Zyphra: pesi Apache 2.0, codice MIT. Il motore WebGPU compilato, con licenza e note, è in `vendor/zonos` (commit `9d9dfaa`); i pesi non sono inclusi: il programma li scarica da Hugging Face a una revisione fissa e controlla l'impronta di ogni file. Funziona in Chrome ed Edge con una scheda video recente, anche aprendo il file dal disco. Dentro Claude no, perché lì non si può scaricare niente.

Le ricette dei personaggi sono in `src/core/voices.ts`. Sono dosi basse apposta: spingendo sulle emozioni la voce cambia altezza da una frase all'altra e sembra un'altra persona.

Senza una scheda video adatta si può usare [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) di Supertone Inc. (BigScience Open RAIL-M, con limiti d'uso), nella versione a 8 bit del progetto sherpa-onnx, eseguito da ONNX Runtime Web (MIT), in `public/engine/ort.wasm.gz`.
