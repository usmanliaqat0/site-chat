-- SiteChat schema. RLS is on for every table with no policies: only Edge Functions (secret key) read or write.

create table public.agents (
  id text primary key check (id ~ '^[A-Za-z0-9]{12}$'),
  source_url text not null,
  site_origin text not null,
  status text not null default 'training' check (status in ('training', 'ready', 'failed')),
  status_detail text,
  pages_found int not null default 0,
  pages_read int not null default 0,
  total_chars int not null default 0,
  business_name text,
  tone text,
  summary text,
  suggested_questions jsonb not null default '[]',
  owner_token_hash text not null,
  inbox_channel text not null unique,
  creator_ip_hash text,
  created_at timestamptz not null default now(),
  trained_at timestamptz
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references public.agents (id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  url text not null,
  title text not null default '',
  text text not null check (char_length(text) <= 6000),
  created_at timestamptz not null default now(),
  unique (agent_id, position),
  unique (agent_id, url)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references public.agents (id) on delete cascade,
  visitor_token_hash text not null,
  channel text not null unique,
  mode text not null default 'ai' check (mode in ('ai', 'human')),
  needs_human boolean not null default false,
  human_reason text,
  visitor_message_count int not null default 0 check (visitor_message_count <= 30),
  has_lead boolean not null default false,
  reply_pending_since timestamptz,
  last_message_at timestamptz,
  last_message_preview text,
  owner_last_read_at timestamptz,
  visitor_ip_hash text,
  created_at timestamptz not null default now()
);
create index conversations_agent_recent_idx on public.conversations (agent_id, last_message_at desc);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  agent_id text not null references public.agents (id) on delete cascade,
  role text not null check (role in ('visitor', 'assistant', 'owner', 'event')),
  content text not null default '' check (char_length(content) <= 4000),
  event_type text check (event_type in ('lead_saved', 'handed_to_human', 'owner_joined', 'handed_to_ai')),
  answer_kind text check (answer_kind in ('answered', 'not_in_pages', 'clarify', 'chat')),
  sources jsonb not null default '[]',
  follow_ups jsonb not null default '[]',
  usage jsonb,
  client_msg_id uuid,
  created_at timestamptz not null default now(),
  unique (conversation_id, client_msg_id),
  check ((role = 'event') = (event_type is not null))
);
create index messages_conversation_idx on public.messages (conversation_id, id);
create index messages_agent_idx on public.messages (agent_id);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references public.agents (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  name text not null check (char_length(name) <= 120),
  contact text not null check (char_length(contact) <= 200),
  need text not null check (char_length(need) <= 500),
  created_at timestamptz not null default now()
);
create index leads_agent_idx on public.leads (agent_id, created_at desc);
create index leads_conversation_idx on public.leads (conversation_id);

create table public.rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (bucket, key, window_start)
);

alter table public.agents enable row level security;
alter table public.pages enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.leads enable row level security;
alter table public.rate_limits enable row level security;

revoke all on public.agents, public.pages, public.conversations, public.messages, public.leads, public.rate_limits
  from anon, authenticated;

-- Fixed-window counter. Returns true when the call is allowed.
create or replace function public.hit_rate_limit(p_bucket text, p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  insert into public.rate_limits (bucket, key, window_start, count)
  values (p_bucket, p_key, v_window, 1)
  on conflict (bucket, key, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;

  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  return v_count <= p_max;
end;
$$;

-- Adds a visitor message atomically. Raises 'limit_reached' or 'reply_pending'.
-- Idempotent on client_msg_id: a retry returns the existing row id.
create or replace function public.add_visitor_message(p_conversation_id uuid, p_content text, p_client_msg_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv public.conversations%rowtype;
  v_id bigint;
begin
  select id into v_id from public.messages
  where conversation_id = p_conversation_id and client_msg_id = p_client_msg_id;
  if v_id is not null then
    return v_id;
  end if;

  select * into v_conv from public.conversations where id = p_conversation_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_conv.visitor_message_count >= 30 then
    raise exception 'limit_reached';
  end if;
  if v_conv.mode = 'ai' and v_conv.reply_pending_since is not null
     and v_conv.reply_pending_since > now() - interval '45 seconds' then
    raise exception 'reply_pending';
  end if;

  insert into public.messages (conversation_id, agent_id, role, content, client_msg_id)
  values (p_conversation_id, v_conv.agent_id, 'visitor', p_content, p_client_msg_id)
  returning id into v_id;

  update public.conversations set
    visitor_message_count = visitor_message_count + 1,
    reply_pending_since = case when mode = 'ai' then now() else null end,
    last_message_at = now(),
    last_message_preview = left(p_content, 140)
  where id = p_conversation_id;

  return v_id;
end;
$$;

revoke all on function public.hit_rate_limit(text, text, int, int) from public, anon, authenticated;
revoke all on function public.add_visitor_message(uuid, text, uuid) from public, anon, authenticated;
