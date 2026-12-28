# Secondo

Rivede le tue partite di scacchi e ti spiega **perché** una mossa era sbagliata, in italiano e sulla scacchiera.

![La revisione di una partita](docs/revisione.png)

## Usarlo

Scarica [`release/Secondo.html`](release/Secondo.html) e aprilo con doppio clic. Non c'è niente da installare: il motore è dentro il file.

Inserisci il tuo nickname di chess.com, oppure incolla un PGN.

## Cosa fa

- **Revisione.** Ogni errore ha una causa calcolata sulla posizione: pezzo in presa, linea aperta, difensore spostato, doppio attacco, presa avvelenata, matto. *Mostra cosa succede* la gioca sulla scacchiera.
- **E se avessi giocato…** Muovi i pezzi in qualsiasi momento: valuta la tua idea e ti risponde.
- **Mossa alla tua portata.** Se quella del motore è difficile e ce n'è una quasi uguale ma più naturale, propone quella.
- **Film.** Racconta la partita a voce e si ferma dove conta.
- **Lente.** Pezzi in pericolo, linee appena aperte, controllo delle case.
- **Istruttore.** Errori ordinati per quanto ti costano, stile di gioco, resa per fascia oraria e dopo due sconfitte di fila.
- **Conviene giocare adesso?** Un semaforo basato sui tuoi risultati.
- **Allenamento.** I tuoi errori a ripetizione distanziata, *Colpo d'occhio* sui pezzi in presa, le partite vinte da richiudere e i finali di base.

Partite e analisi restano nel browser. L'unico servizio esterno è l'API pubblica di chess.com. Usalo solo a partita finita.

## Per chi sviluppa

```sh
npm install
npm run dev     # sviluppo
npm test        # prove
npm run build   # dist/ (sito) e release/Secondo.html (file unico)
```

Preact, TypeScript, Vite. La logica è in `src/core`, l'interfaccia in `src/ui`.

## Licenze

Codice GPL-3.0, come [Stockfish.js](https://github.com/nmrugg/stockfish.js), il motore incluso. Pezzi di Colin M.L. Burnett (GPL/CC BY-SA). Nomi delle aperture da [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). Carattere Archivo (OFL). Progetto non collegato a chess.com.
