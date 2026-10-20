import { useState } from "react";
import { ImageOff, Loader2, X } from "lucide-react";

/** Chat photo with a loading spinner and a soft fade-in. Opens full size in a new tab. */
export function ChatImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  return (
    <a href={src} target="_blank" rel="noreferrer" className={`relative mb-1 block min-h-24 min-w-36 overflow-hidden rounded bg-black/10 ${className}`}>
      {state === "loading" && <span className="absolute inset-0 grid animate-pulse place-items-center"><Loader2 className="size-5 animate-spin opacity-70" /></span>}
      {state === "error" && <span className="grid h-24 place-items-center gap-1 text-center text-[11px] opacity-80"><ImageOff className="mx-auto size-5" />Photo could not load</span>}
      <img src={src} alt={alt} loading="lazy" onLoad={() => setState("ok")} onError={() => setState("error")} className={`max-h-56 w-full rounded object-cover transition-opacity duration-300 ${state === "ok" ? "opacity-100" : "opacity-0"} ${state === "error" ? "hidden" : ""}`} />
    </a>
  );
}

/** Small preview of the photo the user is about to send, with a spinner while it uploads. */
export function PendingPhoto({ preview, uploading, onRemove }: { preview: string; uploading: boolean; onRemove: () => void }) {
  return (
    <div className="relative mb-2 size-20 overflow-hidden rounded border border-border bg-muted">
      <img src={preview} alt="Photo to send" className={`size-full object-cover transition-opacity ${uploading ? "opacity-50" : "opacity-100"}`} />
      {uploading && <span className="absolute inset-0 grid place-items-center"><Loader2 className="size-5 animate-spin text-primary" /></span>}
      {!uploading && <button type="button" aria-label="Remove photo" onClick={onRemove} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white"><X className="size-3" /></button>}
    </div>
  );
}
