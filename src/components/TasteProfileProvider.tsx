"use client";

import { createContext, useContext, useCallback } from "react";
import { useLocalStorage } from "@/lib/useLocalStorage";
import {
  DEFAULT_TASTE_PROFILE,
  type TasteProfile,
} from "@/lib/tasteProfile";
import { useCaptureMetadataOnMount } from "@/lib/signals/metadata";
import {
  recordClick as recordClickReducer,
  recordSearch as recordSearchReducer,
  recordSkip as recordSkipReducer,
} from "@/lib/signals/behavioral";

interface TasteProfileContextValue {
  profile: TasteProfile;
  hydrated: boolean;
  setProfile: (updater: (prev: TasteProfile) => TasteProfile) => void;
  resetProfile: () => void;
  recordClick: (beanId: number) => void;
  recordSkip: (beanId: number) => void;
  recordSearch: (q: string) => void;
}

const TasteProfileContext = createContext<TasteProfileContextValue | null>(null);

export function TasteProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setStoredProfile, hydrated] = useLocalStorage<TasteProfile>(
    "coffee-taste-profile",
    DEFAULT_TASTE_PROFILE
  );

  const setProfile = useCallback(
    (updater: (prev: TasteProfile) => TasteProfile) => {
      setStoredProfile((prev) => updater(prev));
    },
    [setStoredProfile]
  );

  const resetProfile = useCallback(() => {
    setStoredProfile(DEFAULT_TASTE_PROFILE);
  }, [setStoredProfile]);

  const recordClick = useCallback(
    (beanId: number) => setProfile((prev) => recordClickReducer(prev, beanId)),
    [setProfile]
  );

  const recordSkip = useCallback(
    (beanId: number) => setProfile((prev) => recordSkipReducer(prev, beanId)),
    [setProfile]
  );

  const recordSearch = useCallback(
    (q: string) => setProfile((prev) => recordSearchReducer(prev, q)),
    [setProfile]
  );

  useCaptureMetadataOnMount(hydrated, setProfile);

  return (
    <TasteProfileContext.Provider
      value={{
        profile,
        hydrated,
        setProfile,
        resetProfile,
        recordClick,
        recordSkip,
        recordSearch,
      }}
    >
      {children}
    </TasteProfileContext.Provider>
  );
}

export function useTasteProfile(): TasteProfileContextValue {
  const ctx = useContext(TasteProfileContext);
  if (!ctx) {
    throw new Error("useTasteProfile must be used within a TasteProfileProvider");
  }
  return ctx;
}
