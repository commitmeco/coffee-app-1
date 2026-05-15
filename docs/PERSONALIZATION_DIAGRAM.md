# What we mean by "personalized experience"

> A visual companion to `docs/PHASE_5_VISION.md` — for today's kickoff (2026-05-06).

When we say *the AI gives you a personalized experience*, we mean this: three streams of signal feed a Taste Profile, the profile is read by an inference layer, and that layer bends every surface in the app around the specific user.

---

## The model

```mermaid
flowchart LR
    subgraph INPUTS["1 — Signals (inputs we collect)"]
        direction TB
        M["<b>Metadata</b><br/>location · device · time<br/>language · referrer<br/>(eventually: social / payment)"]
        D["<b>Declared</b><br/>quiz answers · equipment<br/>budget · diet · caffeine<br/>(things the user tells us)"]
        B["<b>Behavioral</b><br/>diary entries · clicks · skips<br/>ratings · search · cart · time-on-page<br/>(things the user does)"]
    end

    subgraph BRAIN["2 — Taste Profile (the AI layer)"]
        direction TB
        TP["<b>TasteProfile object</b><br/>continuously updated<br/>blends all 3 signal streams"]
        INF["<b>Inference</b><br/>maps profile → context for each surface<br/>'why this' reasoning attached"]
        TP --> INF
    end

    subgraph OUTPUTS["3 — Surfaces (what the user sees)"]
        direction TB
        H["<b>Homepage hero</b><br/>copy + featured beans<br/>tuned to who's looking"]
        C["<b>Bean cards</b><br/>'why this for you' chip<br/>on every recommendation"]
        DT["<b>Bean detail</b><br/>flavor notes translated<br/>via their taste anchors"]
        DI["<b>Diary prompts</b><br/>depth moments fire on<br/>behavior, not a calendar"]
        E["<b>Empty states</b><br/>useful next step<br/>not generic 'no results'"]
    end

    M --> TP
    D --> TP
    B --> TP

    INF --> H
    INF --> C
    INF --> DT
    INF --> DI
    INF --> E

    classDef inputs fill:#FFF8F0,stroke:#C4813D,stroke-width:2px,color:#2C1810
    classDef brain fill:#E8B960,stroke:#6B3A2A,stroke-width:2px,color:#2C1810
    classDef outputs fill:#D4E5D2,stroke:#5C8A56,stroke-width:2px,color:#2C1810
    class M,D,B inputs
    class TP,INF brain
    class H,C,DT,DI,E outputs
```

---

## The same screen, two different users

To make it concrete: here is the **homepage hero** under personalization, for two different people opening the app at the same moment.

```mermaid
flowchart TB
    subgraph A["Noor — returning user, 14 beans logged, mostly washed Ethiopians"]
        direction TB
        AS["<b>Signals</b><br/>metadata: Brooklyn, evening, mobile<br/>declared: pour-over, $20/bag, light roast<br/>behavioral: loved 3 Yirgacheffes, skipped naturals"]
        AH["<b>Hero shows</b><br/>'A washed Sidamo just landed at Sey —<br/>shares the jasmine note you loved in March.'<br/>1 featured bean · buy CTA"]
        AS --> AH
    end

    subgraph B["Mika — first visit, no account, came from a TikTok"]
        direction TB
        BS["<b>Signals</b><br/>metadata: Chicago, mid-morning, desktop<br/>declared: nothing yet<br/>behavioral: nothing yet"]
        BH["<b>Hero shows</b><br/>'Most grocery-store coffee was roasted<br/>3 months ago. We check that for you.'<br/>3-tap taste setup · no buy CTA"]
        BS --> BH
    end

    classDef noor fill:#FFF8F0,stroke:#C4813D,stroke-width:2px,color:#2C1810
    classDef mika fill:#E8E4DC,stroke:#6B3A2A,stroke-width:2px,color:#2C1810
    class AS,AH noor
    class BS,BH mika
```

**Same code path, same component.** Different inputs to the inference layer = different copy, different featured content, different CTA. That's what we mean.

---

## What this is NOT

- It is **not** "Hi {firstName}!" decoration. Personalization changes *what is shown*, not just the wrapping around it.
- It is **not** a one-time quiz result frozen in time. The profile updates with every diary entry, every click, every rating.
- It is **not** dark patterns. No fake scarcity, no manipulative urgency. The "why this" reasoning is shown openly and is honest.
- It is **not** building new top-level surfaces. We personalize what exists.

---

## What we need to build (M1 → M3)

Mapping the diagram to the milestones in `PHASE_5_VISION.md`:

| Diagram piece | Milestone |
|---|---|
| TasteProfile object + provider | **M1** — Profile foundation |
| First inference rules + 3 personalized surfaces | **M2** — Personalize three surfaces |
| Recommendation engine reading the profile, "why this" everywhere | **M3** — Recommend with teeth |
| Server-side profile, real auth, metadata enrichment | **M4** — Account + persistence |

---

*Diagrams are Mermaid — they render natively in GitHub, Notion, VS Code, and most markdown viewers. To export as an image for slides: paste into [mermaid.live](https://mermaid.live) and download SVG/PNG.*
