/* Zap Wrap Naples: shape a website request into a Telegram alert.
   Pure functions, no Deno APIs, so the same code is unit-tested locally
   and runs inside the Edge Function. */

export interface QuoteRecord {
  id?: string;
  car?: string;
  service?: string;
  finish?: string;
  paint?: string;
  notes?: string;
  name?: string;
  contact?: string;
  preferred_contact?: string;
  photos?: string[];
  photo_prefix?: string;
  page?: string;
  lang?: string;
  campaign?: Record<string, string>;
}

const PREF: Record<string, string> = { sms: "SMS", whatsapp: "WhatsApp", call: "звонок", email: "email" };

/* A phone number the visitor typed any way they liked becomes the digits
   wa.me understands. Ten digits are a US number, eleven starting with 1 too. */
export function waDigits(contact: string | undefined): string | null {
  if (!contact) return null;
  if (contact.includes("@")) return null;
  const digits = contact.replace(/\D/g, "");
  if (digits.length === 10) return "1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function firstName(name: string | undefined): string {
  const n = (name || "").trim().split(/\s+/)[0];
  return n ? n.replace(/[^\p{L}\p{N}'-]/gu, "") : "";
}

/* the text that opens in the owner's WhatsApp, ready to send to the client:
   plain speech, no sales voice (owner rule 2026-08-09) */
export function waGreeting(r: QuoteRecord): string {
  const hi = firstName(r.name) ? `Hi ${firstName(r.name)}, ` : "Hi, ";
  const car = (r.car || "").trim();
  return `${hi}this is Denys from Zap Wrap Naples. Got your request${car ? " for the " + car : ""}. When is a good time to take a look at the car?`;
}

/* Where the request came from, in words the owner reads at a glance. Any
   Google click id (gclid, or gbraid / wbraid from iOS) means a paid click; the
   id itself stays in the database row and is not printed. Mirrors
   zwSourceLabel in app.js. */
const ADS_SOURCE = "Google Ads (реклама)";
const SOURCE_MAX = 80;

export function sourceLabel(c: Record<string, string> | undefined): string {
  if (!c) return "";
  if (c.gclid || c.gbraid || c.wbraid) return ADS_SOURCE;
  if (!c.utm_source) return "";
  const label = c.utm_medium ? `${c.utm_source} / ${c.utm_medium}` : c.utm_source;
  return label.slice(0, SOURCE_MAX);
}

export function messageText(r: QuoteRecord, shots: number): string {
  const v = (s: string | undefined, dash = "-") => (s && s.trim() ? s.trim() : dash);
  const pref = r.preferred_contact ? PREF[r.preferred_contact] || r.preferred_contact : "";
  const lines = [
    "Новая заявка с сайта",
    "",
    `Машина: ${v(r.car)}`,
    `Услуга: ${v(r.service)}`,
    `Финиш: ${v(r.finish, "не указан")}`,
    `Краска: ${v(r.paint, "не указана")}`,
    `Имя: ${v(r.name, "не указано")}`,
    `Связь: ${v(r.contact)}${pref ? " (" + pref + ")" : ""}`,
    `Фото: ${shots}`,
  ];
  if (r.notes && r.notes.trim()) lines.push("", `Комментарий: ${r.notes.trim()}`);
  const source = sourceLabel(r.campaign);
  if (source) lines.push(`Источник: ${source}`);
  if (r.page && r.page !== "/") lines.push(`Страница: ${r.page}`);
  return lines.join("\n");
}

export function keyboard(r: QuoteRecord, dashboardUrl: string | null): Record<string, unknown> | null {
  const rows: Array<Array<{ text: string; url: string }>> = [];
  const digits = waDigits(r.contact);
  if (digits) rows.push([{ text: "Ответить в WhatsApp", url: `https://wa.me/${digits}?text=${encodeURIComponent(waGreeting(r))}` }]);
  if (dashboardUrl) rows.push([{ text: "Открыть в Supabase", url: dashboardUrl }]);
  return rows.length ? { inline_keyboard: rows } : null;
}

export interface TelegramCall {
  method: "sendMediaGroup" | "sendMessage";
  body: Record<string, unknown>;
}

/* Telegram caps a media caption at 1024 characters and a media group cannot
   carry buttons, so photos go first with the text as caption and a second,
   short message carries the keyboard. Without photos it is one message. */
export function plan(r: QuoteRecord, photoUrls: string[], chatId: string, dashboardUrl: string | null): TelegramCall[] {
  const text = messageText(r, photoUrls.length);
  const kb = keyboard(r, dashboardUrl);
  const calls: TelegramCall[] = [];
  if (photoUrls.length) {
    calls.push({
      method: "sendMediaGroup",
      body: {
        chat_id: chatId,
        media: photoUrls.slice(0, 10).map((url, i) => ({ type: "photo", media: url, ...(i === 0 ? { caption: text.slice(0, 1024) } : {}) })),
      },
    });
    const car = (r.car || "").trim();
    calls.push({
      method: "sendMessage",
      body: { chat_id: chatId, text: `Ответить клиенту${car ? " по " + car : ""}:`, ...(kb ? { reply_markup: kb } : {}) },
    });
  } else {
    calls.push({
      method: "sendMessage",
      body: { chat_id: chatId, text, disable_web_page_preview: true, ...(kb ? { reply_markup: kb } : {}) },
    });
  }
  return calls;
}
