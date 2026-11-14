# ASA-83 — public introduction

Public URL: https://speakrecall.onrender.com/about.html

## Scope

- Static HTML, CSS and local images under `frontend/public`. No JavaScript, added runtime dependencies, third-party analytics, cookies or database changes.
- App remains at `/`. CTA links use `/?from=about`; existing AppEntry, auth, OAuth callbacks and Review code are unchanged.
- Separate public privacy page: `/about/privacy.html`. Contact `speakrecall@gmail.com` was explicitly supplied for publication.
- Synthetic app screenshots from `frontend/tests/landing-screens-fixture.html`: actual PhraseRegistration / PracticeSession components, no network calls or user records. Material passes the current learning-reference validator, with five application and two conversation examples. Fixture is excluded from the production build.
- Screenshot reproduction: use a 390 × 740 viewport; default fixture shows registration (enter `結局行かなかった。`), `?screen=review` shows original, `?screen=application` shows application. Capture viewport JPEGs to `frontend/public/about`.
- OGP image is local typography, 1200 × 630 PNG. All introduction assets together are approximately 105 KB, with screenshots lazy-loaded. No extra JS enters the app bundle.

## Content verification

- Current registration flow accepts Japanese or English; manual registration also exists. Review uses self-rating and at most three questions. Voice is optional, maximum 15 seconds.
- Public demo `/api/v1/demo/voice/access` returned enabled, max_seconds=15, daily_operations=6 on 2026-11-14. Transcription and evaluation each consume one operation, so this is not advertised as six complete answers.
- Formal billing / general-release pricing is not established. Historical 15/150 discussions are not treated as deployed limits. Source migrations contain free=30/pro=300 generation limits; an account's deployed configuration was not independently inspected. The landing does not offer fixed quotas or prices and directs invited users to applicable account/invitation terms.
- ASA-82 is now implemented and tested, unlike the issue's older description. It is described as experimental custom MCP access, not a publicly listed plugin or guaranteed plan/device support. Conversation closure alone does not guarantee tool invocation.
- No guaranteed learning outcomes, search ranking or AI recommendation claims.

## Local checks — 2026-11-14

- `npm.cmd run build` and `npm.cmd run lint`: passed. App bundle hashes unchanged from before this addition.
- HTML parsing: no script tags; metadata present; every local image/stylesheet/page link resolves; all screenshot alt/dimensions present.
- Browser widths 375 / 390 / 430 / 1440 px: no horizontal overflow. Desktop uses three columns, mobile a single column. FAQ opens with native details/summary; keyboard focus is visible and links use standard navigation.
- Separate localhost origin with no logged-in app session: landing readable; CTA reaches existing login screen. No live Google login was performed or auth state modified. Cookie-free HTTP verification covers the same public HTML; a separate private-browser UI session is not claimed.
- Privacy contact is a mailto link; no message was sent.

## Search configuration

- Canonical/OG URL `/about.html`; sitemap includes only public introduction and privacy pages.
- OAI-SearchBot and general crawlers may read public introduction/assets. Private app and auth routes are disallowed. GPTBot is independently disallowed for the site.
- Robots controls are not access control; app data remains protected by existing authentication.
- References: https://developers.openai.com/api/docs/bots ; https://render.com/docs/redirects-rewrites
- Render's existing-file priority permits `/about.html` and its assets despite the existing SPA fallback. Directory `/about/` was deliberately avoided because Vite's development fallback served the app there.
- Public HTTP checks do not impersonate verified OpenAI IP ranges and cannot prove future WAF behavior, indexing or recommendation.

## Deployment

- Implementation commit `5a6e42e` pushed to `main`; Render static site reports that commit Live (14.5-second auto-deploy).
- Cookie/auth-free GET with OAI-SearchBot User-Agent: introduction, privacy, stylesheet, three screenshots, OGP PNG, robots, sitemap and existing app `/` all return HTTP 200 with the expected content types. Public HTML/CSS/XML/text match the local build after normalizing Git line endings. Images are recompressed in delivery, so byte identity is not asserted.
- Public browser widths 375 / 390 / 430 / 1440 px: zero overflowing main elements. Corresponding document widths: 360 / 375 / 415 / 1425 px (scrollbar excluded). At 1440 px the screenshots use three columns.
- Public FAQ toggled using Enter, with a visible focus outline. Public mobile and desktop screenshots captured in local `exports/asa83/` (not shipped as duplicate assets).
- OpenAI verified-IP behavior and a separate private-browser UI session remain untested; no search-indexing guarantee is made. No private account data was used to verify quotas.
