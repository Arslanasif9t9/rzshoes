import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** Lets a customer cancel an order that is still pending (the database refuses once it is confirmed). */
export function CancelOrderButton({ number, phone, onDone }: { number: string; phone?: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function cancel() {
    setBusy(true);
    const { data, error } = await supabase.rpc("cancel_order", { _number: number, _phone: phone ?? null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.error("We could not cancel this order. Please contact us."); return; }
    toast.success("Your order has been cancelled.");
    onDone();
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="rounded-none text-xs text-destructive" disabled={busy}>CANCEL ORDER</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Cancel order {number}?</AlertDialogTitle><AlertDialogDescription>This cannot be undone. You can place a new order any time.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Keep my order</AlertDialogCancel><AlertDialogAction onClick={cancel}>Yes, cancel it</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
