import { Award } from "lucide-react";

/** The customer's loyalty badge, coloured by the admin. */
export function TierBadge({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold" style={{ borderColor: color, color }}>
      <Award className="size-3.5" />{name.toUpperCase()}
    </span>
  );
}
