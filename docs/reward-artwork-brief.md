# Reward Artwork Brief — Keep the Three Milestones Distinct

Owner: GPT (art direction, final visual acceptance, integration).
Reference branch: `experiment/muse-stage7-integration-rehearsal`.

## Product truth — do not change these rewards

The game has exactly these milestone meanings:

| Score | Reward ID | Display title | Actual reward |
|---:|---|---|---|
| 500 | `encourage` | 再接再厉 | A personal encouragement message / first-stage celebration. **Not a character illustration.** |
| 1000 | `standard` | 普通版龙娘 | The standard/normal-version dragon girl character illustration. |
| 1500 | `full` | 丰满版龙娘 | A special fuller/premium version of the same dragon girl. |

Do not rename, reorder, merge, replace, or reinterpret these milestones. In particular, 500 points must remain a message reward; it must not receive a substitute illustration. The 1000 and 1500 rewards are two versions of the same approved character, not unrelated fantasy scenes or different characters.

## Single visual source of truth

Use only `assets/银白龙姬与云灵伙伴(2).png` (1254×1254 transparent PNG) as the character identity reference. Preserve its recognizable design:
- silver-white hair and pale lavender eyes;
- the original face, expression, curved white horns and pointed ears;
- the original white / pale-lavender clothing design and coverage;
- the original dragon wings (not feathered angel wings), pale scaled dragon tail and silhouette;
- the small blue cloud companion.

Do not redesign the character, change her species, replace dragon wings with feather wings, alter the face or eye color, invent new accessories that obscure the original design, or turn the reward into a generic moon-princess / shrine-maiden illustration. A background may support the character, but must not become the main subject.

## Version distinction

### 1000 — 普通版龙娘
- This is the baseline, recognizable everyday character version.
- Keep the approved original outfit, proportions, face, horns, dragon wings, tail and companion.
- Use restrained decoration and a clear, readable full-character composition.
- No premium transformation, alternate costume, exaggerated body redesign, or extra revealing clothing.

### 1500 — 丰满版龙娘
- This is the premium/full special version of the **same** character, not a different character.
- “丰满版” means a fuller, richer presentation and more elaborate finish: richer fabric layering, refined ornament detail, fuller hair/tail/wing presentation, more polished lighting and composition.
- Preserve the approved outfit identity and coverage. Do not interpret this as nudity, lingerie, sexualization, or a drastic anatomy/body-proportion change.
- The 1500 version must be visibly more premium than the 1000 version while remaining unmistakably the same dragon girl.

## Production and acceptance gates

A generated concept is not a production asset. Do not set `REWARDS[*].asset` until the corresponding final artwork is reviewed and accepted.

For each final illustration:
1. Compare side-by-side with the approved master at face, hair, eyes, horns, ears, wing anatomy, tail scales, outfit and companion.
2. Reject feathered wings, identity drift, costume replacement, missing dragon traits, or misleading reward content.
3. Confirm the intended reward version is obvious: standard at 1000; premium fuller presentation at 1500.
4. Export the agreed production dimensions and format; verify the file opens and has no unintended crop/artifacts.
5. Only then wire the asset path into the matching reward ID. Keep the 500-point message reward asset-free.
6. Run the relevant reward tests and full `npm test`; report the exact tested commit SHA.

## Current status

The previously generated reward concepts are **not accepted production artwork**. They drift from the approved character design (including feather-like wings / altered costume presentation) and must not be wired into the game. The existing `asset: null` values remain correct until compliant final artwork is ready.

## Scope and safety

Work only on the named experiment branch and Draft PRs. Do not modify `main`, merge or close PRs, publish/deploy, alter GitHub Actions workflows, secrets, Pages/deployment configuration, or production resources. Do not claim missing final artwork or layer exports are complete.
