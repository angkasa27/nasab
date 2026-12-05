<p align="center"><img src="public/logo.svg" width="72" alt="" /></p>

<h1 align="center">Nasab</h1>

<p align="center">
  Know your nasab, understand mahram and waris.<br />
  <a href="https://nasab.asaa.dev">nasab.asaa.dev</a> · <a href="https://nasab.asaa.dev/en/">English</a>
</p>

![Nasab: a family tree with the logo](public/og-en.png)

Nasab is a family tree you build in the browser. From the tree it works out, with the reasons, who each
person's mahram are and how an estate is shared among the heirs under faraid.

> _Bahasa Indonesia:_ Nasab adalah aplikasi pohon keluarga di browser. Dari pohon itu, Nasab menunjukkan
> siapa saja mahram seseorang dan menghitung pembagian waris sesuai faraid, lengkap dengan alasannya.
> Aplikasinya tersedia dalam Bahasa Indonesia dan Inggris.

## Why

_"Learn enough about your lineage to facilitate keeping your ties of kinship."_ (At-Tirmidhi no. 1979) Knowing your
nasab is where mahram and waris start: who you may not marry, who is family by marriage, and who inherits
from whom. Nasab makes that tree easy to build, and reads those answers off it.

## Features

- **Build the tree:** start with yourself and press `+` around a card to add parents, siblings, a spouse or
  children. The layout arranges itself. Twins, birth order, several marriages and half-siblings are supported.
- **Relationship labels:** every card is labelled from whoever you pick as the viewpoint (Kakek, Bibi,
  Sepupu, Ipar…), in Indonesian and English.
- **Mahram:** pick someone and their mahram are marked on the tree, each with its reason: by nasab, or by
  marriage (musaharah), including the "can't marry now" cases.
- **Waris (faraid):** pick who died. Each heir's share shows on their card with its reason, and who is
  blocked and by whom. Enter the estate to see amounts, after funeral costs, debts and a bequest. Syafi'i or
  KHI (Kompilasi Hukum Islam) rules.
- **Save and share:** export as PNG, JPG, PDF or SVG, the whole tree or what's on screen.
- **Private:** no account and no server. The tree stays in your browser (`localStorage`); export it to a
  JSON file as a backup and import it on another device.
- Fold branches, search by name, undo and redo, colourful or plain cards.

The full rules, including what isn't covered yet, are in [SPEC.md](SPEC.md).

> [!IMPORTANT]
> Nasab's mahram and waris results are for guidance. Confirm with a scholar or the Pengadilan Agama before
> acting on them.

## Development

Requires Node 22+ and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev        # http://localhost:5173: the landing page at /, the editor at /app/ (English under /en/)
pnpm test       # unit tests (Vitest)
pnpm build      # type-check, then build to dist/
```

The app is static: `dist/` can be served by any static host.

### Where things are

| Path | What |
| --- | --- |
| `src/model/` | The tree and its rules, with no UI: `kinship.ts` (relationship labels), `mahram.ts`, `faraid.ts` (waris), `ops.ts` (editing), `io.ts` (import/export) |
| `src/layout/` | Placing people and lines on the chart |
| `src/App.tsx`, `src/components/` | The editor |
| `src/landing*.tsx` | The landing page and its animated scenes |
| `src/locales/` | Translations: `en.json` and `id.json` |
| `examples/` | Sample trees that can be imported |
| `SPEC.md` | What the app does, and the rules it follows |

## Contributing

Bug reports, corrections to the rules (with a source) and translations are welcome. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
