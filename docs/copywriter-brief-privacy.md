# Copywriter brief — `/legal/privacy` update for M1

> **Status:** Open — blocker on closing M1 of Phase 5 per `docs/TASTE_PROFILE.md` § 6
> **Owner:** `copywriter` skill (route the next pass through it)
> **Created:** 2026-05-15

---

## Context

M1 of the Phase 5 personalization rollout (see `docs/TASTE_PROFILE.md` § 8) introduces passive metadata capture into `localStorage` on first page load. Per § 6 of that doc, the team committed: **before any metadata feature ships, we update `/legal/privacy` to enumerate what we collect.** No route exists at `/legal/privacy` today — the copywriter pass owns creating it.

This brief lists exactly what the M1 PR (`emily/taste-profile-foundation`) captures and what it explicitly does not, so the privacy page can be honest and specific without re-reading the code.

## What M1 captures (on-device, in `localStorage["coffee-taste-profile"]`)

| Field | Source | Example |
|---|---|---|
| `locale` | `navigator.language` | `"en-US"` |
| `timezone` | `Intl.DateTimeFormat().resolvedOptions().timeZone` | `"America/Los_Angeles"` |
| `timeOfDayPattern` | Hour-of-day bucket of visits (morning / afternoon / evening / varied) | `"morning"` |
| `deviceClass` | Viewport width bucket (mobile / tablet / desktop) | `"desktop"` |
| `referrer` | Hostname only of `document.referrer`, path stripped | `"google.com"` |
| `firstSeenAt`, `lastSeenAt` | ISO timestamps from the user's device clock | `"2026-05-15T10:21:00.000Z"` |
| `visitCount` | Integer, incremented per mount | `7` |
| Behavioral signals | Diary entries (mirrored as taste anchors), bean clicks, skips, search queries | See `src/lib/tasteProfile.ts` |

All of the above lives on the user's device only. No network calls send the profile anywhere in M1.

## What we explicitly do NOT capture (per `docs/TASTE_PROFILE.md` § 2)

- IP address
- Precise geolocation (no Geolocation API, no city-level lookup either in M1)
- Browser fingerprinting (no canvas hash, no font enumeration, no UA hash)
- Third-party analytics (no Google Analytics, no Segment, no PostHog, no Mixpanel)
- Social or payment data (deferred to M4 with real auth + consent flow)
- Chat content (no chat is captured in M1; that lands in M2 per `docs/CHATBOT_SIGNALS.md` and gets its own privacy update)

## What the copy needs to do

1. Cover the table above in plain language a non-technical user would read.
2. Make the on-device-only posture obvious — there's no server, no sharing, no third-party.
3. Point the user at `/profile/debug` as the place to see and reset everything we've stored.
4. Set expectations honestly for what changes in future phases (real auth + server-side storage = a fresh privacy update with explicit consent, not a quiet expansion).
5. Match the existing site voice (warm, plainspoken, no legalese-by-default). Run the `copywriter` skill against the draft to lock voice.

## Surfaces to create

- New route: `src/app/legal/privacy/page.tsx`
- Link the route from the footer (`src/components/Footer.tsx`) — the copywriter PR is the right place to wire it.
- Optionally: a small "what we know about you" link from `/profile/debug` once it's user-facing (deferred — debug page is internal-only for M1 per `docs/TASTE_PROFILE.md` § 9 Q4).

## Hand-off

This brief is closed by:

- The copy draft landing on a `copy/legal-privacy` (or similar) branch
- A PR that creates the page, wires the footer link, and references this brief in its description
- Marking the M1 milestone box for "`/legal/privacy` updated with what metadata gets captured" (`docs/TASTE_PROFILE.md` § 8 M1)
