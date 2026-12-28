# Copilot Cloud Smoke Test

- Executed at: `2026-12-28T13:37:59Z`
- Repository: `Chanter001/Dragon-Squish`
- Environment: Linux cloud workspace
- Working directory: `/workspaces/Dragon-Squish/Chanter001/Dragon-Squish`
- Runtime: Node.js `v26.13.1`, npm `11.20.0`
- Branch: `experiment/copilot-cloud-smoke`
- Base branch: `experiment/companion-cloud-pipeline`
- Base commit: `e1dd53b18fced85c8a9d2e44cafd46b108842e56`

## Commands

- `npm test`
- `npm run validate:portrait`

## Actual Results

| Command | Exit code | Result |
| --- | ---: | --- |
| `npm test` | `0` | 114 tests passed, 0 failed |
| `npm run validate:portrait` | `1` | Failed because `assets/portrait-layers.json` could not be found |
