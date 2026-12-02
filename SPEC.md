# Nasab — Spec (v1)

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

## Next: perspective, mahram and waris (v2)

Build order: perspective, then mahram, then waris (Syafi'i first, then KHI).

### Perspective (replaces "Me")

- **Switching:** "View from here" in a person's panel. A toolbar chip "Viewing as: X ×" resets to the default view.
- **What changes:** relationship labels and mahram badges.
- **What doesn't:** the layout stays put. It is anchored to a hidden tree root, which "Set as tree root" changes.
- **Saved where:** in the browser, not in the tree file, so an exported tree opens from the default view.
- **The perspective person's card:** labelled "Viewpoint", with the gold ring.

### Mahram

- **Who gets a badge:** opposite-gender cards only. The spouse gets none.
- **Toggle:** a toolbar button "Mahram", on by default and remembered.
- **Statuses:** Mahram, Non-mahram, and Can't marry now. The reason shows in a tooltip on hover, or on tap on touch screens, e.g. "Mother's sister (nasab)".
- **Nasab:** ancestors, descendants, siblings and their descendants, and the children of any ancestor beyond the parents (aunts and uncles at every level). The children of aunts and uncles (cousins) are not mahram.
- **Musaharah** (permanent, and kept after divorce):
  - by the akad alone: the spouse's ancestors, a parent's or grandparent's spouse (stepparent), and a descendant's spouse
  - only ba'da dukhul (`Union.consummated`): the spouse's descendants
- **Can't marry now:** only the wife's sister, paternal/maternal aunt or niece, while the marriage lasts. Other temporary cases (a woman married to someone else, the four-wife limit) are not shown.
- **Dukhul condition:** it applies only between a man and his wife's descendants (and, mirrored, a woman and her mother's husband). Every other musaharah link is made by the akad alone; for example, a husband's son from another wife is mahram to her, because she was married to his father. An ex-wife is non-mahram.
- **Not yet:** radha'ah (milk kinship).

### Waris (faraid)

- **Opening it:** "Calculate waris" in a person's panel. For a living person it is labelled "If X died today" (a simulation). For a deceased person it uses who was alive at their death.
- **Rules:**
  - A Syafi'i / KHI switch (remembered in this browser). KHI is implemented as overrides on Syafi'i (`Madhhab` in `faraid.ts`):
    - **Art. 193:** radd also goes to the spouse. The text makes no exception; court practice varies.
    - **Supreme Court decision 86 K/AG/1994:** any child, son or daughter, blocks the deceased's siblings and other collateral relatives (case law, not the KHI text; the majority of classical scholars disagree).
    - **Art. 185, ahli waris pengganti:** a child who died before the deceased is replaced by their own children, at the grandchild degree only (Supreme Court). A substitute gets no more than the living child with the largest share, and the excess goes back to the living children. This reading of Art. 185(2) is ours; the text doesn't settle it.
    - **Art. 177 with SEMA 2/1994** (the father's ⅓ only with a husband and mother) gives the same result as Syafi'i.
    - Anything KHI doesn't regulate (grandfather with siblings, grandmothers, …) follows Syafi'i.
  - Dzawil arham inherit when there is no regular heir (as later Syafi'i scholars and Indonesian practice do).
  - Radd: in Syafi'i mode the surplus goes back to the fixed-share heirs, not the spouse (KHI: see above).
- **Who inherits:**
  - A non-Muslim (`Person.muslim` false) does not inherit.
  - Death order comes from death dates. When dates can't settle it, the calculator asks "Did X die before Y?" only where the answer changes the result. "I don't know" counts as having died together, so neither inherits from the other.
- **Results:**
  - Each heir's share as a fraction, plus who is blocked (mahjub) and by whom.
  - An optional total. Amounts are plain numbers with a dot every three digits (`1.250.000`), no currency, rounded to whole numbers, with any rounding remainder shown so the parts add up exactly.
  - Once a total is entered: funeral costs (tajhiz), debts (dayn) and a bequest (wasiyyah) come off it first, in that order, before the heirs' split (`settleEstate` in `format.ts`). The bequest is capped at ⅓ of what's left after costs and debts; the panel says so when it caps it, and notes that a bequest to an heir needs the other heirs' consent (not checked). If costs and debts exceed the estate, nothing is left for the heirs and the shortfall is shown.
  - A collapsible "How it was calculated" section: asal masalah, 'awl or radd if applied, and who blocks whom.
  - While the calculator is open, cards show share badges instead of mahram badges. Closing it brings the mahram badges back.
  - Terms are in English with the fiqh term in brackets: "Blocked (mahjub)", "Residuary ('ashabah)".
  - A one-line note: "For guidance. Confirm with a scholar or the Pengadilan Agama."
- **Engine notes** (`src/model/faraid.ts`, Syafi'i):
  - **Unknown placeholders** (people created automatically, with no details) are left out. If one of them would inherit if alive, the result lists them so the user can name them or mark them deceased.
  - **Questions, skipped people and non-Muslims** are only mentioned when that person would actually inherit otherwise. This is checked by re-running the calculation with them included.
  - **Spouse:** only current marriages inherit (`status` married).
  - **Prophets** leave no inheritance (hadith), so the calculator shows that instead of a calculation. A prophet is recognised by the ﷺ honorific in the name.
  - **Dzawil arham (tanzil):** covered for daughters' and son's daughters' descendants, sisters' children, maternal brothers' children, brothers' daughters, and the maternal grandfather. Within one line, a male gets twice a female. Aunts, maternal uncles and cousins' daughters aren't covered yet, because the tanzil scholars differ on them.
- **Out of scope:**
  - exclusion flags other than Muslim (killer, slander)
  - haml (unborn), mafqud (missing), khuntsa

## Out of v1

Photos, notes, adoption and step-children, merging duplicates, linking existing people as parents or children, multiple trees, printing on paper sizes, sharing and accounts, a "view as" mode.

## Known risk

A person with many spouses (12 in the Prophet ﷺ example) gets a deep stack of brackets. Marriages between distant branches need one long bracket across the chart.
