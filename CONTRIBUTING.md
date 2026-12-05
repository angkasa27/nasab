# Contributing to Nasab

Thank you for helping. Issues and pull requests are welcome in English or Bahasa Indonesia.

## Reporting a problem

Open an issue with what you did, what you expected, and what happened. For a wrong mahram or waris
result, the quickest way to reproduce it is the tree itself: export it (the ⋯ menu → Ekspor / Export, which saves a JSON file)
and attach the file, or describe the family. Say which person you picked, which rules (Syafi'i or KHI),
and what the result should be.

## Changing a rule

Mahram and waris results come from `src/model/mahram.ts` and `src/model/faraid.ts`, and the rules they
follow are written down in [SPEC.md](SPEC.md). A change to a rule needs:

- **a source:** a book of fiqh, a KHI article, a Supreme Court decision, or a scholar's fatwa, cited in the
  pull request (and, where it helps, in a comment next to the code)
- **a test** in `src/model/*.test.ts` with the family it's about and the expected result
- **SPEC.md** updated to match

Where scholars differ, say which view the change follows and why. Rules that only apply under KHI are
overrides in `faraid.ts` (`Madhhab`), not changes to the Syafi'i engine.

## Translations

Every piece of text lives in `src/locales/en.json`, with the same keys in `src/locales/id.json`.
`src/i18n.test.ts` checks that no text is hard-coded in a component and that both files have the same keys,
so add a key to both. Relationship labels (Kakek, Bibi, Ipar…) are composed from parts in the locale files;
the tests in `i18n.test.ts` show how they should read for a sample family.

## Code

```sh
pnpm install
pnpm dev
pnpm test
pnpm build   # also type-checks
```

- pnpm only (there's a `pnpm-lock.yaml`).
- Keep the model (`src/model/`) free of UI code; the editor and the landing page only display its results.
- Run `pnpm test` and `pnpm build` before opening a pull request; CI runs both.
- One change per pull request, with a short description of why.

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE).
