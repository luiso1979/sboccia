# Sboccia

Rompicapo per il browser del telefono: i fili passano dal tavolo ai rocchetti, dai rocchetti al telaio, dal telaio ai petali di un fiore. Livelli infiniti, creati dal loro numero e sempre risolvibili. Regole del gioco e indirizzi utili sono in `README.md`.

Online su https://luiso1979.github.io/sboccia/: ogni push su `main` va in pubblico.

## Principi

1. **Ogni livello si può finire.** `findLevel` tiene solo tavoli che il risolutore ha portato in fondo. Se cambi una regola in `rules/`, cambia anche `solver/solver.ts`, che la riscrive con i numeri per essere veloce: `test/solver.test.ts` confronta i due provando tutte le mosse.
2. **Un livello è lo stesso per tutti, per sempre.** Tutto ciò che partecipa a crearlo (`rules/`, `solver/`, `generator/`) usa solo `Dice` e numeri esatti: niente `Math.random`, `Date`, `Math.sin` o simili nelle decisioni, niente limiti di tempo, solo conteggi. Il test «never change» se ne accorge. Se il cambiamento è voluto, alza `EDITION` in `generator/garden.ts` e aggiorna le impronte con `pnpm test -u` e di' in `isSameSince` quali livelli non sono cambiati: i fiori fatti restano sempre, le partite a metà solo in quelli. Poi `pnpm ready`, che riscrive `generator/ready.ts` con i primi mille livelli già cercati: ci mette mezz'ora, ma risparmia l'attesa ai telefoni.
3. **Le regole non sanno nulla della grafica.** L'esito di una mossa è già deciso quando l'animazione parte. `game/scene.ts` racconta soltanto.
4. **Una sola misura.** Una casella, un giro, un posto, un petalo. Nessun numero sullo schermo di gioco, tranne quello del livello sulla sua targhetta (`app/Tag.tsx`).
5. **Niente timer, niente vite, annulla sempre.**
6. **Tutto in casa.** Nessuna richiesta ad altri siti, nessun CDN. Percorsi relativi, perché il gioco può stare in una sottocartella. L'unico indirizzo completo è quello di `og:image` in `index.html`: se il gioco cambia sito, cambia anche lui, insieme a `SITE` in `app/native.ts` (i link mandati dall'app).
7. **Funziona senza rete.** Tutto ciò che serve per giocare deve finire nella scorta del service worker (`globPatterns` in `vite.config.ts`).

IMPORTANTE: Prima di toccare `rules/`, `solver/`, `generator/`, `app/save.ts` o `app/version.ts`, e per i bug che capitano solo ogni tanto, usa la skill `cuore` (`.claude/skills/cuore/`): alza l'effort a high per quel turno.

## Convenzioni

- TypeScript strict, `noUncheckedIndexedAccess`. Codice, commenti e commit in inglese (Conventional Commits), testi a schermo e indirizzi in italiano, tutti in `app/words.ts` tranne quelli delle singole schermate.
- Apostrofo tipografico (’) nei testi a schermo.
- Testi sopra il telaio: due righe da 390 px al massimo, circa 60 caratteri.
- Colori e misure vengono dalla grafica scelta: non inventarne. Le misure sono quelle di un telefono da 390 × 844 e passano per `scale`. Un colore di filo nuovo va controllato anche per chi non distingue i colori.
- React solo per le schermate. Il ricamo è canvas: sfondo, legno, petali, anello che gira (CSS, non costa nulla) e un piano davanti per tutto ciò che si muove.

## Dove mettere le mani

| Per cambiare                                                    | File                                                                                                                                                                                                |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quanto è difficile un livello, che cosa introduce un capitolo   | `generator/plan.ts`, poi `pnpm curve` per vedere l'effetto                                                                                                                                          |
| Come si sceglie tra i tavoli possibili                          | `generator/level.ts`                                                                                                                                                                                |
| Forme dei fiori                                                 | `RECIPES` in `generator/flower.ts`                                                                                                                                                                  |
| Nomi di fiori, varietà e capitoli                               | `generator/names.ts`                                                                                                                                                                                |
| Un ostacolo nuovo                                               | `rules/types.ts` e `rules/game.ts`, `solver/solver.ts`, `hinder` in `generator/deal.ts`, disegno in `theme/embroidery.ts`, lezione in `generator/plan.ts` e `app/words.ts`, voce in `app/Guide.tsx` |
| Animazioni                                                      | una `Act` per mossa in `game/scene.ts`: `seek(t)` mette tutto com'è dopo `t` millisecondi, così la stessa funzione va avanti e, per l'annulla, indietro                                             |
| Come si disegna una partita                                     | `game/hoop.ts` (legno, petali, anello) e `game/front.ts` (rocchetti, fili, ago), con i punti di `theme/embroidery.ts`                                                                               |
| PWA: manifesto, icone, immagini della finestra di installazione | `vite.config.ts` e `public/`; le schermate in `public/shots/` sono vere (390 × 780 a 2x) e vanno rifatte se cambia la grafica                                                                       |
| Come si propone l'installazione                                 | `app/install.ts` e `app/Advice.tsx`                                                                                                                                                                 |
| Quando entra una versione nuova                                 | `app/version.ts`                                                                                                                                                                                    |
| App Android: tasto indietro, condivisione                       | `app/native.ts`, `capacitor.config.ts` e `android/`                                                                                                                                                 |
| Che cosa passa da Safari alla schermata Home                    | `app/carried.ts`                                                                                                                                                                                    |

IMPORTANTE: Prima di toccare `rules/`, `solver/`, `generator/`, `app/save.ts` o `app/version.ts`, e per i bug che capitano solo ogni tanto, usa la skill `cuore` (`.claude/skills/cuore/`): alza l'effort a high per quel turno.

## Comandi

`pnpm dev`, `pnpm build`, `pnpm build:app`, `pnpm apk`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm curve [da] [a] [passo]`, `pnpm ready [livelli]`.

`pnpm curve` cerca davvero ogni livello: dal 61 in poi conta qualche secondo ciascuno. Vicino allo 0,01% la misura si basa su una decina di vittorie, quindi è di massima.

## Decisioni di Luis

- La grafica è Ricamo, scelta tra tre proposte. Minimale, sobria, bella da guardare.
- Livelli generati, mai fatti a mano: infiniti, sempre più difficili, sempre risolvibili.
- La difficoltà si misura con «finiti senza pensarci» (`casualWins`). Scende fino allo 0,01% al livello 500; da lì ogni capitolo va dallo 0,1% allo 0,01%, con il primo livello di respiro intorno all'1%. I livelli 1-60 insegnano il gioco e non cambiano.
- PWA su GitHub Pages. Licenza PolyForm Noncommercial, come Battiscopa.
- La versione si legge in fondo a «Come si gioca» e viene da `package.json`.

## Pubblicare

1. Alza `version` in `package.json`, commit `chore: release X.Y.Z`, tag `vX.Y.Z`.
2. `git push origin main vX.Y.Z`. Il push va in pubblico: chiedi prima a Luis.
3. `.github/workflows/pages.yml` ripete i controlli e pubblica in circa un minuto. Se un controllo fallisce resta online la versione di prima.

I commit usano l'email personale, già impostata in questo repository. Quelli fatti caricando file dal sito di GitHub prendono invece quella di lavoro: da evitare.

## Trappole già trovate

- **Aggiornamenti.** Chi ha l'app aperta usa ancora i file vecchi. Attivare subito la versione nuova glieli toglie, e in Chrome una richiesta partita nello stesso istante la blocca per minuti: da qui l'attesa in `app/version.ts`.
- **Risolutore.** Un rocchetto vuoto vale l'altro solo quando il tavolo è vuoto: prima contano le asole.
- **Generatore.** Alcune combinazioni di ostacoli, su certi fiori, non danno quasi mai tavoli risolvibili: per questo `take` ne prova altre.
- **Ordine sul tavolo.** Legare due fili non serve mai da solo: serve per i capi sfilacciati.
- **Schermi larghi e telefono di lato.** Hanno un'altra impaginazione: dopo ogni modifica a `game/layout.ts` o agli stili guarda anche 844 × 390 e 1500 × 800.
- **App Android.** È lo stesso gioco con Capacitor, costruito con `--mode app` in `dist-app/`: `isApp` si decide lì, così nel sito non entra nulla dell'app. Niente service worker: aggiorna lo store. `appId` non si può più cambiare dopo la prima pubblicazione. La versione viene da `package.json` (1.2.3 diventa 10203).
- **Safari.** Niente `ctx.filter`, `ctx.reset()` o `OffscreenCanvas`.

## Mai provato

Un telefono vero: trascinamento, suoni, app Android (provata solo sull'emulatore, Android 16), installazione su iPhone e passaggio dei fiori da Safari con il cookie. Il resto è stato provato con tocchi simulati in Chrome e in parte su WebKit; quegli script non sono nel progetto.
