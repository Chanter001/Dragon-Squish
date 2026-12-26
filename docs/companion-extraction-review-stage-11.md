# Companion Cloud Extraction Review — Stage 11

## Result
- Workflow run: 18
- Run ID: 52000381179
- Commit: e7fc14eb873d8c48d238bc48929089e7e5a15cfc
- Status: completed / success
- Artifact: companion-cloud-and-vapor-experiment

## Variants reviewed
The source crop is 195x165. The pipeline produced:
- 2x Lanczos: 390x330
- 2x gentle sharpen: 390x330
- 4x Lanczos: 780x660
- 4x gentle sharpen: 780x660

## Visual assessment
- 2x gentle sharpen is the preferred provisional candidate: it gives a modestly clearer edge without an obvious harsh halo at the reviewed preview scale.
- 2x Lanczos remains softer.
- 4x variants enlarge the existing softness and do not recover genuine detail.
- Upscaling does not create source detail. No variant qualifies as high-resolution restoration.

## Decision
Keep the 2x gentle-sharpen variant as a provisional candidate for subsequent display-scale and multi-background validation only. Do not promote it into production assets yet. The extracted cloud remains a candidate sprite, not a final approved companion asset.

## Next validation
Render the candidate at realistic mobile UI sizes on light, mid-tone, and dark backgrounds. Check edge halos, transparency fringe, apparent sharpness, and whether the original soft illustration style is preserved. Compare the original-size and 2x candidate at the same on-screen dimensions. Reject any version that looks artificially crisp or exposes extraction defects.
