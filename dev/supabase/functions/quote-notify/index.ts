/* Zap Wrap Naples: Edge Function behind the quote_requests insert trigger.
   The database posts the new row here (dev/supabase-quote-webhook.sql); this
   function signs the private photos for one hour, sends them to the studio's
   Telegram chat with the request text as caption, then a second message with
   a one-tap "reply in WhatsApp" button for the client's number.

   Secrets (supabase secrets set): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
   ZW_WEBHOOK_SECRET. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected
   by the platform. Deploy: dev/deploy-quote-notify.sh */
import { createClient } from "jsr:@supabase/supabase-js@2";
import { plan, type QuoteRecord } from "./lib.ts";

const BUCKET = "quote-photos";
const SIGNED_FOR = 60 * 60;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const secret = Deno.env.get("ZW_WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-zw-secret") !== secret) return new Response("forbidden", { status: 403 });

  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chat = Deno.env.get("TELEGRAM_CHAT_ID");
  if (!token || !chat) return new Response("telegram not configured", { status: 500 });

  let record: QuoteRecord;
  try {
    const body = await req.json();
    record = (body.record ?? body) as QuoteRecord;
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const paths = Array.isArray(record.photos) ? record.photos.filter((p) => typeof p === "string" && p) : [];
  let urls: string[] = [];
  if (paths.length) {
    try {
      const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR);
      if (error) console.error("sign", error.message);
      urls = (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
    } catch (e) {
      console.error("sign", e);
    }
  }

  const ref = (Deno.env.get("SUPABASE_URL") ?? "").match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  const dashboard = ref ? `https://supabase.com/dashboard/project/${ref}/editor` : null;

  const results: number[] = [];
  for (const call of plan(record, urls, chat, dashboard)) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${call.method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(call.body),
    });
    results.push(res.status);
    if (!res.ok) console.error(call.method, res.status, (await res.text()).slice(0, 300));
    /* a media group that Telegram could not fetch must not swallow the text:
       fall back to a plain message so the request is never lost */
    if (!res.ok && call.method === "sendMediaGroup") {
      const fallback = plan(record, [], chat, dashboard)[0];
      const r2 = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fallback.body),
      });
      results.push(r2.status);
      break;
    }
  }
  return new Response(JSON.stringify({ ok: results.every((s) => s === 200), telegram: results, photos: urls.length }), {
    headers: { "Content-Type": "application/json" },
  });
});
