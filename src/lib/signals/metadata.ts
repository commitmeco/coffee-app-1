"use client";

import { useEffect } from "react";
import type {
  TasteProfile,
  TasteProfileMetadata,
  TimeOfDayPattern,
  DeviceClass,
} from "@/lib/tasteProfile";

function classifyHour(hour: number): TimeOfDayPattern {
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function classifyDevice(width: number): DeviceClass {
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function referrerHost(): string | undefined {
  if (!document.referrer) return undefined;
  try {
    return new URL(document.referrer).hostname || undefined;
  } catch {
    return undefined;
  }
}

export function captureMetadata(prev: TasteProfileMetadata): TasteProfileMetadata {
  const now = new Date();
  const nowIso = now.toISOString();
  const hourPattern = classifyHour(now.getHours());

  return {
    ...prev,
    locale: navigator.language || prev.locale,
    timezone:
      Intl.DateTimeFormat().resolvedOptions().timeZone || prev.timezone,
    timeOfDayPattern:
      prev.timeOfDayPattern && prev.timeOfDayPattern !== hourPattern
        ? "varied"
        : hourPattern,
    deviceClass: classifyDevice(window.innerWidth),
    referrer: prev.referrer ?? referrerHost(),
    firstSeenAt: prev.firstSeenAt ?? nowIso,
    lastSeenAt: nowIso,
    visitCount: (prev.visitCount ?? 0) + 1,
  };
}

export function useCaptureMetadataOnMount(
  hydrated: boolean,
  setProfile: (updater: (prev: TasteProfile) => TasteProfile) => void
) {
  useEffect(() => {
    if (!hydrated) return;
    setProfile((prev) => ({
      ...prev,
      metadata: captureMetadata(prev.metadata),
    }));
    // Capture once per mount (per visit). Re-runs only if hydration flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
}
