import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { myChatsQuery, openChat, timeLabel } from "@/lib/support";
import { useStore } from "@/lib/store-settings";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/account/support")({ component: SupportTab });

function SupportTab() {
  const { userId } = Route.useRouteContext();
  const store = useStore();
  const chats = useQuery({ ...myChatsQuery(userId), refetchInterval: 15_000 });
  const list = chats.data ?? [];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl text-primary">Support chats</h2><p className="text-sm text-muted-foreground">Your conversations with the R.Z Shoes team.</p></div>
        {store.chat_enabled && <Button onClick={() => openChat()}><MessageSquare /> NEW CHAT</Button>}
      </div>
      {!store.chat_enabled && <p className="mt-6 border border-border p-4 text-sm text-muted-foreground">Chat is switched off right now. Please use the WhatsApp button or call us.</p>}
      {store.chat_enabled && chats.isSuccess && list.length === 0 && <p className="mt-6 border border-border p-8 text-center text-sm text-muted-foreground">No chats yet. Tap NEW CHAT to ask us anything about products, sizes or your order.</p>}
      <ul className="mt-6 divide-y divide-border border border-border bg-card">
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{c.product_name ? `About: ${c.product_name}` : c.order_number ? `Order ${c.order_number}` : c.topic || "Support chat"}</p>
              <p className="text-xs text-muted-foreground">{timeLabel(c.last_message_at)} · {c.status === "closed" ? "Closed" : c.last_sender === "admin" ? "Team replied" : "Waiting for our reply"}</p>
            </div>
            {c.unread_customer > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{c.unread_customer} new</span>}
            <Button size="sm" variant="outline" onClick={() => openChat(undefined, c.id)}>OPEN</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
