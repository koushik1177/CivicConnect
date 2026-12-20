# AI Classification Evaluation

## Methodology
- **Script:** `backend/scripts/eval-ai.js`
- **Dataset:** `backend/tests/fixtures/geminiFixtures.json` (22 labeled sample cases covering `roads`, `water`, `electricity`, `sanitation`, `parks`, `other`, plus dark/irrelevant/blurry negative and uncertain cases).
- **Prompt Version:** `civic-v2.0`
- **Mode:** Recorded fixture baseline (offline deterministic evaluation of `civicAI.normalize()` against recorded Gemini JSON outputs; does **not** claim live production accuracy on unseen field photos).

## Measured Results

| Metric | Result |
|---|---|
| Total Labeled Cases | 22 |
| Validity Agreement (`valid`) | 22/22 (100.0%) |
| Category Accuracy | 21/22 (95.5%) |
| Priority Agreement | 21/22 (95.5%) |
| Flagged `uncertain` | 3/22 |

## Key Takeaways
- Low-confidence (`< 0.55`) and invalid/irrelevant images are reliably flagged `uncertain: true` so administrators are prompted to perform manual review.
- Ambiguous boundary cases (e.g., sewage/stormwater overflow between `water` and `sanitation`) highlight why human-in-the-loop admin override (`PATCH /api/admin/issues/:id/ai-review`) remains mandatory.
