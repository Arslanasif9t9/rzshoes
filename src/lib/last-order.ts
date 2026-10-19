/** Small browser-only memory around checkout: returning guests keep their details, and the confirmation page can show what was ordered. */
export type GuestDetails = { name: string; phone: string; city: string; address: string };
export type OrderSnapshot = {
  number: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  items: { name: string; size: string; quantity: number; price: number; image: string }[];
  subtotal: number;
  discount: number;
  discountLabel: string;
  deliveryFee: number;
  total: number;
};

const GUEST_KEY = "rz-guest-v1";
const LAST_KEY = "rz-last-order";
const RECENT_KEY = "rz-recent-orders";

export function readGuestDetails(): GuestDetails | null {
  try {
    const x = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "null");
    if (x && typeof x.name === "string" && typeof x.phone === "string") return { name: x.name, phone: x.phone, city: String(x.city ?? ""), address: String(x.address ?? "") };
  } catch { /* ignore */ }
  return null;
}
export function saveGuestDetails(d: GuestDetails) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(d)); } catch { /* ignore */ }
}

export function saveLastOrder(s: OrderSnapshot) {
  try { sessionStorage.setItem(LAST_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  // Remember order number + phone on this device so /track can offer them with one tap.
  try {
    const list: { number: string; phone: string }[] = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    const next = [{ number: s.number, phone: s.phone }, ...list.filter((o) => o.number !== s.number)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}
export function readLastOrder(number: string): OrderSnapshot | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? "null") as OrderSnapshot | null;
    return s && s.number === number ? s : null;
  } catch { return null; }
}
export function readRecentOrders(): { number: string; phone: string }[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((o) => o && typeof o.number === "string" && typeof o.phone === "string") : [];
  } catch { return []; }
}

/** After sign-up with e-mail confirmation on, the order is linked the first time the customer signs in. */
const CLAIM_KEY = "rz-pending-claim";
export function setPendingClaim(number: string, phone: string) {
  try { localStorage.setItem(CLAIM_KEY, JSON.stringify({ number, phone })); } catch { /* ignore */ }
}
export function takePendingClaim(): { number: string; phone: string } | null {
  try {
    const x = JSON.parse(localStorage.getItem(CLAIM_KEY) ?? "null");
    localStorage.removeItem(CLAIM_KEY);
    return x && typeof x.number === "string" && typeof x.phone === "string" ? x : null;
  } catch { return null; }
}
