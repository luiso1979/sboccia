# Sboccia

Rompicapo per il browser del telefono: i fili passano dal tavolo ai rocchetti, dai rocchetti al telaio, dal telaio ai petali di un fiore. Livelli infiniti, creati dal loro numero e sempre risolvibili. Regole del gioco e indirizzi utili sono in `README.md`.

Online su https://luiso1979.github.io/sboccia/: ogni push su `main` va in pubblico.

## Principi

1. **Ogni livello si può finire.** `findLevel` tiene solo tavoli che il risolutore ha portato in fondo. Se cambi una regola in `rules/`, cambia anche `solver/solver.ts`, che la riscrive con i numeri per essere veloce: `test/solver.test.ts` confronta i due provando tutte le mosse.
2. **Un livello è lo stesso per tutti, per sempre.** Tutto ciò che partecipa a crearlo (`rules/`, `solver/`, `generator/`) usa solo `Dice` e numeri esatti: niente `Math.random`, `Date`, `Math.sin` o simili nelle decisioni, niente limiti di tempo, solo conteggi. Il test «never change» se ne accorge. Se il cambiamento è voluto, alza `EDITION` in `generator/garden.ts` e aggiorna le impronte con `pnpm test -u` e di' in `isSameSince` quali livelli non sono cambiati: i fiori fatti restano sempre, le partite a metà solo in quelli. Poi `pnpm ready`, che riscrive `generator/ready.ts` con i primi mille livelli già cercati: ci mette mezz'ora, ma risparmia l'attesa ai telefoni.
3. **Le regole non sanno nulla della grafica.** L'esito di una mossa è già deciso quando l'animazione parte. `game/scene.ts` racconta soltanto.
4. **Una sola misura.** Una casella, un giro, un posto, un petalo. Nessun numero sullo schermo di gioco.
5. **Niente timer, niente vite, annulla sempre.**
6. **Tutto in casa.** Nessuna richiesta ad altri siti, nessun CDN. Percorsi relativi, perché il gioco può stare in una sottocartella. L'unico indirizzo completo è quello di `og:image` in `index.html`: se il gioco cambia sito, cambia anche lui.
7. **Funziona senza rete.** Tutto ciò che serve per giocare deve finire nella scorta del service worker (`globPatterns` in `vite.config.ts`).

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
| Che cosa passa da Safari alla schermata Home                    | `app/carried.ts`                                                                                                                                                                                    |

## Comandi

`pnpm dev`, `pnpm build`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm curve [da] [a] [passo]`, `pnpm ready [livelli]`.
