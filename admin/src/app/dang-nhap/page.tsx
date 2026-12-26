"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { adminAuthApi } from "@/lib/api";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import AuthShell, { Field, FormAlert, PasswordField, SubmitButton } from "@/features/auth/AuthShell";
import { toast } from "@/components/ui/ToastProvider";

// DangNhapPage serves admin and staff authentication at /dang-nhap.
export default function DangNhapPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const setAdmin = useAdminAuth((s) => s.setAdmin);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("kv_admin_user")) return;
    adminAuthApi
      .getMe()
      .then((res) => {
        if (res.user.role === "ADMIN") {
          setAdmin(res.user);
          router.replace("/");
        } else if (res.user.role === "SELLER") {
          setAdmin(res.user);
          router.replace("/");
        }
      })
      .catch(() => {});
  }, [router, setAdmin]);
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await adminAuthApi.login({ email, password });
      if (res.user.role !== "ADMIN") {
        await adminAuthApi.logout();
        setErrorMsg(dict.auth.errors.unauthorizedRole);
        return;
      }

      setAdmin(res.user);
      toast.success(dict.toast.loginSuccess);
      router.push("/");
    } catch (err: unknown) {
      const apiErr = err as { code?: string; message?: string };
      if (apiErr.code === "INVALID_CREDENTIALS") {
        setErrorMsg(dict.auth.errors.invalidCredentials);
      } else if (apiErr.code === "FORBIDDEN") {
        setErrorMsg(dict.auth.errors.unauthorizedRole);
      } else {
        setErrorMsg(dict.auth.errors.networkError);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell portal="admin" title={dict.auth.loginTitle} hint={dict.auth.loginSubtitle}>
      <form className="space-y-4" onSubmit={handleLogin}>
        <FormAlert message={errorMsg} />
        <Field label={dict.auth.emailLabel} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label={dict.auth.passwordLabel} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <SubmitButton busy={loading}>{loading ? dict.auth.loading : dict.auth.loginButton}</SubmitButton>
      </form>
    </AuthShell>
  );
}
