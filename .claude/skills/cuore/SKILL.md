---
name: cuore
description: Usala PRIMA di modificare regole, risolutore, generatore, salvataggi o aggiornamenti della PWA di Sboccia, e per i bug che capitano solo ogni tanto o solo su un telefono.
effort: high
---

Stai toccando una parte delicata di Sboccia: uno sbaglio qui può rovinare le partite salvate o lasciare i giocatori su una versione vecchia.

1. Rileggi i Principi 1, 2 e 7 e le «Trappole già trovate» in `CLAUDE.md`.
2. Se cambi una regola in `rules/`, cambia anche `solver/solver.ts`.
3. Se un livello già esistente cambierebbe, fermati e chiedi a Luis prima di alzare `EDITION`.
4. Se cambi la forma dei salvataggi in `app/save.ts`, quelli vecchi devono continuare ad aprirsi.
5. Alla fine lancia `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm format:check`.
