/**
 * Guards translation: every user-facing string lives in locales/en.json, and every
 * key the code uses exists there. Adding a language = translating en.json.
 */
import { describe, expect, it } from 'vitest'
import i18next from 'i18next'
import en from './locales/en.json'
import id from './locales/id.json'
import { BASES, BLOCK_REASONS, NOTES, ROLES } from './model/faraid'
import { MAHRAM_BASES, MAHRAM_STATUSES } from './model/mahram'
import { DATE_ERRORS } from './model/dates'
import * as ops from './model/ops'
import { label, relationships } from './model/kinship'
import { family, idByName, indonesianTree, t } from './model/fixtures'

const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.ts', '!./model/fixtures.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>
const components = Object.entries(sources).filter(([path]) => path.endsWith('.tsx'))

/** A key exists as-is, or in its gender (_male/_female) or plural (_one/_other) forms. */
function hasKey(key: string) {
  const lookup = (k: string) => k.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown>)?.[part], en)
  return ['', '_male', '_female', '_one', '_other'].some((suffix) => typeof lookup(key + suffix) === 'string')
}

describe('no hardcoded text in components', () => {
  it('JSX text nodes are translated', () => {
    for (const [path, src] of components) {
      // Text between tags that contains a letter, e.g. `>Delete<` or `>Add relative</h3>`.
      // Text between tags that contains a letter, e.g. `>Delete<` or `>Add relative</h3>`. Skips
      // spans that are really code (TypeScript generics like useState<string>(null) also have < >).
      const code = /[=;[\]]|&&|\|\||\breturn\b|\bconst\b|\bfunction\b|\bexport\b|\b\w+\??: [A-Z]\w*$|\)\s*:|\?\s*\(/
      const hits = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)<[/A-Za-z]/g)]
        .map((m) => m[1].trim())
        .filter((text) => text && !code.test(text))
      expect(hits, path).toEqual([])
    }
  })

  it('placeholder, title, aria-label and alt are translated', () => {
    for (const [path, src] of components) {
      const hits = [...src.matchAll(/\b(placeholder|title|aria-label|alt)="([^"]*[A-Za-z][^"]*)"/g)].map((m) => m[0])
      expect(hits, path).toEqual([])
    }
  })

  it('confirm() and toast messages are translated', () => {
    for (const [path, src] of components) {
      const hits = [...src.matchAll(/\b(confirm|setToast)\(\s*(['"`])/g)].map((m) => m[0])
      expect(hits, path).toEqual([])
    }
  })
})

describe('every key used exists in en.json', () => {
  it("literal t('…') keys and ops error keys", () => {
    const missing: string[] = []
    for (const [path, src] of Object.entries(sources))
      for (const m of src.matchAll(/\b(?:t|fail)\(\s*'([^'$`]+)'/g)) if (!hasKey(m[1])) missing.push(`${path}: ${m[1]}`)
    expect(missing).toEqual([])
  })

  it('waris and mahram terms', () => {
    const keys = [
      ...ROLES.map((r) => `role_${r}`),
      ...BASES.map((b) => `basis_${b}`),
      ...NOTES.map((n) => `note_${n}`),
      ...BLOCK_REASONS.map((r) => `blocked_${r}`),
      ...MAHRAM_STATUSES.map((s) => `mahram_${s}`),
      ...MAHRAM_BASES.map((b) => `basis_${b}`),
      ...DATE_ERRORS.map((e) => `dateError.${e}`),
      'waris.syafii',
      'waris.khi',
    ]
    expect(keys.filter((k) => !hasKey(k))).toEqual([])
  })

  it('"great-" prefixes come from the locale', () => {
    expect((t as unknown as (k: string, o?: object) => string)('great_grandparent', { context: 'male', greats: 'X' })).toBe(
      'Xgrandfather',
    )
  })
})

/** All keys of a locale, flattened: { "panel.father": "Father", … }. */
const flatten = (o: object, prefix = ''): Record<string, string> =>
  Object.fromEntries(
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'string' ? [[prefix + k, v]] : Object.entries(flatten(v as object, `${prefix}${k}.`)),
    ),
  )
const vars = (text: string) => new Set([...text.matchAll(/{{(\w+)}}/g)].map((m) => m[1]))

describe('Indonesian (id.json)', () => {
  const enFlat = flatten(en)
  const idFlat = flatten(id)

  it('has exactly the same keys as English', () => {
    expect(Object.keys(idFlat).filter((k) => !(k in enFlat))).toEqual([])
    expect(Object.keys(enFlat).filter((k) => !(k in idFlat))).toEqual([])
  })

  it('uses only {{placeholders}} the code supplies', () => {
    // Composed labels get both cases of each part, so each language picks its own word order.
    const composed = new Set(['owner', 'ownerLower', 'rel', 'relLower'])
    const bad = Object.entries(idFlat).flatMap(([k, text]) =>
      [...vars(text)].filter((v) => !vars(enFlat[k]).has(v) && !composed.has(v)).map((v) => `${k}: {{${v}}}`),
    )
    expect(bad).toEqual([])
  })

  it('every literal translation is filled in', () => {
    expect(Object.entries(idFlat).filter(([, v]) => !v.trim())).toEqual([])
  })
})

describe('Indonesian relationship labels', () => {
  const idT = i18next.createInstance()
  idT.init({ lng: 'id', resources: { id: { translation: id } }, interpolation: { escapeValue: false } })
  const tt = idT.t.bind(idT) as never
  const lbl = (doc: Parameters<typeof relationships>[0], who: string, from = doc.rootId) => label(tt, relationships(doc, from)[who][0])

  it('reads naturally on the Indonesian family sample', () => {
    const doc = indonesianTree()
    const by = (name: string) => lbl(doc, idByName(doc, name))
    expect({
      bambang: by('Bambang Sudarmo'),
      endang: by('Endang Sulastri'),
      joko: by('Joko Purnomo'),
      yuni: by('Yuni Astuti'),
      ratna: by('Ratna Sari'),
      dinda: by('Dinda Ayu Lestari'),
      mbah: by('Soedarmo'),
      bayu: by('Bayu Aji'),
      mertua: by('Suryadi'),
      alif: by('Muhammad Alif'),
    }).toEqual({
      bambang: 'Pakde',
      endang: 'Bude',
      joko: 'Om',
      yuni: 'Tante',
      ratna: 'Kakak perempuan',
      dinda: 'Adik perempuan',
      mbah: 'Kakek',
      bayu: 'Sepupu',
      mertua: 'Ayah mertua',
      alif: 'Anak laki-laki',
    })
  })

  it('distinguishes Pakde/Bude (older) from Om/Tante (younger)', () => {
    const b = family()
    b.do('aunt', (d) => ops.addSibling(d, b.ids.father, 'female', 'younger'))
    expect(lbl(b.doc, b.ids.uncleOld)).toBe('Pakde')
    expect(lbl(b.doc, b.ids.aunt)).toBe('Tante')
    expect(lbl(b.doc, b.ids.father)).toBe('Ayah')
    expect(lbl(b.doc, b.ids.bigBro)).toBe('Kakak laki-laki')
    expect(lbl(b.doc, b.ids.littleSis)).toBe('Adik perempuan')
    expect(lbl(b.doc, b.ids.cousin)).toBe('Sepupu')
  })

  it('uses Indonesian word order and buyut/cicit levels', () => {
    const b = family()
    expect(lbl(b.doc, b.ids.wifeAunt)).toBe('Tante istri') // "Wife's aunt": her father's younger sister
    expect(lbl(b.doc, b.ids.wifeFather)).toBe('Ayah mertua')
    b.do('gf', (d) => ops.addParent(d, b.ids.father, 'male'))
      .do('ggf', (d) => ops.addParent(d, b.ids.gf, 'male'))
      .do('gggf', (d) => ops.addParent(d, b.ids.ggf, 'male'))
      .do('grandson', (d) => ops.addChild(d, b.ids.son, 'male'))
      .do('ggs', (d) => ops.addChild(d, b.ids.grandson, 'male'))
    expect(lbl(b.doc, b.ids.ggf)).toBe('Kakek buyut')
    expect(lbl(b.doc, b.ids.gggf)).toBe('Kakek canggah')
    expect(lbl(b.doc, b.ids.ggs)).toBe('Cicit laki-laki')
    const u = ops.unionsOf(b.doc, b.ids.me)[0]
    b.do(null, (d) => ops.editUnion(d, u.id, { status: 'divorced' }))
    expect(lbl(b.doc, b.ids.wife)).toBe('Mantan istri')
  })

  it('marks the deceased with Alm./Almh.', () => {
    expect(idT.t('deceased', { context: 'male' })).toBe('Alm.')
    expect(idT.t('deceased', { context: 'female' })).toBe('Almh.')
  })
})
