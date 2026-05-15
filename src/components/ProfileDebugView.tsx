"use client";

import { useTasteProfile } from "@/components/TasteProfileProvider";

export default function ProfileDebugView() {
  const { profile, hydrated, resetProfile } = useTasteProfile();

  if (!hydrated) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 bg-cream-dark rounded animate-pulse" />
        <div className="h-96 bg-cream-dark rounded animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-roast-light">
          Internal · M1 acceptance surface
        </p>
        <h1 className="font-serif text-3xl text-espresso">Taste profile debug</h1>
        <p className="text-roast">
          Live view of <code className="text-sm">localStorage[&quot;coffee-taste-profile&quot;]</code>.
          Browse, log diary entries, or come back tomorrow and watch the shape change.
        </p>
      </header>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={resetProfile}
          className="px-4 py-2 bg-espresso text-cream rounded hover:bg-espresso-light transition-colors text-sm font-medium"
        >
          Reset taste profile
        </button>
        <span className="text-xs text-roast-light">
          Clears localStorage and re-captures metadata on next mount.
        </span>
      </div>

      <pre className="bg-espresso text-cream text-xs leading-relaxed p-4 rounded overflow-x-auto">
        {JSON.stringify(profile, null, 2)}
      </pre>
    </div>
  );
}
