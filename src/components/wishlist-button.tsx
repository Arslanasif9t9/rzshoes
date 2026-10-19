import { Heart } from "lucide-react";
import { toggleWishlist, useWishlist } from "@/lib/wishlist";

/** Heart that saves a pair to the wishlist (works for guests too). */
export function WishlistButton({ sku, name, className = "" }: { sku: string; name: string; className?: string }) {
  const saved = useWishlist().includes(sku);
  return (
    <button type="button" aria-pressed={saved} aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`} title={saved ? "Saved" : "Save"}
      onClick={() => void toggleWishlist(sku)}
      className={`grid size-8 place-items-center rounded-full bg-background/80 text-foreground transition-transform active:scale-90 ${className}`}>
      <Heart className={`size-4 transition-colors ${saved ? "fill-primary text-primary" : ""}`} />
    </button>
  );
}
