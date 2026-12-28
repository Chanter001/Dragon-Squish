# Dragon Squish Reward Illustration Art Direction

This document records the approved visual split for the two permanent score rewards.

## Shared character identity

Both illustrations depict the same approved silver-haired dragon heroine from `assets/银白龙姬与云灵伙伴(2).png`. Preserve her identity and signature features: silver-white hair, lavender eyes, curved white dragon horns, white feathered wings, pale scaled dragon tail, elegant white dress, and the blue cloud-shaped companion. Do not redesign her face, palette, silhouette language, horns, wings, tail, or companion.

## 1,000 points — Standard reward

- Use the slimmer, lighter, more ethereal interpretation.
- Mood: graceful, airy, celestial and gentle.
- White/silver dress with restrained lavender ornamentation.
- Keep the pose elegant and readable at mobile reward-dialog size.
- Suggested asset: `assets/rewards/standard.webp`.

## 1,500 points — Special reward

- Use the fuller, more mature silhouette interpretation.
- Mood: more luxurious, confident and celebratory.
- Increase costume craftsmanship, jewelry, embroidery and scene richness without changing the character identity.
- Keep the white dress as the defining costume.
- Suggested asset: `assets/rewards/special.webp`.

## Production and acceptance

- These are two separate finished illustrations, not recolors or crops of one image.
- Both must be original, high-quality artwork with consistent facial identity and signature features.
- Check that the cloud companion remains a blue cloud, not a star or planet.
- Check the complete image at phone size and in the reward detail view.
- Do not connect an illustration to the live reward card until it has been visually reviewed and its file is committed.
- The 500-point reward remains a text-based encouragement reward; it does not need a third illustration.

## Current implementation boundary

The reward IDs and thresholds already exist in `src/rewards.js`, but the two production illustration files have not yet passed visual approval and must remain unlinked until replaced.


## Asset audit — 2026-12-28

The existing files at `assets/rewards/standard.webp`, `assets/rewards/special.webp`, and `assets/rewards/encourage.webp` were visually inspected against the approved master portrait. They depict an older pink-haired / purple-costume character concept and do not match the current silver-white-haired dragon heroine in the approved master image. They are legacy references only and are **not approved production reward art**. Keep all three files disconnected from the live reward UI; `src/rewards.js` must continue to use `asset: null` until replacement artwork is visually approved and committed.

The 1,000- and 1,500-point production illustrations remain outstanding. The 500-point reward remains text-only.
