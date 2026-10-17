import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EMPTY_PROFILE, saveProfile } from "@/lib/customer";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { redirect?: "/checkout" | undefined } => ({ redirect: s["redirect"] === "/checkout" ? "/checkout" : undefined }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/account" });
  },
  head: () => ({ meta: [{ title: "Sign In — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: LoginPage,
});

type Mode = "signin" | "signup" | "forgot";
const TITLE: Record<Mode, string> = { signin: "Sign in", signup: "Create your account", forgot: "Reset your password" };

function LoginPage() {
  const navigate = useNavigate();
  const { redirect: back } = Route.useSearch();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) { toast.error("Incorrect email or password."); return; }
        const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
        navigate({ to: isAdmin ? "/admin" : back ?? "/account" });
      } else if (mode === "signup") {
        if (name.trim().length < 2) { toast.error("Please enter your name."); return; }
        if (password.length < 8) { toast.error("Password must be at least 8 characters."); return; }
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/account`, data: { full_name: name.trim() } } });
        if (error) { toast.error(error.message); return; }
        if (data.session && data.user) {
          await saveProfile(data.user.id, { ...EMPTY_PROFILE, full_name: name.trim() });
          navigate({ to: back ?? "/account" });
        } else {
          toast.success("Check your email to confirm your account, then sign in.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        if (error) { toast.error(error.message); return; }
        toast.success("If that email has an account, a reset link is on its way.");
        setMode("signin");
      }
    } finally {
      setBusy(false);
    }
  }

  return <SiteLayout>
    <div className="section-shell flex justify-center py-16">
      <form onSubmit={submit} className="w-full max-w-sm border border-border bg-card p-8">
        <h1 className="text-center text-3xl text-primary">{TITLE[mode]}</h1>
        <div className="mt-6 space-y-4">
          {mode === "signup" && <div className="space-y-2"><Label htmlFor="name">Full name</Label><Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></div>}
          <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          {mode !== "forgot" && <div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
        </div>
        <Button type="submit" disabled={busy} className="mt-6 h-11 w-full rounded-none text-xs">{busy ? "PLEASE WAIT…" : mode === "signin" ? "SIGN IN" : mode === "signup" ? "CREATE ACCOUNT" : "SEND RESET LINK"}</Button>
        <div className="mt-5 grid gap-2 text-center text-xs text-muted-foreground">
          {mode === "signin" && <><button type="button" className="hover:text-primary" onClick={() => setMode("forgot")}>Forgot your password?</button><button type="button" className="hover:text-primary" onClick={() => setMode("signup")}>New here? Create an account</button></>}
          {mode !== "signin" && <button type="button" className="hover:text-primary" onClick={() => setMode("signin")}>Back to sign in</button>}
        </div>
      </form>
    </div>
  </SiteLayout>;
}
