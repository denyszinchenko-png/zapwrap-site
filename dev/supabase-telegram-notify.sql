-- Zap Wrap Naples: a new website request pings the studio in Telegram.
-- Run after dev/supabase-quote-form.sql, in the Supabase SQL editor.
--
-- The bot token is a password: it lives in private.app_secrets, a table in a
-- schema the Data API does not expose, and it is never committed here. Replace
-- the two placeholders below with the real values before running, and do not
-- paste the filled version back into this repository (it is public).

create extension if not exists pg_net with schema extensions;
create schema if not exists private;

create table if not exists private.app_secrets (
  key   text primary key,
  value text not null
);
revoke all on schema private from anon, authenticated;
revoke all on private.app_secrets from anon, authenticated;

insert into private.app_secrets (key, value) values
  ('telegram_bot_token', 'PUT_BOT_TOKEN_HERE'),
  ('telegram_chat_id',   'PUT_CHAT_ID_HERE'),
  ('project_ref',        'PUT_PROJECT_REF_HERE')
on conflict (key) do update set value = excluded.value;

-- security definer so the trigger can read the secret table the public roles
-- cannot touch; it lives in private, so anon has no way to call it directly
create or replace function private.notify_telegram()
returns trigger
language plpgsql
security definer
set search_path = private, extensions, public
as $$
declare
  token   text;
  chat    text;
  ref     text;
  shots   int;
  message text;
begin
  select value into token from private.app_secrets where key = 'telegram_bot_token';
  select value into chat  from private.app_secrets where key = 'telegram_chat_id';
  select value into ref   from private.app_secrets where key = 'project_ref';
  if token is null or chat is null then return new; end if;

  shots := coalesce(array_length(new.photos, 1), 0);

  message :=
    'Новая заявка с сайта' || E'\n\n' ||
    'Машина: '  || coalesce(nullif(new.car, ''), '-') || E'\n' ||
    'Услуга: '  || coalesce(nullif(new.service, ''), '-') || E'\n' ||
    'Финиш: '   || coalesce(nullif(new.finish, ''), 'не указан') || E'\n' ||
    'Краска: '  || coalesce(nullif(new.paint, ''), 'не указана') || E'\n' ||
    'Имя: '     || coalesce(nullif(new.name, ''), 'не указано') || E'\n' ||
    'Связь: '   || coalesce(nullif(new.contact, ''), '-') ||
      case when new.preferred_contact is not null and new.preferred_contact <> ''
           then ' (' || new.preferred_contact || ')' else '' end || E'\n' ||
    'Фото: '    || shots::text ||
    case when new.notes is not null and new.notes <> ''
         then E'\n\n' || 'Комментарий: ' || new.notes else '' end ||
    case when new.campaign ? 'utm_source' or new.campaign ? 'gclid'
         then E'\n' || 'Источник: ' || new.campaign::text else '' end ||
    case when shots > 0 and ref is not null
         then E'\n\n' || 'Фото: https://supabase.com/dashboard/project/' || ref ||
              '/storage/buckets/quote-photos?path=' || coalesce(new.photo_prefix, '')
         else '' end;

  perform net.http_post(
    url     := 'https://api.telegram.org/bot' || token || '/sendMessage',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object(
                 'chat_id', chat,
                 'text', message,
                 'disable_web_page_preview', true
               )
  );

  return new;
end;
$$;

revoke all on function private.notify_telegram() from anon, authenticated, public;

drop trigger if exists quote_requests_telegram on public.quote_requests;
create trigger quote_requests_telegram
  after insert on public.quote_requests
  for each row execute function private.notify_telegram();

-- Test without touching the website:
--   insert into public.quote_requests (car, contact, service)
--   values ('Test 2021 Porsche 911', 'test@example.com', 'Full color change wrap');
-- Delete the test row afterwards:
--   delete from public.quote_requests where car like 'Test %';
--
-- If nothing arrives, check the call result:
--   select status_code, content from net._http_response order by created desc limit 3;
