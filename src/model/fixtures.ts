/** Test helpers: build trees through the real ops, and read labels in English. */
import i18next from 'i18next'
import en from '../locales/en.json'
import type { TreeDoc } from './types'
import * as ops from './ops'
import { label, relationships } from './kinship'
import { parseDoc } from './io'
import prophet from '../../examples/prophet-muhammad-family.json'
import indonesian from '../../examples/keluarga-indonesia.json'

await i18next.init({ lng: 'en', resources: { en: { translation: en } } })
export const t = i18next.t as never

export function ok(r: ops.Result) {
  if ('error' in r) throw new Error(r.error)
  return r
}

/** Each step applies an op and names the focused person, saving their id under that name. */
export function build(rootName = 'Me', gender: 'male' | 'female' = 'male') {
  let doc = ops.createTree(rootName, gender)
  const ids: Record<string, string> = { me: doc.rootId }
  const api = {
    get doc() {
      return doc
    },
    ids,
    do(name: string | null, r: (d: TreeDoc) => ops.Result) {
      const res = ok(r(doc))
      doc = res.doc
      if (name && res.focus) {
        ids[name] = res.focus
        doc = ok(ops.editPerson(doc, res.focus, { name })).doc
      }
      return api
    },
    union(a: string, b: string) {
      return ops.unionsOf(doc, ids[a]).find((u) => u.partners.includes(ids[b]))!
    },
  }
  return api
}

/** Me with parents, siblings, an uncle and cousin, a wife, a son, and the wife's father and aunt. */
export function family() {
  const b = build()
  const { ids } = b
  b.do('father', (d) => ops.addParent(d, ids.me, 'male'))
    .do('mother', (d) => ops.addParent(d, ids.me, 'female'))
    .do('bigBro', (d) => ops.addSibling(d, ids.me, 'male', 'older'))
    .do('littleSis', (d) => ops.addSibling(d, ids.me, 'female', 'younger'))
    .do('uncleOld', (d) => ops.addSibling(d, ids.father, 'male', 'older'))
    .do('cousin', (d) => ops.addChild(d, ids.uncleOld, 'male'))
    .do('wife', (d) => ops.addSpouse(d, ids.me))
    .do('son', (d) => ops.addChild(d, ids.me, 'male'))
    .do('wifeFather', (d) => ops.addParent(d, ids.wife, 'male'))
    .do('wifeAunt', (d) => ops.addSibling(d, ids.wifeFather, 'female', 'younger'))
  return b
}

export const labelOf = (doc: TreeDoc, id: string, i = 0, from = doc.rootId) => label(t, relationships(doc, from)[id][i])

/** The Prophet ﷺ example tree, as it loads in the app. */
export const prophetTree = () => parseDoc(structuredClone(prophet))!
/** The Indonesian family sample (root: Rizky Pratama). */
export const indonesianTree = () => parseDoc(structuredClone(indonesian))!
/** Person id by name in a tree. */
export const idByName = (doc: TreeDoc, name: string) => Object.values(doc.people).find((p) => p.name === name)!.id
