"use client";
import { useState } from "react";
import { database } from "../lib/supabase";
import { errorText } from "../lib/model";
import { actionSpace, card, control, Field, inputSpace, Logo, Notice, primary } from "../components/ui";

export default function LoginForm({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  return <main className="grid min-h-dvh place-items-center" style={{ padding: "max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))" }}>
    <form className={`${card} enter grid w-full max-w-sm gap-4`} style={{ padding: 22 }} onSubmit={async event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      setError("");
      setBusy(true);
      try {
        const db = database();
        const { data, error } = await db.auth.signInWithPassword({
          email: String(fields.get("email")).trim(), password: String(fields.get("password")),
        });
        if (error) throw error;
        const profile = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
        if (profile.error) throw profile.error;
        if (profile.data?.role !== "admin") {
          const { error: signOutError } = await db.auth.signOut({ scope: "local" });
          throw new Error(["الدخول متاح لحسابات الإدارة فقط", signOutError?.message].filter(Boolean).join(" — "));
        }
        window.location.replace("/");
      } catch (failure) {
        setError(errorText(failure));
        setBusy(false);
      }
    }}>
      <Logo /><h1 className="text-2xl font-bold">تسجيل الدخول</h1>
      <Field label="البريد الإلكتروني"><input dir="ltr" name="email" type="email" autoComplete="username" required className={control} style={inputSpace} /></Field>
      <Field label="كلمة المرور"><input dir="ltr" name="password" type="password" autoComplete="current-password" required className={control} style={inputSpace} /></Field>
      {error && <Notice error>{error}</Notice>}
      <button disabled={busy} className={primary} style={actionSpace}>{busy ? "جارٍ تسجيل الدخول…" : "دخول"}</button>
    </form>
  </main>;
}
