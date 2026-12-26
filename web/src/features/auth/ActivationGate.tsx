"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { authApi, catalogApi } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import PhoneVerifyDialog from "@/features/auth/PhoneVerifyDialog";

// ActivationGate asks a signed-in, not yet activated account to verify its phone once.
export default function ActivationGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, fetchUser, setUser, logout } = useAuth();
  const [required, setRequired] = useState(false);

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  // Re-read on navigation so a switch flipped by the admin reaches open tabs.
  useEffect(() => {
    catalogApi
      .getSettings()
      .then((res) => setRequired(res.settings?.sms_available === true && res.settings.feature_flags?.sms_activation === true))
      .catch(() => {});
  }, [pathname, user?.id]);

  // The policy pages stay readable before agreeing to hand over a number.
  if (!required || !user || user.role === "ADMIN" || user.activated !== false || pathname.startsWith("/chinh-sach")) return null;

  return (
    <PhoneVerifyDialog
      dict={getDictionary("vi")}
      initialPhone={user.phone || ""}
      onSignOut={() => void logout().catch(() => {}).then(() => router.push("/"))}
      onVerified={() => void authApi.getMe().then((res) => setUser(res.user))}
    />
  );
}
