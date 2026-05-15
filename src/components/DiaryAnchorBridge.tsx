"use client";

import { useEffect } from "react";
import { useDiary } from "@/components/DiaryProvider";
import { useTasteProfile } from "@/components/TasteProfileProvider";
import { syncDiaryAnchors } from "@/lib/signals/behavioral";

export default function DiaryAnchorBridge() {
  const { entries, hydrated: diaryHydrated } = useDiary();
  const { hydrated: profileHydrated, setProfile } = useTasteProfile();

  useEffect(() => {
    if (!diaryHydrated || !profileHydrated) return;
    setProfile((prev) => syncDiaryAnchors(prev, entries));
  }, [entries, diaryHydrated, profileHydrated, setProfile]);

  return null;
}
