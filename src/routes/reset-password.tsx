import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({ meta: [{ title: "Reset Password — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    supabase.auth.getSession().then(({ data }) => { if (on) setReady(!!data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => { if (event === "PASSWORD_RECOVERY" || session) setReady(true); });
    return () => { on = false; sub.subscription.unsubscribe(); };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { toast.error("Password must be at least 8 characters."); return; }
    if (pw !== pw2) { toast.error("The two passwords do not match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password updated.");
    navigate({ to: "/account" });
  }

  return <SiteLayout>
    <div className="section-shell flex justify-center py-16">
      <div className="w-full max-w-sm border border-border bg-card p-8">
        <h1 className="text-center text-3xl text-primary">New password</h1>
        {ready === null && <p className="mt-6 text-center text-sm text-muted-foreground">Checking your reset link…</p>}
        {ready === false && <div className="mt-6 text-center text-sm text-muted-foreground"><p>This reset link is invalid or has expired.</p><Button asChild className="mt-4 rounded-none text-xs"><Link to="/login">REQUEST A NEW LINK</Link></Button></div>}
        {ready === true && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2"><Label htmlFor="pw">New password</Label><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="pw2">Confirm new password</Label><Input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></div>
            <Button type="submit" disabled={busy} className="h-11 w-full rounded-none text-xs">{busy ? "SAVING…" : "UPDATE PASSWORD"}</Button>
          </form>
        )}
      </div>
    </div>
  </SiteLayout>;
}
