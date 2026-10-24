import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Customer window calls this right after a message is sent. Authorization is the chat token (guest) or the signed-in owner. */
export const requestAiReply = createServerFn({ method: "POST" })
  .inputValidator(z.object({ chatId: z.string().uuid(), token: z.string().uuid().nullable() }))
  .handler(async ({ data }) => {
    const { canAccessChat, runAiReply } = await import("@/lib/ai-reply.server");
    const auth = getRequest()?.headers.get("authorization") ?? null;
    if (!(await canAccessChat(data.chatId, data.token, auth))) return { status: "skipped" as const, detail: "no access" };
    try {
      return await runAiReply(data.chatId);
    } catch (e) {
      console.error("[ai-reply]", e);
      return { status: "failed" as const, detail: "error" };
    }
  });

async function assertAdmin(ctx: { supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => PromiseLike<{ data: boolean | null }> }; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Admin only.");
}

export const adminTestKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ keyId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { testOneKey } = await import("@/lib/ai-reply.server");
    return testOneKey(data.keyId);
  });

export const adminTestReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ question: z.string().min(1).max(500) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { testFullReply } = await import("@/lib/ai-reply.server");
    return testFullReply(data.question);
  });
