# Family Tree Editor — Spec (v1)

A website for building and viewing your family tree. You click a person and add relatives from a menu. The app arranges the chart automatically.

## Data

Everything is one JSON document. It autosaves to `localStorage` on every change, and JSON export/import works as a backup. Importing replaces the current tree, after a confirmation prompt. The browser keeps one tree.

### Person
| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `name` | string \| null | null shows as "Unknown" |
| `gender` | `"male" \| "female"` | required |
| `birth` / `death` | partial date \| null | `{ year, month?, day? }`: year, year + month, or full date |
| `deceased` | boolean | independent of `death`, so it works when the date is unknown |
| `birthOrder` | number | position among the parents' children (fractional, so items can be inserted between others) |
| `multipleBirthGroup` | string \| null | twins, triplets or more share a group and one birth-order position |
| `muslim` | boolean | default true; for faraid (a non-Muslim heir doesn't inherit) |

### Union (a couple)
| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `partners` | `[personId, personId]` | always one male and one female |
| `status` | `"married" \| "divorced"` | widowed comes from a partner's `deceased`, it is not stored |
| `consummated` | boolean | dukhul; default true, implied (and locked) when the couple has children; for mahram rules |
| `order` | number per partner | 1st wife, 2nd wife… (fractional, like `birthOrder`) |
| `children` | personId[] | |

- The **only** stored relationships are unions (spouse + parent/child). Siblings, uncles and every other relationship are worked out from them.
- A person can be in several unions, which is how half-siblings work (they share one parent through different unions).
- Each person is a child of at most one union.
- `meId` points to the "Me" person. It is set when the tree is created and changed with "Set as me".

## Actions

Click a node (or tap it on mobile) to open the action menu.

- **Add father / mother**: creates the person's parent union if it is missing, with the other parent as an Unknown placeholder. Blocked if that parent already exists.
- **Add big / little brother or sister**: always a full sibling (same parent union), inserted just before or after the clicked person in birth order. If the clicked person has no parents yet, Unknown placeholder parents are created.
- **Add twin brother / sister**: adds a sibling to the clicked person's multiple-birth group (repeat for triplets or more).
- **Add wife / husband**: the gender is set automatically to the opposite of the clicked person's. Creates a new union, ordered after the existing ones.
- **Link existing person as spouse**: pick someone already in the tree (opposite gender), for marriages across branches. This is the only link to an existing person.
- **Add son / daughter**: asks which union if there are several. If there are none, an Unknown spouse is created first.
- **Set marriage status**: married or divorced, on a union.
- **Edit**: name, birth date, Muslim, deceased. The death date (optional) appears once Deceased is ticked; unticking clears it.
- **Clear details**: turns the person back into an Unknown placeholder and keeps the structure.
- **Delete**: removes the person and their links. Blocked, with an explanation, if it would split the tree into disconnected parts.
- **Set as me**.
- **Undo / redo**: a stack of snapshots of the whole document.

## View

- **Stack**: React + TypeScript + Vite, deployed as a static site (no backend).
- **Rendering**: React Flow (`@xyflow/react`). Each node is a React component with zoom/pan built in.
- **Layout**: our own family-chart algorithm (`src/layout/layout.ts`), no layout library.
  - The graph uses a **union node** (marriage dot) per couple: partners → dot → children.
  - **Strict generation rows** (`generations.ts`): each person sits in their blood-generation row. In a marriage across generations, the children sit one row below the lower partner and belong to that partner's household.
  - **Households**: a person plus their spouses in the same row. A household's children are laid out first, packed left to right, each with their own family below; the parents are then centred above them. If someone already sits there, the whole family below shifts right instead of being split.
  - **Order**: starts at the top of Me's father's line, so the father's side is on the left. Siblings stay together in birth order. A married-in spouse sits next to their partner; a spouse with their own family sits at the end of the sibling block, unless their partner is the last sibling, in which case spouses stay in marriage order. Other families (maternal side, in-laws) follow as whole blocks, closest to Me first.
  - **Right-angle lines only.** Neighbouring spouses get a straight side-to-side line with the dot in the gap. Spouses with someone between them get a ⊔ bracket below. Overlapping brackets get separate depths, and a row grows to fit its brackets.
- **Lines**: solid for married, dashed for divorced.
- **Card**: name or "Unknown", birth–death years if known, a deceased marker, the label relative to Me, and a color for gender.
- **Navigation**: zoom/pan, a search box that jumps to a person, collapse/expand branches, a "Center on Me" button.
- **Devices**: built for desktop, with menus usable by tap on a phone.

## Relationship labels

- Computed from the **shortest path** from Me. Blood relationships win a tie. The edit panel also lists the other relationships ("also: cousin's wife").
- Coverage:
  - **Tier 1**: parent, sibling (older/younger), spouse, child, grandparent/grandchild, uncle/aunt, nephew/niece, cousin
  - **Tier 2**: in-laws, great-grandparents and beyond ("great-great-grandfather")
  - Anything else shows as "Relative".
- **Divorce**: the spouse becomes "Ex-wife/Ex-husband", and relatives through them get the "former" prefix (for example "former father-in-law"). Children stay "Son/Daughter", since blood wins.
- **i18n**: react-i18next with English JSON files. Keys keep the older/younger distinction even when English doesn't (`uncle.older`, `uncle.younger`), so Indonesian (Pakde/Om, Bude/Tante…) can be added later without changing the data.

## Next: mahram and waris

Planned. The data is being prepared first (`muslim`, `consummated`). Still open: death order when dates are unknown, which rules to follow (a madhhab or KHI), and estate/debt/wasiyyah inputs. Radha'ah (milk kinship) is skipped for now.

## Out of v1

Photos, notes, adoption and step-children, merging duplicates, linking existing people as parents or children, multiple trees, image/print export, sharing and accounts, a "view as" mode.

## Known risk

A person with many spouses (12 in the Prophet ﷺ example) gets a deep stack of brackets. Marriages between distant branches need one long bracket across the chart.
