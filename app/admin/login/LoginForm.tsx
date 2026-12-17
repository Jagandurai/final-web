"use client";

import { useState } from "react";
import { GoogleOAuthProvider, useGoogleLogin } from "@react-oauth/google";
import { Images, MessageSquare, Share2, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import { primary } from "@/src/components/admin/ui";

function SignIn({ denied, expired }: { denied: boolean; expired: boolean }) {
  const [message, setMessage] = useState(denied ? "This Google account has no admin access." : expired ? "You were signed out after 20 minutes of inactivity. Please sign in again." : "");
  const [busy, setBusy] = useState(false);

  const login = useGoogleLogin({
    onSuccess: async ({ access_token }) => {
      setBusy(true);
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accessToken: access_token }),
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result.data?.isAllowed) {
        localStorage.setItem("isLoggedIn", "true");
        localStorage.setItem("userEmail", result.data.email);
        window.location.href = "/admin";
        return;
      }
      setBusy(false);
      const problem = res.ok ? "This Google account has no admin access." : result.error || "Sign-in failed";
      setMessage(problem);
      toast.error(problem);
    },
    onError: () => {
      setMessage("Google sign-in failed");
      toast.error("Google sign-in failed");
    },
  });

  return (
    <div className="flex min-h-dvh flex-col justify-end bg-[linear-gradient(160deg,#2b0b3d,#7b1fa2_55%,#d81b60)] sm:items-center sm:justify-center sm:p-6">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center text-white sm:flex-none sm:py-6">
        <img src="/header-logo-12.png" alt="" width={563} height={150} className="!h-auto w-72 max-w-full" />
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Lovely Looks Admin</h1>
        <p className="mt-2 max-w-xs text-sm text-white/75">Manage your gallery, share looks and answer enquiries from your phone.</p>
      </div>
      <div className="w-full rounded-t-[2rem] bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-2xl sm:max-w-sm sm:rounded-3xl sm:p-8">
        <ul className="mb-6 grid grid-cols-3 gap-2 text-xs font-semibold text-gray-600">
          {(
            [
              [Images, "Gallery"],
              [Share2, "Sharing"],
              [MessageSquare, "Enquiries"],
            ] as const
          ).map(([Icon, label]) => (
            <li key={label} className="flex flex-col items-center gap-1.5 rounded-2xl bg-purple-50 py-3">
              <Icon size={20} aria-hidden="true" className="text-purple-700" />
              {label}
            </li>
          ))}
        </ul>
        <button type="button" className={`${primary} !min-h-12 w-full !text-base`} disabled={busy} onClick={() => login()}>
          {busy ? "Signing in…" : "Sign in with Google"}
        </button>
        {message && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {message}
          </p>
        )}
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-gray-500">
          <ShieldCheck size={14} aria-hidden="true" /> Only authorised Google accounts can sign in.
        </p>
      </div>
    </div>
  );
}

export default function LoginForm({ denied, expired = false }: { denied: boolean; expired?: boolean }) {
  return (
    <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""}>
      <SignIn denied={denied} expired={expired} />
    </GoogleOAuthProvider>
  );
}
