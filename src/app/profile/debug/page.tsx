import type { Metadata } from "next";
import ProfileDebugView from "@/components/ProfileDebugView";

export const metadata: Metadata = {
  title: "Profile debug — Coffee App",
  description: "Read-only view of the local taste profile (internal, M1).",
};

export default function ProfileDebugPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <ProfileDebugView />
    </div>
  );
}
