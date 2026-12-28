# Secondo

Rivede le tue partite di scacchi e ti spiega **perché** una mossa era sbagliata, in italiano e sulla scacchiera.

![La revisione di una partita](media/revisione.png)

## Usarlo

Scarica [`release/Secondo.html`](release/Secondo.html) e aprilo con doppio clic. Non c'è niente da installare: il motore è dentro il file.

Inserisci il tuo nickname di chess.com, oppure incolla un PGN.

## Cosa fa

- **Revisione.** Ogni errore ha una causa calcolata sulla posizione: pezzo in presa, linea aperta, difensore spostato, doppio attacco, presa avvelenata, matto. *Mostra cosa succede* la gioca sulla scacchiera.
- **E se avessi giocato…** Muovi i pezzi in qualsiasi momento: valuta la tua idea e ti risponde.
- **Mossa alla tua portata.** Se quella del motore è difficile e ce n'è una quasi uguale ma più naturale, propone quella.
- **Istruttore a voce.** Si ferma nei momenti chiave, fa una domanda, aspetta la tua mossa e reagisce. Puoi interromperlo e chiedere, scrivendo o parlando. Dentro Claude risponde Claude, con Stockfish in mano.
- **Cinque personaggi, cinque voci.** Viola la volpe, Bruma la lumaca (calmissima), Pepe il granchio, Ottone il gufo, Olmo l'orso. Si danno il cambio secondo il momento, oppure ne scegli uno. Le voci sono neurali, si scaricano una volta (149 MB) e girano sul dispositivo.
- **Film.** Racconta la partita a voce e si ferma dove conta.
- **Lente.** Pezzi in pericolo, linee appena aperte, controllo delle case.
- **Istruttore.** Errori ordinati per quanto ti costano, stile di gioco, resa per fascia oraria e dopo due sconfitte di fila.
- **Errori di apertura che ripeti.** Trova le posizioni in cui torni sempre e la mossa sbagliata che ci giochi ogni volta.
- **Com'eri, come sei.** Confronta le partite vecchie con le recenti.
- **Conviene giocare adesso?** Un semaforo basato sui tuoi risultati.
- **Allenamento.** I tuoi errori a ripetizione distanziata, *Colpo d'occhio* sui pezzi in presa, le partite vinte da richiudere e i finali di base.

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

Codice GPL-3.0, come [Stockfish.js](https://github.com/nmrugg/stockfish.js), il motore incluso. Pezzi di Colin M.L. Burnett (GPL/CC BY-SA). Nomi delle aperture da [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). Carattere Archivo (OFL). Progetto non collegato a chess.com.

## Metterlo online

Il sito pronto è in `docs/`. Su GitHub: *Settings → Pages → Deploy from a branch → main → /docs → Save*. Da Chrome su Android si può poi installare come app: compare nel menu *Condividi* di chess.com e apre direttamente la partita.

## Voci

Il modello è [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) di Supertone Inc., licenza BigScience Open RAIL-M (con limiti d'uso), nella versione a 8 bit del progetto sherpa-onnx. Non è incluso qui: il programma lo scarica dagli archivi originali e controlla l'impronta di ogni file. Lo esegue ONNX Runtime Web (MIT), in `public/engine/ort.wasm.gz`.
