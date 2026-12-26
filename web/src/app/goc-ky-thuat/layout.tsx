"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { getDictionary } from "@/lib/i18n";
import { useForumEnabled } from "@/features/settings/useForumEnabled";

// ForumLayout keeps every forum page closed until the admin opens the forum.
export default function ForumLayout({ children }: { children: ReactNode }) {
  const enabled = useForumEnabled();
  const dict = getDictionary("vi");
  if (enabled) return children;
  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6 text-center">
      {enabled === null ? (
        <p className="text-sm text-slate-500">{dict.auth.loading}</p>
      ) : (
        <>
          <h1 className="text-xl font-bold text-slate-900">{dict.forum.closedTitle}</h1>
          <p className="text-sm text-slate-600">{dict.forum.closedBody}</p>
          <Link href="/" className="min-h-[44px] inline-flex items-center rounded-lg bg-sky-600 px-5 text-sm font-bold text-white hover:bg-sky-500">
            {dict.forum.backHome}
          </Link>
        </>
      )}
    </main>
  );
}
