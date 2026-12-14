# Neighborhood search preview

Branch: feature/neighborhood-search-preview. Production baseline: 98cd4621b2990d825dab656d45a092f84fa9642a.

The homepage follows the approved pink Ara design with live HTML controls, not a flattened screenshot. It retains the original diagnosis intake, lower homepage examples, category switcher and follow-up links. The prior showroom is moved just below the new hero.

`POST /api/neighborhood` uses the existing server-only `GOOGLE_PLACES_API_KEY`, `DIAGNOSIS_SIGNING_SECRET` and `DIAGNOSIS_ENABLED`. It does not send email, write applications, connect GBP OAuth or publish posts. The handler is separate from `/api/diagnosis` so existing diagnosis actions remain unchanged.

- Browser location is requested only on explicit button click. Permission denial, unavailable position and timeout fall back to city/ZIP input. No IP-derived city is invented.
- No search runs on page load. Keywords/chips alone do not incur Places requests. Coordinates stay in page memory; no persistent position or Places-result storage is added.
- Text Search returns at most five Places with names, addresses, source links and provider attribution. Coordinate mode is a 10km location bias, not a strict boundary. Explicit area mode appends the user-selected city/ZIP to the keyword.
- Results are not Google Search/Maps rankings. A missing result does not prove nonvisibility. The Google-hosted map is a separate query and may differ from the list. Source links are always available even if the embedded map is blocked by browser policy.
- Same-origin JSON requests only; bounded input, 10s upstream timeout, no upstream response/key logging, no-store headers and per-warm-instance burst limits (8/client/minute, 40/instance/minute). These limits are not a distributed billing cap; existing Cloud quota/budget settings still apply. No new paid cloud resources were created.
- New branch preview has a branch-only DIAGNOSIS_ENABLED=true setting. Production settings remain unchanged. Server-only credentials are reused without printing or copying them to browser assets.

## Verification

`npm test`: 25 tests pass (15 existing diagnosis, 10 neighborhood). Syntax checks pass for new frontend and server code. HTML IDs are unique and nesting is balanced.

Browser and deployed API verification must be recorded after the preview is available. Do not claim production deployment before approval. No production merge, API credential change, domain change or GBP post is part of this patch.
