import type { DiaryStatus, BrewMethod } from "./diary";

export const TASTE_PROFILE_VERSION = 1 as const;

export const ANCHOR_CAP = 50;
export const CLICK_CAP = 100;
export const SKIP_CAP = 100;
export const SEARCH_CAP = 30;
export const CHAT_SIGNAL_CAP = 50;

export type TasteAnchorSource = "diary" | "chat" | "declared";

export interface TasteAnchor {
  beanId: number;
  status: DiaryStatus;
  flavorNotes: string[];
  source: TasteAnchorSource;
  confidence: number;
  capturedAt: string;
}

export interface FlavorAffinity {
  node: string;
  weight: number;
  evidence: number;
}

export type TimeOfDayPattern = "morning" | "afternoon" | "evening" | "varied";
export type DeviceClass = "mobile" | "tablet" | "desktop";
export type CaffeinePreference = "regular" | "half-caf" | "decaf";
export type DietaryPreference = "oat" | "soy" | "almond" | "no-dairy";
export type RoastPreference = "light" | "medium" | "dark";

export interface TasteProfileMetadata {
  locale?: string;
  timezone?: string;
  timeOfDayPattern?: TimeOfDayPattern;
  deviceClass?: DeviceClass;
  referrer?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  visitCount: number;
}

export interface TasteProfileDeclared {
  name?: string;
  quizCompleted: boolean;
  brewMethods: BrewMethod[];
  budgetPerBag?: { min: number; max: number; currency: string };
  caffeine?: CaffeinePreference;
  dietary?: DietaryPreference[];
  roastPreference?: RoastPreference[];
}

export interface TasteProfileBehavioral {
  anchors: TasteAnchor[];
  flavorAffinities: FlavorAffinity[];
  clicks: { beanId: number; at: string }[];
  skips: { beanId: number; at: string }[];
  searchQueries: { q: string; at: string }[];
  cartAdds: { beanId: number; at: string }[];
}

// TODO(M2/chat): move ExtractedSignal + ChatTurn to src/lib/chat.ts when the
// chat work in docs/CHATBOT_SIGNALS.md § 4 lands. Defined as opaque
// placeholders for M1 so the TasteProfile shape matches § 3 today.
export type ExtractedSignal = unknown;
export type ChatTurn = unknown;

export interface TasteProfileChat {
  lastTurnAt?: string;
  extractedSignals: ExtractedSignal[];
  pendingExtraction: ChatTurn[];
}

export interface TasteProfile {
  version: typeof TASTE_PROFILE_VERSION;
  metadata: TasteProfileMetadata;
  declared: TasteProfileDeclared;
  behavioral: TasteProfileBehavioral;
  chat: TasteProfileChat;
}

export const DEFAULT_TASTE_PROFILE: TasteProfile = {
  version: TASTE_PROFILE_VERSION,
  metadata: {
    visitCount: 0,
  },
  declared: {
    quizCompleted: false,
    brewMethods: [],
  },
  behavioral: {
    anchors: [],
    flavorAffinities: [],
    clicks: [],
    skips: [],
    searchQueries: [],
    cartAdds: [],
  },
  chat: {
    extractedSignals: [],
    pendingExtraction: [],
  },
};
