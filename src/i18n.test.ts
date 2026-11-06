/**
 * Guards translation: every user-facing string lives in locales/en.json, and every
 * key the code uses exists there. Adding a language = translating en.json.
 */
import { describe, expect, it } from 'vitest'
import en from './locales/en.json'
import { BASES, BLOCK_REASONS, NOTES, ROLES } from './model/faraid'
import { MAHRAM_BASES, MAHRAM_STATUSES } from './model/mahram'
import { t } from './model/fixtures'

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
      const code = /[=;[\]]|&&|\|\||\breturn\b|\bconst\b|\b\w+\??: [A-Z]\w*$|\)\s*:|\?\s*\(/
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
