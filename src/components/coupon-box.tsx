import { useEffect, useState, type FormEvent } from "react";
import { Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setCouponCode, useCouponCode, type Quote } from "@/lib/quote";

/** Coupon or friend code. The database decides if it is valid and whether a better offer already applies. */
export function CouponBox({ quote }: { quote: Quote | undefined }) {
  const code = useCouponCode();
  const [input, setInput] = useState(code);
  useEffect(() => setInput(code), [code]);
  function apply(e: FormEvent) {
    e.preventDefault();
    setCouponCode(input);
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      {code ? (
        <div className="flex items-start justify-between gap-3 text-sm">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium"><Tag className="size-4 text-primary" /><span className="truncate">{code.toUpperCase()}</span></p>
            {quote && <p className={`mt-1 text-xs ${quote.coupon_ok ? "text-muted-foreground" : "text-destructive"}`}>{quote.coupon_message}</p>}
          </div>
          <button type="button" aria-label="Remove code" title="Remove" onClick={() => setCouponCode("")} className="grid size-7 shrink-0 place-items-center rounded-full border border-border hover:text-primary"><X className="size-3.5" /></button>
        </div>
      ) : (
        <form onSubmit={apply} className="flex gap-2">
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Coupon or friend code" aria-label="Coupon or friend code" maxLength={30} className="h-10" />
          <Button type="submit" variant="outline" className="h-10 rounded-none text-xs" disabled={!input.trim()}>APPLY</Button>
        </form>
      )}
    </div>
  );
}
