import { getRouteApi } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { whatsappNumber } from "@/lib/catalog";

/** Admin-editable store settings (single row, table `store_settings`). Loaded once by the root route. */
export type StoreSettings = {
  delivery_fee: number;
  free_delivery_threshold: number | null;
  /** Phone + WhatsApp number in international digits, e.g. 923700180095. */
  contact_number: string;
  contact_email: string;
  store_address: string;
  delivery_estimate: string;
  announcement_enabled: boolean;
  announcement_text: string;
  social_facebook: string;
  social_instagram: string;
  social_tiktok: string;
  chat_enabled: boolean;
  chat_greeting: string;
  chat_away_message: string;
  /** One quick reply per line (used by the admin). */
  chat_quick_replies: string;
};

export const DEFAULT_STORE: StoreSettings = {
  delivery_fee: 250,
  free_delivery_threshold: 5000,
  contact_number: whatsappNumber,
  contact_email: "rzshoes.pk@gmail.com",
  store_address: "R.Z Shoes, Khajoor Wali Gali, Narowal, Punjab, Pakistan",
  delivery_estimate: "3-5 working days",
  announcement_enabled: false,
  announcement_text: "",
  social_facebook: "",
  social_instagram: "",
  social_tiktok: "",
  chat_enabled: true,
  chat_greeting: "Assalam o Alaikum! How can we help you today?",
  chat_away_message: "Thank you for your message. We usually reply within a few hours (10 AM to 9 PM).",
  chat_quick_replies: "Thank you for contacting R.Z Shoes.\nWe will check and update you shortly.\nYour order has been confirmed and will be shipped soon.\nPlease send a photo of the product so we can help you.\nSorry for the trouble. We will fix this for you.",
};

/** Never throws: if the database is unreachable the site falls back to the defaults. */
export async function fetchStoreSettings(): Promise<StoreSettings> {
  try {
    const { data, error } = await supabase
      .from("store_settings")
      .select("delivery_fee, free_delivery_threshold, contact_number, contact_email, store_address, delivery_estimate, announcement_enabled, announcement_text, social_facebook, social_instagram, social_tiktok, chat_enabled, chat_greeting, chat_away_message, chat_quick_replies")
      .eq("id", 1)
      .maybeSingle();
    // A database that has not had the latest SQL yet simply falls back to the defaults for the new fields.
    if (!error && data) return { ...DEFAULT_STORE, ...data };
    // Database has migration 0005 but not 0006 yet: keep the 0005 fields, chat uses its defaults.
    const noChatYet = error?.code === "42703";
    const mid = await supabase.from("store_settings").select("delivery_fee, free_delivery_threshold, contact_number, contact_email, store_address, delivery_estimate, announcement_enabled, announcement_text, social_facebook, social_instagram, social_tiktok").eq("id", 1).maybeSingle();
    if (!mid.error && mid.data) return { ...DEFAULT_STORE, ...mid.data, chat_enabled: !noChatYet };
    // The database may not have the newest columns yet: retry with the original ones.
    const basic = await supabase.from("store_settings").select("delivery_fee, free_delivery_threshold, contact_number, contact_email, store_address").eq("id", 1).maybeSingle();
    return basic.error || !basic.data ? DEFAULT_STORE : { ...DEFAULT_STORE, ...basic.data, chat_enabled: !noChatYet };
  } catch {
    return DEFAULT_STORE;
  }
}

const rootApi = getRouteApi("__root__");
/** Store settings from the root route loader (available on every page, including server render). */
export function useStore(): StoreSettings {
  return rootApi.useLoaderData().store;
}

export function deliveryFeeFor(subtotal: number, s: Pick<StoreSettings, "delivery_fee" | "free_delivery_threshold">) {
  return s.free_delivery_threshold != null && subtotal >= s.free_delivery_threshold ? 0 : s.delivery_fee;
}

/** Pakistani number in any common form (0300…, +92 300…, 92300…) -> international digits. */
export function toDigits(input: string) {
  const d = input.replace(/\D/g, "");
  if (d.startsWith("92")) return d;
  if (d.startsWith("0")) return `92${d.slice(1)}`;
  if (/^3\d{9}$/.test(d)) return `92${d}`;
  return d;
}
/** 923700180095 -> +92-370-0180095 */
export function formatPhone(digits: string) {
  const m = digits.match(/^92(\d{3})(\d{7})$/);
  return m ? `+92-${m[1]}-${m[2]}` : `+${digits}`;
}
export const telHref = (digits: string) => `tel:+${digits}`;
export const waUrl = (digits: string, text?: string) => `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
