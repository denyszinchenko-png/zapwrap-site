-- Zap Wrap Naples: route the new-request trigger through the quote-notify
-- Edge Function (photos inline in Telegram + a WhatsApp reply button).
-- Replaces the body of private.notify_telegram() from
-- dev/supabase-telegram-notify.sql; the trigger name stays the same.
--
-- Placeholders: PUT_PROJECT_REF_HERE and PUT_WEBHOOK_SECRET_HERE. The filled
-- file is never committed (public repository). dev/deploy-quote-notify.sh
-- fills and runs it.

insert into private.app_secrets (key, value) values
  ('webhook_secret', 'PUT_WEBHOOK_SECRET_HERE'),
  ('project_ref',    'PUT_PROJECT_REF_HERE')
on conflict (key) do update set value = excluded.value;

create or replace function private.notify_telegram()
returns trigger
language plpgsql
security definer
set search_path = private, extensions, public
as $$
declare
  ref    text;
  secret text;
begin
  select value into ref    from private.app_secrets where key = 'project_ref';
  select value into secret from private.app_secrets where key = 'webhook_secret';
  if ref is null or secret is null then return new; end if;
  perform net.http_post(
    url     := 'https://' || ref || '.supabase.co/functions/v1/quote-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zw-secret', secret),
    body    := jsonb_build_object('type', 'INSERT', 'table', 'quote_requests', 'record', to_jsonb(new)),
    timeout_milliseconds := 15000
  );
  return new;
end;
$$;

revoke all on function private.notify_telegram() from anon, authenticated, public;

drop trigger if exists quote_requests_telegram on public.quote_requests;
create trigger quote_requests_telegram
  after insert on public.quote_requests
  for each row execute function private.notify_telegram();

-- Check a delivery: select status_code, content from net._http_response order by created desc limit 3;
