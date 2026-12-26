# Sboccia

[![Sboccia, un rompicapo da ricamare](public/shots/cover.jpg)](https://luiso1979.github.io/sboccia/)

**Si gioca qui: https://luiso1979.github.io/sboccia/**

Un rompicapo da ricamare, per il browser del telefono. Tiri fuori i fili da un groviglio, li riordini sui rocchetti e con quelli fai sbocciare un fiore, petalo per petalo. I livelli non finiscono: ogni fiore nasce dal suo numero.

## Come si gioca

Il filo fa sempre la stessa strada, dal basso verso l'alto, e i gesti sono due: trascinare e toccare.

1. **Tavolo.** Trascini un filo per un capo fino a un'asola. Il corpo lo segue e non passa sopra gli altri fili.
2. **Rocchetti.** Il filo si avvolge in cima. Quello in cima si può spostare su un altro rocchetto, se ci sta: due fili uguali uno sull'altro diventano uno.
3. **Telaio.** Un rocchetto di un colore solo, toccato, manda il suo filo sul telaio.
4. **Fiore.** Il filo riempie i petali del suo colore, dal cuore verso fuori. Un petalo si apre solo quando sono pieni quelli su cui poggia.

Un tratto di filo vale una casella sul tavolo, un giro sul rocchetto (12 in tutto), un posto sul telaio (da 12 a 18) e un petalo. Niente tempo, niente vite, annulla senza limiti (tenuto premuto torna all'inizio). Il punto di domanda mostra una mossa buona, o dice di quanto tornare indietro.

## I livelli

Il livello 57 è lo stesso per tutti e per sempre, e non sta scritto da nessuna parte. Dal numero si ricava il fiore, poi si distribuiscono i fili a caso finché ci sono abbastanza tavoli da confrontare: il risolutore scarta quelli che non si possono finire, misura gli altri e tiene il più vicino alla difficoltà voluta.

| Capitolo     | Si aggiunge                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| 1. Germogli  | Telaio e fiore: conta solo l'ordine                                                                  |
| 2. Rugiada   | I rocchetti misti                                                                                    |
| 3. Radici    | Il tavolo                                                                                            |
| 4. Innesti   | I capi sfilacciati, che non passano dalle asole: si tira l'altro capo o si lega il filo a uno uguale |
| 5. Giardino  | Asole colorate, bottoni, fili velati                                                                 |
| dal 6 in poi | Tutto insieme, un sesto colore e tavoli sempre più fitti                                             |

La difficoltà è misurata: quante volte su cento arriva in fondo uno che gioca con buon senso ma non pensa mai alla mossa dopo e non torna indietro. Per capitolo, sui primi mille livelli (tutti creati e rigiocati fino in fondo con le regole del gioco):

| Livelli  | Petali | Mosse, almeno | Il primo | Il livello medio | L'ultimo |
| -------- | ------ | ------------- | -------- | ---------------- | -------- |
| 1-12     | 28     | 5             | 100%     | 63%              | 32%      |
| 13-24    | 28     | 9             | 100%     | 57%              | 16%      |
| 25-36    | 28     | 10            | 100%     | 51%              | 12%      |
| 37-48    | 31     | 11            | 98%      | 47%              | 13%      |
| 49-60    | 31     | 12            | 81%      | 38%              | 9%       |
| 61-72    | 37     | 13            | 35%      | 18%              | 8%       |
| 133-144  | 43     | 16            | 19%      | 5%               | 3%       |
| 241-252  | 45     | 18            | 9%       | 1%               | 0,7%     |
| 361-372  | 46     | 18            | 4%       | 0,2%             | 0,09%    |
| 493-504  | 46     | 19            | 1,3%     | 0,04%            | 0,15%    |
| 721-732  | 46     | 20            | 0,9%     | 0,06%            | 0,01%    |
| 997-1008 | 47     | 20            | 1,3%     | 0,05%            | 0,05%    |

Scende fino al livello 500. Da lì ogni capitolo comincia con un respiro, intorno all'1%, e poi va dallo 0,1% allo 0,01%. È una misura di massima: vicino allo 0,01% si contano una decina di vittorie su centomila partite. Lo schermo di un telefono tiene al massimo una sessantina di petali, otto fili sul tavolo e quattro rocchetti: quello che cresce sono le trappole, non la lunghezza.

I primi mille livelli sono già stati cercati (`src/generator/ready.ts`, 5 KB). Dopo, li cerca il telefono mentre si gioca quello prima.

## Provarlo

```bash
pnpm install
pnpm dev
```

`pnpm dev` risponde anche in rete locale: dal telefono apri l'indirizzo che stampa.

| Comando                                      | A cosa serve                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                                 | Costruisce `dist/`: file statici, percorsi relativi, va bene in qualunque cartella di qualunque sito                                    |
| `pnpm apk`                                   | Costruisce l'app Android in `android/app/build/outputs/apk/debug/app-debug.apk`: servono Node 24, Java 21 o più recente e l'SDK Android |
| `pnpm preview`                               | Prova la versione costruita                                                                                                             |
| `pnpm test`                                  | Regole, risolutore, generatore, trascinamento, impaginazione                                                                            |
| `pnpm typecheck`, `pnpm lint`, `pnpm format` | Il solito                                                                                                                               |
| `pnpm ready`                                 | Cerca di nuovo i primi mille livelli e li scrive (mezz'ora): serve dopo ogni modifica al generatore                                     |
| `pnpm curve 1 72`                            | Crea i livelli da 1 a 72 e stampa quanto sono difficili                                                                                 |

Si arriva a qualunque fiore dall'indirizzo, anche senza aver fatto quelli prima: `#/fiore/200`, `#/giorno` (il fiore del giorno, uguale per tutti), `#/giorno/2026-12-24`. `#/capitolo/3` apre un capitolo già raggiunto.

## Online e sulla schermata Home

Ogni push su `main` passa controlli e test e va online da solo su GitHub Pages (`.github/workflows/pages.yml`).

È una PWA: installata si apre a tutto schermo e, dopo la prima volta, funziona senza rete.

- **Android e computer, con Chrome o Edge.** Il gioco propone di installarsi dopo tre fiori; si può fare anche prima, dal menu del browser o da «Come si gioca».
- **iPhone e iPad.** Condividi, poi Aggiungi alla schermata Home. L'app installata parte con una memoria sua, separata da Safari: i fiori già fatti la raggiungono con un cookie, da iOS 17.2 in poi.

Una versione nuova si scarica in silenzio ed entra quando si è nella raccolta, non a metà di un fiore.

## App Android

Lo stesso gioco dentro un'app, con [Capacitor](https://capacitorjs.com/): i file stanno tutti nel pacchetto e i fiori fatti restano nell'app, separati da quelli del sito. Per provarla, `pnpm apk` e poi `adb install -r` del file che ha costruito, con il telefono collegato e il debug USB acceso.

## Com'è fatto

```
src/
  rules/      le regole, senza grafica: stato, mosse, percorsi sul tavolo
  solver/     la soluzione più corta, quanto è facile, i suggerimenti
  generator/  fiori, nomi, piani di difficoltà, livelli
  theme/      Ricamo: tinte, punti, telaio, rocchetti
  game/       una partita sullo schermo: dita, animazioni, suoni
  worker/     il generatore e i suggerimenti, fuori dal filo principale
  app/        schermate React, salvataggi, testi
```

Il carattere è [Overlock](https://fonts.google.com/specimen/Overlock) di Dario Manuel Muhafara (SIL OFL), servito da qui. Suoni, icone e fiori li disegna il codice.
