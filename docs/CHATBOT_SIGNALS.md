# Marco → Signal Extractor — Chatbot Architecture

> **Status:** Draft for team review — 2026-05-15
> **Phase:** 5 — Personalized Coffee
> **Companion doc:** `docs/TASTE_PROFILE.md` (the system this chatbot feeds)
> **Author:** Emily

This doc covers the chatbot half of the personalization plan. The companion doc, `docs/TASTE_PROFILE.md`, defines the profile object and the surfaces that consume it. This doc defines how Marco evolves from a rule-based decision tree into an LLM-driven assistant that doubles as the fourth signal source.

The thesis: **chat is the highest-bandwidth thing a user does in this app.** A two-sentence reply tells us more than ten clicks. We currently throw all of it away. Phase 5 fixes that.

---

## 1. Where Marco is today

`src/components/BaristaChat.tsx` is a 880-line, rule-based decision tree. It:

- Greets the user, asks for a name, asks what to brew.
- Matches user input against a fixed `DRINK_KEYWORDS` dictionary.
- Renders a recipe / ingredients / shop card for ~10 hard-coded drinks.
- Persists `omc_guest_name` and `omc_last_brew` directly to `localStorage` (not via the `useLocalStorage` hook).

What it doesn't do:

- Understand anything outside the keyword list.
- Talk about the user's beans, diary, or preferences.
- Produce any signal beyond "name" and "last drink picked."
- Use an LLM. It is a regex-driven tree.

It's well-built within those constraints. We are not throwing it away; we are evolving the entry point.

---

## 2. What Marco becomes

A two-mode assistant:

1. **Concierge mode** (preserved) — the current recipe / brew guide flow stays. Users who pick a chip get the same fast, deterministic path.
2. **Conversation mode** (new) — open-ended chat backed by an LLM, grounded in: the bean catalog, the flavor taxonomy, and the user's TasteProfile slice.

Both modes write to the same chat log. **Every assistant turn is followed by an async signal-extraction pass** that translates the turn into structured updates to the TasteProfile. The user never sees the extraction; they just notice the rest of the app gets smarter.

---

## 3. Architecture

```
┌─ User types ─────┐
│                  ▼
│   ChatProvider (new) — manages messages, mode, hydration
│                  │
│                  ├─→ Concierge handler (existing rule tree)
│                  │
│                  └─→ Conversation handler (LLM, streaming)
│                                │
│                                ▼
│              ┌──── Assistant response rendered ────┐
│              │                                     │
│              ▼                                     ▼
│  ┌─ Signal extractor (async) ─┐       User sees reply
│  │ LLM call w/ strict schema  │
│  │ outputs: ExtractedSignal[] │
│  └─────────────┬──────────────┘
│                ▼
│       TasteProfileProvider.applyChatSignals(extracted)
│                │
│                ▼
│       profile.chat.extractedSignals[]
│       profile.behavioral.flavorAffinities  (merged)
│       profile.declared.*  (only if user explicitly stated)
│                │
└────────────────┴──→ Other surfaces re-render with updated profile
```

Three new modules, one provider, one component refactor.

| File | Purpose |
|---|---|
| `src/lib/chat.ts` | Types: `ChatMessage`, `ChatLog`, `ChatMode`. |
| `src/components/ChatProvider.tsx` | Context for the chat log, mirrors `DiaryProvider` shape. localStorage-backed via `useLocalStorage`. |
| `src/lib/chat/conversation.ts` | LLM call for free-form chat. Streams response. |
| `src/lib/signals/chat.ts` | LLM call for signal extraction. Strict JSON schema output. |
| `src/components/BaristaChat.tsx` | Refactor: keep concierge tree, add conversation branch, swap raw `localStorage` calls for the provider. |

---

## 4. Signal schema

What we extract from every chat turn. Defined in `src/lib/chat.ts` and consumed by `src/lib/tasteProfile.ts`.

```ts
// src/lib/chat.ts

export type ExtractedSignal =
  | {
      kind: "flavor-affinity";
      node: string;            // SCA flavor wheel node, e.g. "fruity.berry"
      direction: "positive" | "negative";
      confidence: number;      // 0–0.7 cap on chat-derived signals
      evidence: string;        // verbatim short phrase that triggered it
    }
  | {
      kind: "taste-anchor-mention";
      reference: string;       // free text — "the Yirgacheffe from Sey"
      matchedBeanId?: number;  // null if we can't pin to catalog
      sentiment: "loved" | "tried" | "disliked" | "curious";
      confidence: number;
    }
  | {
      kind: "declared-preference";
      field: "brewMethods" | "budgetPerBag" | "caffeine" | "dietary" | "roastPreference";
      value: unknown;          // shape matches TasteProfile.declared[field]
      confidence: number;      // chat-derived declared signals cap at 0.5 — user must confirm
    }
  | {
      kind: "depth-moment-trigger";
      trigger: "new-equipment" | "expanding-palate" | "asked-deeper-question";
      detail: string;
      confidence: number;
    }
  | {
      kind: "no-signal";
      reason: string;          // for debugging — "chitchat", "menu-pick", etc.
    };
```

**Confidence caps for chat-derived signals:**

- `flavor-affinity` — 0.7 max. A user saying "I love floral coffees" is strong; we still cap below diary "loved" (0.9).
- `taste-anchor-mention` with a matched bean — 0.6.
- `declared-preference` — 0.5. Never override an explicit quiz answer. Surface a soft confirm UI ("did you mean to set decaf as default?") before promoting to 0.8.
- `depth-moment-trigger` — 0.6. Used by the diary prompt inference, not flavor scoring.

Caps exist because chat is conversational, irony exists, and the LLM will misread tone. Diary entries and quiz answers are the user committing on the record; chat is them thinking aloud.

---

## 5. The signal-extraction prompt

The extraction call has one job: turn a chat turn into structured signals. It is deliberately small, structured, and easy to eval.

**Inputs sent to the LLM** (kept minimal — see §6):

```
- The most recent user message (string)
- The assistant's response (string)
- A 5-item slice of the user's most-recent anchors (so the LLM can match references like "that Yirgacheffe I tried")
- The full flavor taxonomy (cached client-side)
```

**Output:** JSON array of `ExtractedSignal`, validated against the schema above. Anything that doesn't parse is dropped and logged.

**Prompt sketch** (full version lives in `src/lib/signals/chat.ts` once written):

> You are a signal extractor for a coffee app. Read the conversation turn below and output a JSON array of structured signals about the user's coffee preferences. Use only the signal kinds defined in the schema. Be conservative: if a signal isn't clearly stated or strongly implied, return `{ "kind": "no-signal", "reason": "..." }`. Never invent preferences. Map flavor mentions to the closest node in the provided taxonomy.

The prompt is iterated by the team via the `copywriter` and `ux-researcher` skills. Versioned in the file, not in this doc.

### Eval set

Before this ships in M3, we hand-write ~30 chat turns with expected signal outputs, store them in `src/lib/signals/__tests__/chatFixtures.ts`, and run them as a unit test. Two reasons:

1. Catch regressions on prompt edits.
2. Calibrate the confidence caps before we trust the LLM in production.

This is owed by whoever picks up the M3 chat-signals ticket.

---

## 6. Privacy posture for chat

Chat content is the most sensitive thing in the profile. The rules:

- **Logs live on device only.** localStorage, `coffee-chat-log` key, capped at 50 turns. Older turns are dropped, not exported, not sent anywhere.
- **Only the current turn is sent to the LLM** for extraction. Not the full history. The 5-anchor slice is for matching references like "that Kenyan I tried", nothing more.
- **The conversation-mode LLM** gets a short rolling context (last 6 turns) for coherence, plus the same minimal profile slice. Documented in `src/lib/chat/conversation.ts`.
- **User-facing transparency.** The `/profile/debug` page from `TASTE_PROFILE.md` M1 shows the chat-derived signals separately, with their source turn quoted. The user can see exactly what Marco "heard."
- **Clear chat button** in the Marco UI clears both the log and any chat-derived signals from the profile. (The non-chat profile parts persist.)
- **No chat content gets surfaced in other UI** as quoted text. Signals are the abstraction; raw chat stays in chat.

When M4 backend ships, the chat log decision gets revisited: do we sync it server-side? Probably not by default — too much PII per character. Defer.

---

## 7. UX changes to Marco

Small, deliberate. The current concierge flow is good; we don't break it.

1. **New mode toggle (implicit).** Marco's first message stays "what can I brew for you?" If the user picks a chip → concierge tree. If they type free-form → conversation handler.
2. **Subtle "I'm learning" indicator.** After a turn produces signals, show a small inline chip on the assistant message: "I noted that ☕." Click → opens `/profile/debug` to show what was extracted. This is the transparency contract.
3. **Profile-grounded openings for returning users.** Replace today's `"Last time you were in the mood for a ${lastDrink}"` with profile-aware copy from `inferChatGreeting(profile)`. Example: a user with 12 diary entries gets "Twelve beans in — want me to find your next one?" instead of "what'll it be?"
4. **No personality change.** Marco is still Marco. The `copywriter` skill owns voice consistency; the LLM prompt enforces it.

Visuals stay; the chat surface itself doesn't redesign. Hassan can propose changes via `prototypes/` per workflow.

---

## 8. Implementation steps (handoff-ready for Claude Code)

These are the discrete branches a Claude Code session can take, in order. Each is a single small PR per `WORKFLOW.md`.

### Step 1 — `emily/chat-provider` (M2, 1–2 days)

- Add `src/lib/chat.ts` with `ChatMessage`, `ChatLog`, `ChatMode`, `ExtractedSignal` types.
- Add `src/components/ChatProvider.tsx` mirroring `DiaryProvider`.
- Wire into `layout.tsx` next to `DiaryProvider` and the new `TasteProfileProvider`.
- Refactor `BaristaChat.tsx` to read/write through the provider instead of raw `localStorage`. No behavior change yet.

### Step 2 — `emily/chat-conversation-mode` (M2, 2–3 days)

- Add `src/lib/chat/conversation.ts` — LLM call, streaming response, 6-turn rolling context, profile slice.
- Update `BaristaChat.tsx`: if free-form input doesn't match a drink keyword, route to conversation handler instead of the current "Hmm, I'm not sure I know that one" fallback.
- Marco voice and personality codified in `src/lib/chat/marcoPrompt.ts`, reviewed via `copywriter` skill.
- Eval: 10 hand-written conversations the team agrees feel "like Marco" before merge.

### Step 3 — `emily/chat-signal-extraction` (M3, 2–3 days)

- Add `src/lib/signals/chat.ts` with the extraction prompt + JSON schema validator.
- Add fixture-based unit tests in `src/lib/signals/__tests__/chatFixtures.ts` (~30 cases).
- After each assistant turn, fire the extraction async, write results into `TasteProfileProvider.applyChatSignals`.
- Add the "I noted that ☕" inline chip on assistant messages when extraction returned non-empty signals.

### Step 4 — `emily/chat-debug-panel` (M3, 1 day)

- Extend `/profile/debug` to surface chat-derived signals separately from behavioral/declared, with the source turn quoted.
- Add the "clear chat" button.

### Step 5 — `emily/chat-grounded-greetings` (M3 follow-up, 1 day)

- Add `inferChatGreeting(profile)` in `src/lib/inference/chatGreeting.ts`.
- Wire into Marco's first-open flow.

Branch names match `WORKFLOW.md` § 1. Each step opens a draft PR early. None of these should live longer than the 7-day branch limit.

---

## 9. Risks and how we handle them

| Risk | Mitigation |
|---|---|
| LLM extraction hallucinates preferences | Strict JSON schema, confidence caps, eval set, transparency UI |
| Chat log on localStorage hits 5 MB ceiling | Cap at 50 turns, evict oldest, document in `useLocalStorage` |
| Latency on extraction blocks the UI | Extraction is fully async, fire-and-forget, never on the chat render path |
| Marco's voice drifts under LLM control | `copywriter` skill reviews prompt + eval set; concierge mode preserves deterministic copy |
| User says "I hate fruity coffees" sarcastically | Confidence caps mean one signal can't flip an affinity; the running sum of evidence buffers against single-turn weirdness |
| LLM cost on every turn | Extraction is small-context (1 turn + 5 anchors), small-output (JSON schema). Conversation mode uses a smaller/cheaper model than the data-analysis pipelines. Track p50/p99 cost in M3 instrumentation. |
| Privacy regression | Privacy posture (§6) is enforced in code: the extraction call has its own helper that takes only the documented slice; lint or unit test prevents passing the full profile blob. |

---

## 10. Open questions for the team

1. **Which LLM and at what cost?** Recommendation: a small, fast model for both conversation and extraction. Decide in M3 kickoff after a brief bench.
2. **Concierge ↔ conversation routing — implicit or explicit?** Recommended implicit (chip = concierge, free text = conversation). Alternative: a visible mode toggle. Defer to design.
3. **Should chat-derived signals decay faster than other behavioral signals?** Default in `TASTE_PROFILE.md` is a 90-day half-life. Chat may need 60. Decide post-eval-set.
4. **When does Marco proactively message?** Today it only speaks on open. Phase 5's "depth moments" idea (`PHASE_5_VISION.md` § Personalization, concretely) implies behavior-triggered prompts. Define in M3 if we keep that scope.
5. **Should the recipe library stay hard-coded or move into a content file?** Tangential to personalization but the file is 880 lines. Recommendation: extract `RECIPES` to `src/data/recipes.json` in step 1 as a small cleanup.

---

## 11. Out of scope

Not in this plan:

- Multi-language Marco (deferred until we have non-English-speaking users in research).
- Voice input.
- Server-side chat persistence — deferred to M4 along with the rest of the backend.
- Marco talking to multiple users at once / shared chats. Per `PHASE_5_VISION.md`, social is a sunset candidate.

---

*Drafted by Emily 2026-05-15. Pairs with `docs/TASTE_PROFILE.md`. Next revision after the first chat-signals PR lands.*
