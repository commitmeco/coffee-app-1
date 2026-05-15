import type { DiaryMap, DiaryStatus } from "@/lib/diary";
import {
  ANCHOR_CAP,
  CLICK_CAP,
  SEARCH_CAP,
  SKIP_CAP,
  type TasteAnchor,
  type TasteProfile,
} from "@/lib/tasteProfile";

function append<T>(list: T[], item: T, cap: number): T[] {
  const next = [...list, item];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

export function recordClick(profile: TasteProfile, beanId: number): TasteProfile {
  return {
    ...profile,
    behavioral: {
      ...profile.behavioral,
      clicks: append(
        profile.behavioral.clicks,
        { beanId, at: new Date().toISOString() },
        CLICK_CAP
      ),
    },
  };
}

export function recordSkip(profile: TasteProfile, beanId: number): TasteProfile {
  return {
    ...profile,
    behavioral: {
      ...profile.behavioral,
      skips: append(
        profile.behavioral.skips,
        { beanId, at: new Date().toISOString() },
        SKIP_CAP
      ),
    },
  };
}

export function recordSearch(profile: TasteProfile, q: string): TasteProfile {
  const trimmed = q.trim();
  if (!trimmed) return profile;
  return {
    ...profile,
    behavioral: {
      ...profile.behavioral,
      searchQueries: append(
        profile.behavioral.searchQueries,
        { q: trimmed, at: new Date().toISOString() },
        SEARCH_CAP
      ),
    },
  };
}

// Placeholder confidence per diary status — § 5 of TASTE_PROFILE.md commits to
// 0.9 for "loved" and lower for other entry types. Real decay math lands in M2.
const DIARY_CONFIDENCE: Record<DiaryStatus, number> = {
  loved: 0.9,
  tried: 0.6,
  "want-to-try": 0.3,
};

function diaryAnchorKey(a: { beanId: number; status: DiaryStatus; capturedAt: string }) {
  return `${a.beanId}:${a.status}:${a.capturedAt}`;
}

export function syncDiaryAnchors(
  profile: TasteProfile,
  entries: DiaryMap
): TasteProfile {
  const fromDiary: TasteAnchor[] = Object.values(entries).map((entry) => ({
    beanId: entry.beanId,
    status: entry.status,
    flavorNotes: [],
    source: "diary",
    confidence: DIARY_CONFIDENCE[entry.status],
    capturedAt: entry.date,
  }));

  const existingDiary = profile.behavioral.anchors.filter((a) => a.source === "diary");
  const existingKeys = existingDiary.map(diaryAnchorKey).sort().join("|");
  const nextKeys = fromDiary.map(diaryAnchorKey).sort().join("|");
  // Diary entries change reference on every notes keystroke; skip the write
  // when no anchor-relevant field actually moved.
  if (existingKeys === nextKeys) return profile;

  const nonDiary = profile.behavioral.anchors.filter((a) => a.source !== "diary");
  const merged = [...nonDiary, ...fromDiary];
  const anchors =
    merged.length > ANCHOR_CAP ? merged.slice(merged.length - ANCHOR_CAP) : merged;

  return {
    ...profile,
    behavioral: { ...profile.behavioral, anchors },
  };
}
