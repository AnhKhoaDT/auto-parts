import { Suspense } from "react";
import InboxScreen from "@/features/chat/InboxScreen";

// TinNhanPage is the storefront inbox: platform support plus one thread per shop.
export default function TinNhanPage() {
  return (
    <Suspense>
      <InboxScreen />
    </Suspense>
  );
}
