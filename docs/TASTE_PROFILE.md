# Taste Profile — Personalization Architecture

> **Status:** Draft for team review — 2026-05-15
> **Phase:** 5 — Personalized Coffee
> **Companion doc:** `docs/CHATBOT_SIGNALS.md` (Marco-evolved chat as a signal source)
> **Author:** Emily

This doc is the contract for the personalization system promised in `docs/PHASE_5_VISION.md`. It defines the data model, the signal pipeline, and how every personalizable surface plugs in. The chatbot signal layer is split into its own doc.

This is a planning doc, not a spec. It exists so the next set of PRs land against a shared architecture instead of N parallel guesses.

---

## 1. The picture

```
┌─ SIGNALS ─────────┐    ┌─ TASTE PROFILE ─┐    ┌─ SURFACES ────────┐
│ Metadata          │    │                 │    │ Homepage hero     │
│ Declared          │ →  │  TasteProfile   │ →  │ Bean cards        │
│ Behavioral        │    │  object         │    │ Bean detail       │
│ Chat (LLM-derived)│    │  + Inference    │    │ Diary prompts     │
└───────────────────┘    └─────────────────┘    │ Empty states      │
                                                └───────────────────┘
```

The same code path renders every screen. **Different inputs to inference = different lived experience.** The system never branches at the page level on "is this user personalized." It branches inside `inferSurfaceContext(profile, surface)`.

There are four signal streams. Three are in the original diagram (metadata, declared, behavioral). The fourth — chat-derived signals — is specified in `CHATBOT_SIGNALS.md` and writes to the same TasteProfile object.

---

## 2. Signals — what we collect

| Stream | Examples | When captured | Privacy posture |
|---|---|---|---|
| **Metadata** | locale, timezone, time-of-day, device class, referrer, language | First load, no consent prompt — these are passive HTTP signals | Coarse only. Never store IP. City-level location at most. |
| **Declared** | quiz answers, brew equipment, budget, caffeine tolerance, diet (oat, decaf) | Quiz flow + `/profile/settings` | User-visible and editable. |
| **Behavioral** | diary entries (status, notes, rating, brew method), bean clicks, skips, time-on-detail, search queries, filters used, cart adds | Continuously, in-app | Stored on device. Surfaced back to the user in a "what we've learned" panel. |
| **Chat (LLM-derived)** | structured signals extracted from Marco transcripts — taste anchors, mood, equipment mentions, depth-moment triggers | After each chat turn, async | See `CHATBOT_SIGNALS.md` §4. |

### What we explicitly do not collect (Phase 5)

No IP, no precise geolocation, no fingerprinting, no third-party analytics events. No social/payment data (deferred to M4 when real auth lands).

---

## 3. The TasteProfile object

One blob, versioned, on the user's device for v1. Lives at `localStorage["coffee-taste-profile"]` and is wrapped by a `TasteProfileProvider` that mirrors the `DiaryProvider` pattern exactly.

**Source file:** `src/lib/tasteProfile.ts` (new — referenced as "to be written" in `PHASE_5_VISION.md`).

```ts
// src/lib/tasteProfile.ts

export type TasteAnchor = {
  // A concrete reference point — "you liked this, it tasted like X"
  beanId: number;
  status: DiaryStatus;     // reuse from diary.ts
  flavorNotes: string[];   // from flavor_taxonomy.json
  source: "diary" | "chat" | "declared";
  confidence: number;      // 0–1, see §5
  capturedAt: string;      // ISO date
};

export type FlavorAffinity = {
  // SCA flavor wheel node → weight in [-1, 1]
  // -1 = strongly disliked, 0 = unknown, 1 = strongly liked
  node: string;            // e.g. "floral.jasmine", "fruity.citrus.lemon"
  weight: number;
  evidence: number;        // count of supporting signals; for tie-breaking
};

export type TasteProfile = {
  version: 1;

  // ── Stream 1: Metadata ─────────────────────────────────────────────
  metadata: {
    locale?: string;       // e.g. "en-US"
    timezone?: string;
    timeOfDayPattern?: "morning" | "afternoon" | "evening" | "varied";
    deviceClass?: "mobile" | "tablet" | "desktop";
    referrer?: string;     // host only, no path
    firstSeenAt: string;
    lastSeenAt: string;
    visitCount: number;
  };

  // ── Stream 2: Declared ─────────────────────────────────────────────
  declared: {
    name?: string;         // from Marco onboarding or quiz
    quizCompleted: boolean;
    brewMethods: BrewMethod[];        // reuse from diary.ts
    budgetPerBag?: { min: number; max: number; currency: string };
    caffeine?: "regular" | "half-caf" | "decaf";
    dietary?: ("oat" | "soy" | "almond" | "no-dairy")[];
    roastPreference?: ("light" | "medium" | "dark")[];
  };

  // ── Stream 3: Behavioral ───────────────────────────────────────────
  behavioral: {
    anchors: TasteAnchor[];           // append-only, capped at 50, evict oldest
    flavorAffinities: FlavorAffinity[];
    clicks: { beanId: number; at: string }[];      // capped at 100
    skips: { beanId: number; at: string }[];       // capped at 100
    searchQueries: { q: string; at: string }[];    // capped at 30
    cartAdds: { beanId: number; at: string }[];
  };

  // ── Stream 4: Chat-derived ─────────────────────────────────────────
  // Populated by the chat signal extractor — see CHATBOT_SIGNALS.md
  chat: {
    lastTurnAt?: string;
    extractedSignals: ExtractedSignal[];           // capped at 50
    pendingExtraction: ChatTurn[];                 // queue
  };
};
```

Why one blob: profile reads happen on every page render. JSON.parse of a single localStorage key is fast and atomic; spreading across keys creates consistency bugs the moment two surfaces write at once. Caps prevent unbounded growth on the long-running user. Eviction is oldest-first.

---

## 4. The pipeline

```
collect → write to TasteProfile → infer → render
```

Three layers, each isolated.

### 4.1 Collect

Each signal source is a thin module under `src/lib/signals/`:

- `src/lib/signals/metadata.ts` — runs once on mount via a tiny client component in `layout.tsx`, writes the `metadata` slice.
- `src/lib/signals/behavioral.ts` — exported helpers (`recordClick`, `recordSkip`, `recordSearch`) called from existing components. No new event bus; just call-sites.
- `src/lib/signals/declared.ts` — wraps the quiz + settings page form submissions.
- `src/lib/signals/chat.ts` — defined in `CHATBOT_SIGNALS.md`. Same shape as the others: it writes to the profile.

The diary already writes to its own provider; we add a one-line hook that translates a `DiaryEntry` change into a `TasteAnchor` write on the profile. This keeps the diary the source of truth for the diary, while the profile mirrors the parts personalization needs.

### 4.2 Infer

The inference layer is pure functions in `src/lib/inference/`. **Pure**, deterministic, testable. They never mutate the profile.

```ts
// src/lib/inference/index.ts

export type SurfaceContext = {
  surface: "homepage-hero" | "bean-card" | "bean-detail" | "diary-prompt" | "empty-state";
  copy?: string;                  // pre-generated, surface-specific
  featuredBeans?: number[];       // bean IDs, ranked
  whyThis?: string;               // "because you loved the Kenyan AA"
  flavorTranslations?: Record<string, string>; // raw note → user-grounded analogy
  cta?: { label: string; href: string };
};

export function inferSurfaceContext(
  profile: TasteProfile,
  surface: SurfaceContext["surface"],
  args?: { beanId?: number }
): SurfaceContext;
```

Each surface has one inference function (e.g. `inferHomepageHero`, `inferWhyThisForYou`). They take the profile, return the context. Page components call them and render the result. **No "personalization mode" branching at the page level.**

For v1 the inference functions are rule-based and explainable. Examples:

- `inferHomepageHero` — returns different copy + featured beans for: first visit / quiz done / 5+ diary entries / 20+ diary entries. Falls through to a sensible default.
- `inferWhyThisForYou(profile, beanId)` — joins the bean's flavor notes against `flavorAffinities` and the closest taste anchor. Generates "because you loved the Yirgacheffe from Counter Culture" via a small template library.
- `inferFlavorTranslations(profile, bean)` — for each bean flavor note, picks the user's closest tasted analog from anchors. Falls back to the generic SCA descriptor.

Where rule-based inference can't carry the explanation (e.g., generating natural-sounding "why this for you" sentences across many edge cases), we call an LLM with the profile snippet + bean as input and a strict output schema. This is the same LLM the chatbot uses; see `CHATBOT_SIGNALS.md` §5 for cost/latency posture.

### 4.3 Render

Components call `inferSurfaceContext(...)` in a client component, render its output. No new component types — existing bean cards, hero, detail pages just consume `SurfaceContext` props. The diagram's claim — "same code path, same component, different inputs to inference = different lived experience" — is enforced by this layering.

---

## 5. Confidence and decay

A signal collected once shouldn't dominate forever. Two simple rules:

1. **Confidence** lives on every signal (`0–1`). Diary "loved" = `0.9`, chat extraction = bounded by the LLM's extraction confidence (capped at `0.7`), single click = `0.1`. Declared answers in the quiz = `0.8`.
2. **Decay** applies a half-life of 90 days to behavioral and chat signals (declared signals don't decay — until the user changes them). The decay is applied at read time in `inference/`, not at write time, so we never need a background job.

`FlavorAffinity.weight` is the running sum of signed, confidence-weighted, decayed signals, clamped to `[-1, 1]`. Pure function. Trivially unit-testable.

---

## 6. Privacy posture

For v1 (localStorage, no backend):

- All data stays on device. No network calls send the profile anywhere.
- LLM calls (inference + chat) send only the minimum profile slice needed for that call, never the full blob. The chat signal extractor sends the most recent chat turn plus a small anchors slice, nothing else. See `CHATBOT_SIGNALS.md` §6 for the exact payload.
- A `/profile/debug` page (M1 deliverable) lets the user see their full profile and clear it. A "reset taste profile" button is non-negotiable for v1.
- Before any metadata feature ships, we update `/legal/privacy` to enumerate what we collect. Tracked as a blocker on M1 completion.

When M4 introduces a real backend, this doc gets a v2 that addresses server-side storage, cross-device sync, and explicit consent flows.

---

## 7. Surfaces — Phase 5 binding

For each personalizable surface, who reads what and where the work lands.

| Surface | Inference function | Inputs used | Component touched | Milestone |
|---|---|---|---|---|
| Homepage hero | `inferHomepageHero(profile)` | metadata.visitCount, declared.quizCompleted, behavioral.anchors count | `src/app/page.tsx` (hero block) | M2 |
| Bean card "why this" chip | `inferWhyThisForYou(profile, beanId)` | flavorAffinities, anchors, declared.roastPreference | `src/components/BeanCard.tsx` | M2 |
| Bean detail flavor translation | `inferFlavorTranslations(profile, bean)` | anchors with flavorNotes | `src/app/beans/[id]/page.tsx` | M2 |
| Diary depth prompt | `inferDiaryPrompt(profile)` | anchors over time, declared.brewMethods, chat signals | `src/app/diary/page.tsx` (new prompt slot) | M3 |
| Empty states | `inferEmptyState(profile, context)` | last activity, anchors | search results, filtered lists | M3 |

Surfaces ship one at a time. Each PR is small and self-contained per `WORKFLOW.md`.

---

## 8. Milestones (slots into PHASE_5_VISION.md)

### M1 — Profile foundation (2 weeks, in flight)

- [ ] `src/lib/tasteProfile.ts` — types, default value, schema version
- [ ] `src/components/TasteProfileProvider.tsx` — context + localStorage, mirrors `DiaryProvider`
- [ ] Wire provider into `src/app/layout.tsx` next to `DiaryProvider`
- [ ] `src/lib/signals/metadata.ts` — passive metadata capture
- [ ] `src/lib/signals/behavioral.ts` — `recordClick`, `recordSkip`, `recordSearch` helpers
- [ ] Bridge: diary entries auto-populate `behavioral.anchors`
- [ ] `/profile/debug` page — read-only view of the live profile + "reset" button
- [ ] `/legal/privacy` updated with what metadata gets captured

**Acceptance:** team can open `/profile/debug`, see their profile mutate as they browse, and reset it.

### M2 — Three surfaces personalized (3 weeks)

- [ ] `src/lib/inference/homepageHero.ts` + integration into homepage
- [ ] `src/lib/inference/whyThisForYou.ts` + chip on bean cards
- [ ] `src/lib/inference/flavorTranslations.ts` + bean detail integration
- [ ] Copy reviewed via the `copywriter` skill (all three surfaces)
- [ ] Visual review via `designer` and `ux-researcher` skills

**Acceptance:** three surfaces visibly change for a profile with diary entries vs. a fresh profile.

### M3 — Recommend with teeth + chat signals live (3 weeks)

- [ ] Diary depth prompts (`inferDiaryPrompt`) — runs on behavior, not cron
- [ ] Empty-state inference across search + filtered catalog
- [ ] Marco's chat signal extractor live and writing to profile (see `CHATBOT_SIGNALS.md` M3)
- [ ] Instrumentation: profile-driven surfaces are A/B-flaggable so we can compare personalized vs. baseline once we have users

**Acceptance:** a user who chats with Marco about preferring fruity coffees and then visits the homepage sees that surface back.

### M4 — Account + persistence (deferred, scope unchanged from PHASE_5_VISION.md)

Real auth, Supabase, server-side profile, cross-device sync. Pre-condition: M2 surfaces have shipped and the profile shape is stable.

---

## 9. Open questions for the team

1. **Inference: rules vs. LLM by default?** Recommendation: rules for v1, LLM for "why this" copy generation only. Cost and latency stay bounded, behavior stays explainable.
2. **What's the smallest profile slice we send to the LLM?** Worth nailing down before M3 because the chat signal extractor exacerbates this.
3. **Eviction policy on anchors / clicks.** Oldest-first feels right but "loved" anchors should probably never evict. Confirm in M1 PR review.
4. **`/profile/debug` — internal only or shipped?** Reframed as `/profile/you` ("here's what we've learned") could become an actual personalization surface. Defer to design.
5. **Privacy copy.** Who writes the public-facing version? `copywriter` skill + Emily.

---

## 10. What this doc is not

It is not a UI spec — there are no mockups here. Each surface gets its own short spec when its M2/M3 PR is opened, alongside the Hassan-led decoder framing if we adopt it.

It is not the chatbot architecture. That's `CHATBOT_SIGNALS.md`. The contract between them is the `chat` slice on the TasteProfile and the `ExtractedSignal` type — defined in the chatbot doc and consumed here.

---

*Drafted by Emily 2026-05-15. Next revision after the M1 PR lands.*
