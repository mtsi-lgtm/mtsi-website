-- ============================================================================
-- Keppniskerfi MTSÍ — gagnagrunnur
-- Keyrist einu sinni í Supabase: SQL Editor > New query > líma > Run.
--
-- Öryggislíkan
--   * RLS er virkt á öllum töflum. Óinnskráðir hafa engan aðgang að töflum,
--     aðeins að föllunum sem byrja á public_ og verify_book / app_config.
--   * Nöfn barna fara aldrei út úr opinberu föllunum nema sem fornafn.
--   * Kerfið geymir fæðingarár, ekki kennitölu, og aldrei sjúkraskýrslur.
-- ============================================================================

-- ---------- Töflur ----------------------------------------------------------
create table app_settings (
  id   int primary key default 1 check (id = 1),
  data jsonb not null
);

create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null check (length(full_name) between 1 and 120),
  email      text not null,
  is_board   boolean not null default false,
  created_at timestamptz not null default now()
);

create table clubs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(name) between 2 and 120),
  location   text not null default '' check (length(location) <= 160),
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table club_members (
  club_id    uuid not null references clubs(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  role       text not null default 'coach' check (role in ('manager','coach')),
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);

create table fighters (
  id          uuid primary key default gen_random_uuid(),
  first_name  text not null check (length(first_name) between 1 and 80),
  last_name   text not null default '' check (length(last_name) <= 80),
  birth_year  int check (birth_year between 1930 and 2100),
  sex         text not null check (sex in ('kk','kvk')),
  nationality text not null default 'ISL' check (nationality ~ '^[A-Z]{3}$'),
  club_id     uuid references clubs(id),
  guest_club  text not null default '' check (length(guest_club) <= 120),
  is_guest    boolean not null default false,
  weight      numeric(5,1) check (weight between 15 and 250),
  class       text not null default 'C',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (is_guest or club_id is not null)
);
create index on fighters (club_id);

create table fighter_users (
  fighter_id uuid not null references fighters(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  relation   text not null default 'self' check (relation in ('self','guardian')),
  primary key (fighter_id, user_id)
);

-- Fullorðinn keppandi biður félagið sitt um aðgang að eigin keppnisbók
create table fighter_claims (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  club_id    uuid not null references clubs(id) on delete cascade,
  full_name  text not null check (length(full_name) between 2 and 120),
  birth_year int not null check (birth_year between 1930 and 2100),
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create unique index fighter_claims_one_pending on fighter_claims (user_id, club_id) where status = 'pending';

create table licenses (
  id            uuid primary key default gen_random_uuid(),
  fighter_id    uuid not null references fighters(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending','approved','rejected','revoked')),
  valid_from    date,
  valid_to      date,
  medical_until date,                              -- aðeins gildistími, vottorðið er ekki geymt
  guardian_ok   boolean not null default false,    -- samþykki forráðamanns liggur fyrir hjá félagi
  note          text not null default '' check (length(note) <= 200),
  created_by    uuid default auth.uid() references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  decided_by    uuid references profiles(id) on delete set null,
  decided_at    timestamptz,
  check (status <> 'approved' or (valid_from is not null and valid_to is not null and valid_to >= valid_from))
);
create index on licenses (fighter_id);
create unique index licenses_one_pending on licenses (fighter_id) where status = 'pending';

create table officials (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 2 and 120),
  level       text not null default '' check (length(level) <= 60),
  valid_until date,
  club_id     uuid references clubs(id) on delete set null,
  user_id     uuid unique references profiles(id) on delete set null,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table official_courses (
  id          uuid primary key default gen_random_uuid(),
  official_id uuid not null references officials(id) on delete cascade,
  name        text not null check (length(name) between 2 and 160),
  held_on     date not null,
  place       text not null default '' check (length(place) <= 120)
);

create table events (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(name) between 2 and 160),
  held_on         date not null,
  starts_at       text not null default '' check (length(starts_at) <= 5),
  location        text not null default '' check (length(location) <= 160),
  status          text not null default 'draft' check (status in ('draft','open','closed','live','done')),
  entry_deadline  date,
  sheet_published boolean not null default false,
  rings           int not null default 1 check (rings between 1 and 6),
  info            text not null default '' check (length(info) <= 2000),
  created_at      timestamptz not null default now()
);

create table event_staff (
  event_id uuid not null references events(id) on delete cascade,
  user_id  uuid not null references profiles(id) on delete cascade,
  role     text not null check (role in ('manager','doctor')),
  primary key (event_id, user_id, role)
);

create table entries (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references events(id) on delete cascade,
  fighter_id   uuid not null references fighters(id),
  club_name    text not null default '',           -- félag á mótsdegi, sett af gagnagrunninum
  class        text not null,
  weight_class text not null default '',
  weight       numeric(5,1) check (weight between 15 and 250),
  weighed_at   timestamptz,
  weighed_by   uuid references profiles(id) on delete set null,
  guest_ok     boolean not null default false,     -- mótsstjóri staðfestir pappíra gestakeppanda
  created_at   timestamptz not null default now(),
  unique (event_id, fighter_id)
);
create index on entries (fighter_id);

create table bouts (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references events(id) on delete cascade,
  seq           int not null default 0,
  ring          int not null default 1,
  red_entry     uuid not null references entries(id),
  blue_entry    uuid not null references entries(id),
  class         text not null default '',
  weight_class  text not null default '',
  rounds        int not null default 3 check (rounds between 1 and 12),
  round_secs    int not null default 120 check (round_secs between 30 and 600),
  rest_secs     int not null default 60 check (rest_secs between 0 and 300),
  status        text not null default 'planned' check (status in ('planned','live','done','cancelled')),
  current_round int not null default 0,
  phase         text not null default 'ready' check (phase in ('ready','round','rest')),
  clock_ends_at timestamptz,                       -- klukkan gengur
  clock_left    int,                               -- klukkan stopp, sekúndur eftir
  winner        text check (winner in ('red','blue','draw','nc')),
  method        text check (method in ('points','ko','tko','dq','wo','nc')),
  end_round     int,
  end_time      text not null default '' check (length(end_time) <= 5),
  finished_at   timestamptz,
  check (red_entry <> blue_entry),
  check (status <> 'done' or (winner is not null and method is not null))
);
create index on bouts (event_id);
create index on bouts (red_entry);
create index on bouts (blue_entry);

create table bout_officials (
  bout_id     uuid not null references bouts(id) on delete cascade,
  position    text not null check (position in ('referee','j1','j2','j3','timekeeper')),
  official_id uuid not null references officials(id),
  primary key (bout_id, position),
  unique (bout_id, official_id)
);
create index on bout_officials (official_id);

create table scores (
  bout_id     uuid not null references bouts(id) on delete cascade,
  official_id uuid not null references officials(id),
  round       int not null check (round between 1 and 12),
  red         int not null check (red between 5 and 10),
  blue        int not null check (blue between 5 and 10),
  updated_at  timestamptz not null default now(),
  primary key (bout_id, official_id, round)
);

create table incidents (
  id          uuid primary key default gen_random_uuid(),
  fighter_id  uuid not null references fighters(id) on delete cascade,
  bout_id     uuid references bouts(id) on delete cascade,
  happened_on date not null,
  kind        text not null check (kind in ('ko','tko','concussion')),
  source      text not null default 'mtsi' check (source in ('mtsi','foreign','other_sport')),
  note        text not null default '' check (length(note) <= 200),
  auto        boolean not null default false,
  created_by  uuid default auth.uid() references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on incidents (fighter_id);
create unique index incidents_one_auto on incidents (bout_id, fighter_id) where auto;

create table suspensions (
  id         uuid primary key default gen_random_uuid(),
  fighter_id uuid not null references fighters(id) on delete cascade,
  bout_id    uuid references bouts(id) on delete set null,
  from_date  date not null default current_date,
  until_date date not null,
  reason     text not null default 'medical' check (reason in ('medical','disciplinary','other')),
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (until_date >= from_date)
);
create index on suspensions (fighter_id);

create table external_bouts (
  id         uuid primary key default gen_random_uuid(),
  fighter_id uuid not null references fighters(id) on delete cascade,
  held_on    date not null,
  event_name text not null check (length(event_name) between 2 and 160),
  country    text not null default '' check (length(country) <= 60),
  sport      text not null default 'Muaythai' check (length(sport) <= 60),
  opponent   text not null default '' check (length(opponent) <= 120),
  result     text not null check (result in ('W','L','D','NC')),
  method     text not null default 'points' check (method in ('points','ko','tko','dq','wo','nc')),
  end_round  int,
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on external_bouts (fighter_id);

create table book_issues (
  code       text primary key,
  fighter_id uuid not null references fighters(id) on delete cascade,
  issued_at  timestamptz not null default now(),
  issued_by  uuid references profiles(id) on delete set null,
  snapshot   jsonb not null
);

create table invites (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (email = lower(email) and email like '%_@_%'),
  kind       text not null check (kind in ('board','club_manager','coach','official','fighter','guardian','event_manager','event_doctor')),
  ref        uuid,
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  unique (email, kind, ref),
  check (kind = 'board' or ref is not null)
);

create table audit_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  uuid,
  tbl    text not null,
  row_id text not null,
  action text not null,
  detail jsonb not null default '{}'
);

-- ---------- Hjálparföll fyrir aðgang ----------------------------------------
create function is_board() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and is_board) $$;

create function in_club(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from club_members m join clubs c on c.id = m.club_id
     where m.club_id = cid and m.user_id = auth.uid() and m.status = 'approved' and c.status = 'approved') $$;

create function manages_club(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from club_members m join clubs c on c.id = m.club_id
     where m.club_id = cid and m.user_id = auth.uid() and m.role = 'manager' and m.status = 'approved' and c.status = 'approved') $$;

create function can_run(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_board() or exists (select 1 from event_staff where event_id = eid and user_id = auth.uid() and role = 'manager') $$;

create function is_doctor(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from event_staff where event_id = eid and user_id = auth.uid() and role = 'doctor') $$;

create function my_official() returns uuid language sql stable security definer set search_path = public as
$$ select id from officials where user_id = auth.uid() and active $$;

create function judges_event(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from bout_officials bo join bouts b on b.id = bo.bout_id
     where b.event_id = eid and bo.official_id = my_official()) $$;

-- Aðeins fæðingarár er geymt. Keppandi telst barn út árið sem hann verður 18.
create function minor_year(y int) returns boolean language sql stable as
$$ select y is null or extract(year from current_date)::int - y <= 18 $$;

-- Keppandinn sjálfur hefur aðgang áfram, en aðgangur forráðamanns fellur niður þegar keppandi er orðinn fullorðinn
create function my_fighter(fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from fighter_users u join fighters f on f.id = u.fighter_id
     where u.fighter_id = fid and u.user_id = auth.uid() and (u.relation = 'self' or minor_year(f.birth_year))) $$;

-- Starfsfólk móts sér keppendur sem eru skráðir á mótið
create function staff_sees(fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from entries e join event_staff s on s.event_id = e.event_id
     where e.fighter_id = fid and s.user_id = auth.uid()) $$;

create function sees_fighter(fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_board() or my_fighter(fid) or staff_sees(fid)
     or exists (select 1 from fighters f where f.id = fid and in_club(f.club_id)) $$;

create function club_fighter(fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from fighters f where f.id = fid and in_club(f.club_id)) $$;

-- Læknir eða mótsstjóri skráir á keppanda sem var í bardaganum
create function medical_on_bout(bid uuid, fid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from bouts b join entries e on e.id in (b.red_entry, b.blue_entry)
     where b.id = bid and e.fighter_id = fid and (can_run(b.event_id) or is_doctor(b.event_id))) $$;

create function owns_entry(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from entries e where e.id = eid and (club_fighter(e.fighter_id) or my_fighter(e.fighter_id))) $$;

create function judges_bout(bid uuid, oid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select oid = my_official() and exists (select 1 from bout_officials bo join bouts b on b.id = bo.bout_id
     where bo.bout_id = bid and bo.official_id = oid and bo.position in ('j1','j2','j3') and b.status = 'live') $$;

create function bout_event(bid uuid) returns uuid language sql stable security definer set search_path = public as
$$ select event_id from bouts where id = bid $$;

create function entry_open(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from events where id = eid and status = 'open' and coalesce(entry_deadline, held_on) >= current_date) $$;

-- ---------- Reglur um keppendur ---------------------------------------------
create function shown_name(f fighters) returns text language sql stable security definer set search_path = public as
$$ select case when minor_year(f.birth_year) and not sees_fighter(f.id) then f.first_name
               else trim(f.first_name || ' ' || f.last_name) end $$;

create function suspended_until(fid uuid, d date) returns date language sql stable security definer set search_path = public as
$$ select max(until_date) from suspensions where fighter_id = fid and from_date <= d and until_date >= d $$;

-- Hvað vantar svo keppandi megi keppa á tilteknum degi? Tómt = allt í lagi.
create function fighter_issues(fid uuid, d date) returns text[] language plpgsql stable security definer set search_path = public as $$
declare f fighters; l licenses; r text[] := '{}';
begin
  select * into f from fighters where id = fid;
  if suspended_until(fid, d) is not null then r := r || 'suspended'::text; end if;
  if f.is_guest then return r; end if;
  select * into l from licenses where fighter_id = fid and status = 'approved' and valid_from <= d and valid_to >= d
    order by valid_to desc limit 1;
  if l.id is null then
    return r || case
      when exists (select 1 from licenses where fighter_id = fid and status = 'pending') then 'license_pending'
      when exists (select 1 from licenses where fighter_id = fid and status = 'approved') then 'license_expired'
      else 'no_license' end;
  end if;
  if l.medical_until is null then r := r || 'medical_missing'::text;
  elsif l.medical_until < d then r := r || 'medical_expired'::text; end if;
  if minor_year(f.birth_year) and not l.guardian_ok then r := r || 'consent_missing'::text; end if;
  return r;
end $$;

-- ---------- Triggerar -------------------------------------------------------
create function t_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.is_board and not new.is_board and (select count(*) from profiles where is_board) <= 1 then
    raise exception 'Að minnsta kosti einn þarf að vera í stjórn'; end if;
  return new;
end $$;
create trigger profile_guard before update on profiles for each row execute function t_profile();

create function t_fighter() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_board()
     and (new.club_id is distinct from old.club_id or new.is_guest <> old.is_guest or new.id <> old.id) then
    raise exception 'Aðeins stjórn getur flutt keppanda milli félaga';
  end if;
  new.first_name := trim(new.first_name); new.last_name := trim(new.last_name);
  return new;
end $$;
create trigger fighter_guard before insert or update on fighters for each row execute function t_fighter();

create function t_license() returns trigger language plpgsql security definer set search_path = public as $$
declare f fighters;
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    select * into f from fighters where id = new.fighter_id;
    if new.medical_until is null or new.medical_until < current_date then
      raise exception 'Gilt læknisvottorð vantar'; end if;
    if minor_year(f.birth_year) and not new.guardian_ok then
      raise exception 'Samþykki forráðamanns vantar'; end if;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.decided_by := auth.uid(); new.decided_at := now();
  end if;
  return new;
end $$;
create trigger license_guard before insert or update on licenses for each row execute function t_license();

create function t_entry() returns trigger language plpgsql security definer set search_path = public as $$
declare f fighters; e events; s date; i text[];
begin
  select * into f from fighters where id = new.fighter_id;
  select * into e from events where id = new.event_id;
  if e.status = 'done' and not is_board() then raise exception 'Mótinu er lokið'; end if;
  if tg_op = 'INSERT' then
    s := suspended_until(new.fighter_id, e.held_on);
    if s is not null then raise exception 'Keppandi er í keppnisbanni til %', to_char(s, 'DD.MM.YYYY'); end if;
    new.club_name := coalesce((select name from clubs where id = f.club_id), f.guest_club);
    if not can_run(new.event_id) then
      new.weight := null; new.weighed_at := null; new.weighed_by := null; new.guest_ok := false;
    end if;
  elsif new.event_id <> old.event_id or new.fighter_id <> old.fighter_id then
    raise exception 'Ekki er hægt að færa skráningu';
  end if;
  if new.weighed_at is not null and (tg_op = 'INSERT' or old.weighed_at is null) then
    if new.weight is null then raise exception 'Þyngd vantar'; end if;
    i := fighter_issues(new.fighter_id, e.held_on);
    if array_length(i, 1) > 0 then raise exception 'Keppandi má ekki keppa: %', array_to_string(i, ','); end if;
    if f.is_guest and not new.guest_ok then raise exception 'Staðfesta þarf pappíra gestakeppanda'; end if;
    new.weighed_by := auth.uid();
  end if;
  return new;
end $$;
create trigger entry_guard before insert or update on entries for each row execute function t_entry();

create function t_bout() returns trigger language plpgsql security definer set search_path = public as $$
declare e events; r entries; b entries;
begin
  select * into e from events where id = new.event_id;
  if e.status = 'done' and auth.uid() is not null and not is_board() then
    raise exception 'Mótinu er lokið. Stjórn þarf að leiðrétta úrslit'; end if;
  select * into r from entries where id = new.red_entry;
  select * into b from entries where id = new.blue_entry;
  if r.event_id <> new.event_id or b.event_id <> new.event_id then raise exception 'Keppendur eru ekki skráðir á mótið'; end if;
  if new.ring > e.rings or new.ring < 1 then raise exception 'Hringur % er ekki til á mótinu', new.ring; end if;
  if tg_op = 'UPDATE' and old.status = 'done' and new.status = 'done'
     and (new.red_entry, new.blue_entry) is distinct from (old.red_entry, old.blue_entry) then
    raise exception 'Opna þarf bardagann aftur til að skipta um keppanda'; end if;
  if new.status = 'live' and (tg_op = 'INSERT' or old.status <> 'live') then
    if r.weighed_at is null or b.weighed_at is null then raise exception 'Vigta þarf báða keppendur áður en bardagi hefst'; end if;
    if array_length(fighter_issues(r.fighter_id, e.held_on), 1) > 0
       or array_length(fighter_issues(b.fighter_id, e.held_on), 1) > 0 then
      raise exception 'Annar keppandinn hefur ekki leyfi til að keppa'; end if;
  end if;
  if new.status = 'done' then
    if (new.winner = 'draw' and new.method <> 'points') or (new.winner = 'nc') <> (new.method = 'nc') then
      raise exception 'Úrslit og aðferð passa ekki saman'; end if;
    if tg_op = 'INSERT' or old.status <> 'done' then new.finished_at := now(); end if;
    new.clock_ends_at := null; new.clock_left := null; new.phase := 'ready';
  else
    new.winner := null; new.method := null; new.end_round := null; new.end_time := ''; new.finished_at := null;
  end if;
  return new;
end $$;
create trigger bout_guard before insert or update on bouts for each row execute function t_bout();

-- KO og TKO fara sjálfkrafa í keppnisbók þess sem tapaði
create function t_bout_incident() returns trigger language plpgsql security definer set search_path = public as $$
declare loser uuid;
begin
  if tg_op = 'UPDATE' and (new.status, new.winner, new.method) is not distinct from (old.status, old.winner, old.method) then
    return null; end if;
  delete from incidents where bout_id = new.id and auto;
  if new.status = 'done' and new.method in ('ko','tko') and new.winner in ('red','blue') then
    select fighter_id into loser from entries where id = case new.winner when 'red' then new.blue_entry else new.red_entry end;
    insert into incidents (fighter_id, bout_id, happened_on, kind, auto)
      select loser, new.id, held_on, new.method, true from events where id = new.event_id;
  end if;
  return null;
end $$;
create trigger bout_incident after insert or update on bouts for each row execute function t_bout_incident();

-- Breytingasaga: hver breytti hverju og hvenær. Persónugögn eru ekki afrituð hingað.
create function t_audit() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb := '{}'; n jsonb := '{}'; d jsonb := '{}'; k text; rid text;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if n->k is distinct from o->k then
        d := d || jsonb_build_object(k, case when k in ('status','winner','method','until_date','valid_to','is_board','role','level')
                                             then jsonb_build_array(o->k, n->k) else '"breytt"'::jsonb end);
      end if;
    end loop;
    if d - array['clock_ends_at','clock_left','phase','current_round','seq'] = '{}' then return null; end if;
  end if;
  rid := coalesce(n->>'id', o->>'id', n->>'user_id', o->>'user_id', '');
  insert into audit_log (actor, tbl, row_id, action, detail) values (auth.uid(), tg_table_name, rid, lower(tg_op), d);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['profiles','clubs','club_members','fighters','licenses','officials','events','event_staff','bouts','incidents','suspensions','external_bouts'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function t_audit()', t);
  end loop;
end $$;

-- ---------- RLS -------------------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename in
    ('app_settings','profiles','clubs','club_members','fighters','fighter_users','fighter_claims','licenses','officials','official_courses','events',
     'event_staff','entries','bouts','bout_officials','scores','incidents','suspensions','external_bouts','book_issues','invites','audit_log') loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
revoke insert, update, delete on audit_log, book_issues, fighter_claims from authenticated;
-- Notandi má aðeins breyta eigin nafni. Stjórnaraðgangur fer eingöngu í gegnum set_board og boð.
revoke insert, update, delete on profiles from authenticated;
grant update (full_name) on profiles to authenticated;

create policy r on app_settings for select to authenticated using (true);
create policy w on app_settings for update to authenticated using (is_board()) with check (is_board());

create policy r on profiles for select to authenticated using (id = auth.uid() or is_board());
create policy u on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy r on clubs for select to authenticated using (status = 'approved' or is_board()
  or exists (select 1 from club_members m where m.club_id = id and m.user_id = auth.uid()));
create policy w on clubs for all to authenticated using (is_board()) with check (is_board());

create policy r on club_members for select to authenticated using (user_id = auth.uid() or is_board() or manages_club(club_id));
create policy w on club_members for all to authenticated using (is_board()) with check (is_board());
create policy d on club_members for delete to authenticated using (user_id = auth.uid() or manages_club(club_id));

create policy r on fighters for select to authenticated using (is_board() or in_club(club_id) or my_fighter(id) or staff_sees(id));
create policy i on fighters for insert to authenticated with check (is_board() or (in_club(club_id) and not is_guest));
create policy u on fighters for update to authenticated using (is_board() or in_club(club_id)) with check (is_board() or in_club(club_id));
create policy d on fighters for delete to authenticated using (is_board());

create policy r on fighter_users for select to authenticated using (user_id = auth.uid() or is_board() or club_fighter(fighter_id));
create policy d on fighter_users for delete to authenticated using (is_board() or club_fighter(fighter_id));

create policy r on fighter_claims for select to authenticated using (user_id = auth.uid() or is_board() or in_club(club_id));

create policy r on licenses for select to authenticated using (sees_fighter(fighter_id));
create policy i on licenses for insert to authenticated with check (is_board()
  or (club_fighter(fighter_id) and status = 'pending' and valid_from is null and valid_to is null and decided_by is null));
create policy u on licenses for update to authenticated using (is_board()) with check (is_board());
create policy d on licenses for delete to authenticated using (is_board() or (status = 'pending' and club_fighter(fighter_id)));

create policy r on officials for select to authenticated using (true);
create policy w on officials for all to authenticated using (is_board()) with check (is_board());
create policy r on official_courses for select to authenticated using (true);
create policy w on official_courses for all to authenticated using (is_board()) with check (is_board());

create policy r on events for select to authenticated using (status <> 'draft' or can_run(id));
create policy i on events for insert to authenticated with check (is_board());
create policy u on events for update to authenticated using (can_run(id)) with check (can_run(id));
create policy d on events for delete to authenticated using (is_board());

create policy r on event_staff for select to authenticated using (user_id = auth.uid() or can_run(event_id));
create policy w on event_staff for all to authenticated using (is_board()) with check (is_board());
create policy d on event_staff for delete to authenticated using (role = 'doctor' and can_run(event_id));

create policy r on entries for select to authenticated using (can_run(event_id) or is_doctor(event_id) or club_fighter(fighter_id) or my_fighter(fighter_id));
create policy i on entries for insert to authenticated with check (can_run(event_id) or (club_fighter(fighter_id) and entry_open(event_id)));
create policy u on entries for update to authenticated using (can_run(event_id)) with check (can_run(event_id));
create policy d on entries for delete to authenticated using (can_run(event_id) or (club_fighter(fighter_id) and entry_open(event_id)));

create policy r on bouts for select to authenticated using (can_run(event_id) or is_doctor(event_id) or judges_event(event_id) or owns_entry(red_entry) or owns_entry(blue_entry));
create policy w on bouts for all to authenticated using (can_run(event_id)) with check (can_run(event_id));

create policy r on bout_officials for select to authenticated using (can_run(bout_event(bout_id)) or is_doctor(bout_event(bout_id)) or judges_event(bout_event(bout_id)));
create policy w on bout_officials for all to authenticated using (can_run(bout_event(bout_id))) with check (can_run(bout_event(bout_id)));

create policy r on scores for select to authenticated using (official_id = my_official() or can_run(bout_event(bout_id)));
create policy i on scores for insert to authenticated with check (judges_bout(bout_id, official_id) or can_run(bout_event(bout_id)));
create policy u on scores for update to authenticated using (judges_bout(bout_id, official_id) or can_run(bout_event(bout_id)))
  with check (judges_bout(bout_id, official_id) or can_run(bout_event(bout_id)));
create policy d on scores for delete to authenticated using (can_run(bout_event(bout_id)));

create policy r on incidents for select to authenticated using (sees_fighter(fighter_id));
create policy i on incidents for insert to authenticated with check (not auto and (is_board()
  or (bout_id is null and source <> 'mtsi' and club_fighter(fighter_id))
  or medical_on_bout(bout_id, fighter_id)));
create policy u on incidents for update to authenticated using (is_board()) with check (is_board());
create policy d on incidents for delete to authenticated using (is_board() or (not auto and medical_on_bout(bout_id, fighter_id) and created_by = auth.uid()));

create policy r on suspensions for select to authenticated using (sees_fighter(fighter_id));
create policy i on suspensions for insert to authenticated with check (is_board() or medical_on_bout(bout_id, fighter_id));
create policy u on suspensions for update to authenticated using (is_board()) with check (is_board());
create policy d on suspensions for delete to authenticated using (is_board());

create policy r on external_bouts for select to authenticated using (sees_fighter(fighter_id));
create policy i on external_bouts for insert to authenticated with check (is_board() or (club_fighter(fighter_id) and status = 'pending'));
create policy u on external_bouts for update to authenticated using (is_board()) with check (is_board());
create policy d on external_bouts for delete to authenticated using (is_board() or (status = 'pending' and club_fighter(fighter_id)));

create policy r on book_issues for select to authenticated using (sees_fighter(fighter_id));

create policy r on invites for select to authenticated using (is_board() or created_by = auth.uid()
  or (kind in ('club_manager','coach') and manages_club(ref)) or (kind in ('fighter','guardian') and club_fighter(ref)));
create policy i on invites for insert to authenticated with check (claimed_at is null and (is_board()
  or (kind in ('club_manager','coach') and manages_club(ref))
  or (kind in ('fighter','guardian') and club_fighter(ref))
  or (kind = 'event_doctor' and can_run(ref))));
create policy d on invites for delete to authenticated using (is_board() or created_by = auth.uid());

create policy r on audit_log for select to authenticated using (is_board());

-- ---------- Innskráning og aðgangur -----------------------------------------
-- Kallað eftir hverja innskráningu: býr til notanda og virkjar boð á staðfest netfang.
create function sign_in(p_name text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare mail text; inv invites; meta text;
begin
  if auth.uid() is null then raise exception 'Innskráningu vantar'; end if;
  select lower(email), raw_user_meta_data->>'full_name' into mail, meta from auth.users
    where id = auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'Staðfesta þarf netfangið fyrst'; end if;
  insert into profiles (id, full_name, email)
    values (auth.uid(), left(coalesce(nullif(trim(p_name), ''), nullif(trim(meta), ''), split_part(mail, '@', 1)), 120), mail)
    on conflict (id) do nothing;
  for inv in select * from invites where email = mail and claimed_at is null for update loop
    case inv.kind
      when 'board' then
        update profiles set is_board = true where id = auth.uid();
      when 'club_manager', 'coach' then
        insert into club_members (club_id, user_id, role, status)
          values (inv.ref, auth.uid(), case inv.kind when 'coach' then 'coach' else 'manager' end, 'approved')
          on conflict (club_id, user_id) do update set role = excluded.role, status = 'approved';
      when 'official' then update officials set user_id = auth.uid() where id = inv.ref and user_id is null;
      when 'fighter', 'guardian' then
        insert into fighter_users (fighter_id, user_id, relation)
          values (inv.ref, auth.uid(), case inv.kind when 'guardian' then 'guardian' else 'self' end) on conflict do nothing;
      when 'event_manager', 'event_doctor' then
        insert into event_staff (event_id, user_id, role)
          values (inv.ref, auth.uid(), case inv.kind when 'event_doctor' then 'doctor' else 'manager' end) on conflict do nothing;
    end case;
    update invites set claimed_at = now() where id = inv.id;
  end loop;
  return me();
end $$;

create function set_board(uid uuid, yes boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_board() then raise exception 'Aðgang vantar'; end if;
  update profiles set is_board = yes where id = uid;
end $$;

create function me() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'email', p.email, 'board', p.is_board,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role,
        'status', case when c.status = 'approved' then m.status else c.status end) order by c.name)
      from club_members m join clubs c on c.id = m.club_id where m.user_id = p.id), '[]'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('event_id', s.event_id, 'role', s.role)) from event_staff s where s.user_id = p.id), '[]'),
    'official', my_official(),
    'fighters', coalesce((select jsonb_agg(u.fighter_id) from fighter_users u where u.user_id = p.id and my_fighter(u.fighter_id)), '[]'),
    'claims', coalesce((select jsonb_agg(c.name) from fighter_claims k join clubs c on c.id = k.club_id where k.user_id = p.id and k.status = 'pending'), '[]'))
  from profiles p where p.id = auth.uid() $$;

-- Nýr notandi sækir um aðgang að félagi, eða stofnar nýtt. Stjórn samþykkir.
create function request_club(p_club uuid, p_name text, p_location text, p_role text) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := p_club;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Innskráningu vantar'; end if;
  if (select count(*) from club_members where user_id = auth.uid() and status = 'pending') >= 3 then
    raise exception 'Þú átt þegar beiðnir sem bíða'; end if;
  if cid is null then
    insert into clubs (name, location) values (trim(p_name), coalesce(p_location, '')) returning id into cid;
  elsif not exists (select 1 from clubs where id = cid and status = 'approved') then raise exception 'Félag fannst ekki'; end if;
  insert into club_members (club_id, user_id, role) values (cid, auth.uid(), case p_role when 'manager' then 'manager' else 'coach' end);
exception when unique_violation then raise exception 'Félagið eða beiðnin er þegar til';
end $$;

-- Keppandi, 18 ára á árinu eða eldri, biður um aðgang. Félagið tengir hann við rétta skráningu.
create function request_fighter(p_club uuid, p_name text, p_year int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Innskráningu vantar'; end if;
  if p_year is null or extract(year from current_date)::int - p_year < 18 then
    raise exception 'Keppendur yngri en 18 ára fá aðgang hjá félaginu með samþykki forráðamanns'; end if;
  if (select count(*) from fighter_claims where user_id = auth.uid() and status = 'pending') >= 3 then raise exception 'Þú átt þegar beiðnir sem bíða'; end if;
  if not exists (select 1 from clubs where id = p_club and status = 'approved') then raise exception 'Félag fannst ekki'; end if;
  insert into fighter_claims (user_id, club_id, full_name, birth_year) values (auth.uid(), p_club, trim(p_name), p_year);
exception when unique_violation then raise exception 'Beiðnin er þegar hjá félaginu';
end $$;

create function decide_claim(p_claim uuid, p_fighter uuid) returns void language plpgsql security definer set search_path = public as $$
declare k fighter_claims; f fighters;
begin
  select * into k from fighter_claims where id = p_claim and status = 'pending' for update;
  if k.id is null or not (is_board() or in_club(k.club_id)) then raise exception 'Aðgang vantar'; end if;
  if p_fighter is null then update fighter_claims set status = 'rejected' where id = k.id; return; end if;
  select * into f from fighters where id = p_fighter;
  if f.club_id is distinct from k.club_id then raise exception 'Keppandinn er ekki í félaginu'; end if;
  if f.birth_year is distinct from k.birth_year then raise exception 'Fæðingarár passar ekki við skráningu keppandans'; end if;
  insert into fighter_users (fighter_id, user_id, relation) values (f.id, k.user_id, 'self') on conflict (fighter_id, user_id) do update set relation = 'self';
  update fighter_claims set status = 'approved' where id = k.id;
end $$;

create function claim_queue() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object('club', c.name, 'email', p.email,
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', trim(f.first_name || ' ' || f.last_name)) order by f.first_name)
      from fighters f where f.club_id = k.club_id and f.birth_year = k.birth_year), '[]')) order by k.created_at), '[]')
  from fighter_claims k join clubs c on c.id = k.club_id join profiles p on p.id = k.user_id
  where k.status = 'pending' and (is_board() or in_club(k.club_id)) $$;

-- ---------- Keppnisbók ------------------------------------------------------
create function fighter_history(fid uuid) returns table (
  held_on date, event_name text, event_id uuid, country text, sport text, opponent text, opponent_id uuid, opponent_club text,
  opponent_minor boolean, result text, method text, end_round int, class text, weight_class text, source text)
language sql stable security definer set search_path = public as $$
  select e.held_on, e.name, e.id, 'Ísland'::text, 'Muaythai'::text, shown_name(o), o.id, oe.club_name, minor_year(o.birth_year),
    case when b.winner = 'draw' then 'D' when b.winner = 'nc' then 'NC'
         when (b.winner = 'red') = (b.red_entry = me.id) then 'W' else 'L' end,
    b.method, b.end_round, b.class, b.weight_class, 'mtsi'::text
  from entries me
  join bouts b on me.id in (b.red_entry, b.blue_entry) and b.status = 'done'
  join entries oe on oe.id = case when b.red_entry = me.id then b.blue_entry else b.red_entry end
  join fighters o on o.id = oe.fighter_id
  join events e on e.id = b.event_id
  where me.fighter_id = fid
  union all
  select x.held_on, x.event_name, null, x.country, x.sport, x.opponent, null, '', false, x.result, x.method, x.end_round, '', '', 'external'
  from external_bouts x where x.fighter_id = fid and x.status = 'approved'
  order by 1 desc $$;

create function fighter_totals(fid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('w', count(*) filter (where result = 'W'), 'l', count(*) filter (where result = 'L'),
    'd', count(*) filter (where result = 'D'), 'bouts', count(*) filter (where result <> 'NC'),
    'ko', count(*) filter (where result = 'W' and method in ('ko','tko')))
  from fighter_history(fid) $$;

create function fighter_book(fid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare f fighters;
begin
  if not sees_fighter(fid) then raise exception 'Aðgang vantar'; end if;
  select * into f from fighters where id = fid;
  return jsonb_build_object(
    'fighter', to_jsonb(f) || jsonb_build_object('club', coalesce((select name from clubs where id = f.club_id), f.guest_club), 'minor', minor_year(f.birth_year)),
    'can_edit', is_board() or in_club(f.club_id),
    'issues', to_jsonb(fighter_issues(fid, current_date)),
    'suspended_until', suspended_until(fid, current_date),
    'totals', fighter_totals(fid),
    'history', coalesce((select jsonb_agg(to_jsonb(h)) from fighter_history(fid) h), '[]'),
    'licenses', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc) from licenses l where l.fighter_id = fid), '[]'),
    'incidents', coalesce((select jsonb_agg(to_jsonb(i) order by i.happened_on desc) from incidents i where i.fighter_id = fid), '[]'),
    'suspensions', coalesce((select jsonb_agg(to_jsonb(s) order by s.until_date desc) from suspensions s where s.fighter_id = fid), '[]'),
    'external', coalesce((select jsonb_agg(to_jsonb(x) order by x.held_on desc) from external_bouts x where x.fighter_id = fid and x.status <> 'approved'), '[]'));
end $$;

-- Útgáfa keppnisbókar: kóðinn í QR vísar á afrit af stöðunni eins og hún var við prentun
create function issue_book(fid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare c text; snap jsonb;
begin
  if not sees_fighter(fid) then raise exception 'Aðgang vantar'; end if;
  c := upper(substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 16));
  snap := jsonb_build_object('totals', fighter_totals(fid), 'last', (select max(held_on) from fighter_history(fid)));
  insert into book_issues (code, fighter_id, issued_by, snapshot) values (c, fid, auth.uid(), snap);
  return jsonb_build_object('code', c, 'issued_at', now());
end $$;

create function verify_book(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', shown_name(f), 'club', coalesce((select name from clubs where id = f.club_id), f.guest_club),
    'issued_at', b.issued_at, 'printed', b.snapshot, 'current', fighter_totals(f.id),
    'up_to_date', b.snapshot = jsonb_build_object('totals', fighter_totals(f.id), 'last', (select max(held_on) from fighter_history(f.id))),
    'license_valid', exists (select 1 from licenses l where l.fighter_id = f.id and l.status = 'approved' and current_date between l.valid_from and l.valid_to))
  from book_issues b join fighters f on f.id = b.fighter_id
  where b.code = upper(regexp_replace(p_code, '[^0-9A-Za-z]', '', 'g')) $$;


-- Listi fyrir stjórn og félög
create function fighter_list() returns table (id uuid, first_name text, last_name text, birth_year int, sex text, nationality text, club_id uuid, club text,
  weight numeric, class text, active boolean, is_guest boolean, minor boolean, issues text[], suspended_until date, license_to date, medical_to date, totals jsonb)
language sql stable security definer set search_path = public as $$
  select f.id, f.first_name, f.last_name, f.birth_year, f.sex, f.nationality, f.club_id, coalesce(c.name, f.guest_club), f.weight, f.class, f.active, f.is_guest,
    minor_year(f.birth_year), fighter_issues(f.id, current_date), suspended_until(f.id, current_date),
    (select max(valid_to) from licenses l where l.fighter_id = f.id and l.status = 'approved'),
    (select l.medical_until from licenses l where l.fighter_id = f.id and l.status = 'approved' order by l.valid_to desc limit 1),
    fighter_totals(f.id)
  from fighters f left join clubs c on c.id = f.club_id
  where is_board() or in_club(f.club_id) or my_fighter(f.id)
  order by f.first_name, f.last_name $$;

-- ---------- Mót -------------------------------------------------------------
create function event_entries(eid uuid) returns table (id uuid, fighter_id uuid, name text, birth_year int, age int, minor boolean, sex text, nationality text, club text,
  class text, weight_class text, listed_weight numeric, weight numeric, weighed_at timestamptz, is_guest boolean, guest_ok boolean,
  issues text[], suspended_until date, medical_to date, totals jsonb, last_ko date, mine boolean)
language sql stable security definer set search_path = public as $$
  select n.id, f.id, trim(f.first_name || ' ' || f.last_name), f.birth_year, extract(year from e.held_on)::int - f.birth_year, minor_year(f.birth_year), f.sex, f.nationality, n.club_name,
    n.class, n.weight_class, f.weight, n.weight, n.weighed_at, f.is_guest, n.guest_ok,
    fighter_issues(f.id, e.held_on), suspended_until(f.id, e.held_on),
    (select l.medical_until from licenses l where l.fighter_id = f.id and l.status = 'approved' order by l.valid_to desc limit 1),
    fighter_totals(f.id), (select max(happened_on) from incidents i where i.fighter_id = f.id), club_fighter(f.id)
  from entries n join events e on e.id = n.event_id join fighters f on f.id = n.fighter_id
  where n.event_id = eid and (can_run(eid) or is_doctor(eid) or club_fighter(f.id) or my_fighter(f.id))
  order by f.birth_year desc, coalesce(n.weight, f.weight) $$;

-- Mótsstjóri getur skráð keppendur úr öllum félögum
create function event_candidates(eid uuid) returns table (id uuid, name text, club text, class text, weight numeric, birth_year int)
language sql stable security definer set search_path = public as $$
  select f.id, trim(f.first_name || ' ' || f.last_name), c.name, f.class, f.weight, f.birth_year
  from fighters f join clubs c on c.id = f.club_id
  where f.active and (can_run(eid) or in_club(f.club_id)) and not exists (select 1 from entries n where n.event_id = eid and n.fighter_id = f.id)
  order by 2 $$;

create function add_guest(eid uuid, p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid; nid uuid;
begin
  if not can_run(eid) then raise exception 'Aðgang vantar'; end if;
  insert into fighters (first_name, last_name, birth_year, sex, nationality, guest_club, is_guest, weight, class)
    values (p->>'first_name', coalesce(p->>'last_name', ''), (p->>'birth_year')::int, p->>'sex', upper(p->>'nationality'), coalesce(p->>'club', ''), true, (p->>'weight')::numeric, p->>'class')
    returning id into fid;
  insert into entries (event_id, fighter_id, class, weight_class) values (eid, fid, p->>'class', coalesce(p->>'weight_class', '')) returning id into nid;
  return nid;
end $$;

-- pub = opinber birting (skjár í sal, prentuð skrá): börn aldrei með fullu nafni, sama hver er innskráður
create function bout_json(b bouts, pub boolean default false) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', b.id, 'seq', b.seq, 'ring', b.ring, 'class', b.class, 'weight_class', b.weight_class, 'rounds', b.rounds, 'round_secs', b.round_secs, 'rest_secs', b.rest_secs,
    'status', b.status, 'current_round', b.current_round, 'phase', b.phase, 'clock_ends_at', b.clock_ends_at, 'clock_left', b.clock_left,
    'winner', b.winner, 'end_round', b.end_round, 'end_time', b.end_time,
    -- aðferð er ekki birt opinberlega þegar barn á í hlut
    'method', case when (minor_year(rf.birth_year) or minor_year(bf.birth_year)) and (pub or not (sees_fighter(rf.id) or sees_fighter(bf.id) or judges_event(b.event_id))) then null else b.method end,
    'red', jsonb_build_object('entry', b.red_entry, 'id', case when rf.is_guest then null else rf.id end, 'name', case when pub and minor_year(rf.birth_year) then rf.first_name when judges_event(b.event_id) then trim(rf.first_name || ' ' || rf.last_name) else shown_name(rf) end, 'club', re.club_name),
    'blue', jsonb_build_object('entry', b.blue_entry, 'id', case when bf.is_guest then null else bf.id end, 'name', case when pub and minor_year(bf.birth_year) then bf.first_name when judges_event(b.event_id) then trim(bf.first_name || ' ' || bf.last_name) else shown_name(bf) end, 'club', be.club_name))
  from entries re join fighters rf on rf.id = re.fighter_id, entries be join fighters bf on bf.id = be.fighter_id
  where re.id = b.red_entry and be.id = b.blue_entry $$;

-- Heimasvæði keppanda eða forráðamanns: staða, gildistími og næstu mót
create function my_books() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', trim(f.first_name || ' ' || f.last_name), 'club', c.name, 'relation', u.relation,
    'issues', to_jsonb(fighter_issues(f.id, current_date)), 'suspended_until', suspended_until(f.id, current_date), 'totals', fighter_totals(f.id),
    'license_to', (select max(valid_to) from licenses l where l.fighter_id = f.id and l.status = 'approved'),
    'medical_to', (select l.medical_until from licenses l where l.fighter_id = f.id and l.status = 'approved' order by l.valid_to desc limit 1),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('event_id', e.id, 'event', e.name, 'held_on', e.held_on, 'starts_at', e.starts_at, 'location', e.location,
        'weight', case when n.weighed_at is not null then n.weight end,
        'bout', (select bout_json(b) from bouts b where n.id in (b.red_entry, b.blue_entry) and b.status in ('planned','live') and e.sheet_published limit 1)) order by e.held_on)
      from entries n join events e on e.id = n.event_id where n.fighter_id = f.id and e.status <> 'done' and e.held_on >= current_date), '[]')) order by u.relation desc, f.first_name), '[]')
  from fighter_users u join fighters f on f.id = u.fighter_id left join clubs c on c.id = f.club_id
  where u.user_id = auth.uid() and my_fighter(f.id) $$;

create function event_officials(eid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('bout_id', bo.bout_id, 'position', bo.position, 'official_id', o.id, 'name', o.name)
    order by array_position(array['referee','j1','j2','j3','timekeeper'], bo.position)), '[]')
  from bout_officials bo join bouts b on b.id = bo.bout_id join officials o on o.id = bo.official_id
  where b.event_id = eid and (can_run(eid) or is_doctor(eid) or judges_event(eid)) $$;

create function public_events() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'held_on', held_on, 'starts_at', starts_at, 'location', location, 'status', status,
    'entry_deadline', entry_deadline, 'sheet_published', sheet_published) order by held_on desc), '[]') from events where status <> 'draft' $$;

create function public_event(eid uuid, pub boolean default false) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'held_on', e.held_on, 'starts_at', e.starts_at, 'location', e.location, 'status', e.status, 'info', e.info,
    'rings', e.rings, 'entry_deadline', e.entry_deadline, 'sheet_published', e.sheet_published, 'now', clock_timestamp(),
    'bouts', case when e.sheet_published or can_run(e.id) or is_doctor(e.id) or judges_event(e.id)
      then coalesce((select jsonb_agg(bout_json(b, pub) order by b.ring, b.seq) from bouts b where b.event_id = e.id and b.status <> 'cancelled'), '[]') else '[]' end)
  from events e where e.id = eid and (e.status <> 'draft' or can_run(e.id)) $$;

create function public_fighters(q text default '') returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r->>'name'), '[]') from (
    select jsonb_build_object('id', f.id, 'name', case when minor_year(f.birth_year) then f.first_name else trim(f.first_name || ' ' || f.last_name) end,
      'club', c.name, 'minor', minor_year(f.birth_year), 'totals', fighter_totals(f.id)) r
    from fighters f join clubs c on c.id = f.club_id
    where not f.is_guest and (not minor_year(f.birth_year) or (select (data->>'show_minors')::boolean from app_settings))
      and exists (select 1 from fighter_history(f.id))
      and (coalesce(trim(q), '') = '' or c.name ilike '%' || trim(q) || '%'
        or case when minor_year(f.birth_year) then f.first_name else f.first_name || ' ' || f.last_name end ilike '%' || trim(q) || '%')
    order by f.first_name limit 200) s $$;

create function public_fighter(fid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', f.id, 'name', case when minor_year(f.birth_year) then f.first_name else trim(f.first_name || ' ' || f.last_name) end,
    'club', c.name, 'minor', minor_year(f.birth_year), 'class', case when minor_year(f.birth_year) then null else f.class end, 'totals', fighter_totals(f.id),
    'history', coalesce((select jsonb_agg(jsonb_build_object('held_on', h.held_on, 'event', h.event_name, 'event_id', h.event_id, 'sport', h.sport, 'country', h.country,
        'opponent', case when h.source = 'external' and minor_year(f.birth_year) then '' else h.opponent end, 'opponent_club', h.opponent_club, 'result', h.result,
        'method', case when minor_year(f.birth_year) or h.opponent_minor then null else h.method end, 'round', h.end_round)) from fighter_history(f.id) h), '[]'))
  from fighters f join clubs c on c.id = f.club_id
  where f.id = fid and not f.is_guest and exists (select 1 from fighter_history(f.id))
    and (not minor_year(f.birth_year) or (select (data->>'show_minors')::boolean from app_settings)) $$;

create function app_config() returns jsonb language sql stable security definer set search_path = public as $$ select data from app_settings $$;

create function club_names() returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]') from clubs where status = 'approved' $$;

-- ---------- Dómarar ---------------------------------------------------------
create function judge_bouts() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(bout_json(b) || jsonb_build_object('position', bo.position, 'event_id', e.id, 'event', e.name, 'held_on', e.held_on,
    'scores', coalesce((select jsonb_agg(jsonb_build_object('round', s.round, 'red', s.red, 'blue', s.blue) order by s.round) from scores s where s.bout_id = b.id and s.official_id = bo.official_id), '[]'))
    order by e.held_on desc, b.ring, b.seq), '[]')
  from bout_officials bo join bouts b on b.id = bo.bout_id join events e on e.id = b.event_id
  where bo.official_id = my_official() and b.status <> 'cancelled' $$;

create function official_history(oid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_board() and oid is distinct from my_official() then raise exception 'Aðgang vantar'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('held_on', e.held_on, 'event', e.name, 'event_id', e.id, 'position', bo.position, 'bout', bout_json(b)) order by e.held_on desc, b.seq), '[]')
    from bout_officials bo join bouts b on b.id = bo.bout_id join events e on e.id = b.event_id where bo.official_id = oid and b.status = 'done');
end $$;

-- ---------- Stjórn ----------------------------------------------------------
create function board_queue() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_board() then raise exception 'Aðgang vantar'; end if;
  return jsonb_build_object(
    'clubs', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from clubs c where c.status = 'pending'), '[]'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('club_id', m.club_id, 'user_id', m.user_id, 'role', m.role, 'name', p.full_name, 'email', p.email, 'club', c.name) order by m.created_at)
      from club_members m join profiles p on p.id = m.user_id join clubs c on c.id = m.club_id where m.status = 'pending' and c.status = 'approved'), '[]'),
    'licenses', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('name', trim(f.first_name || ' ' || f.last_name), 'birth_year', f.birth_year, 'minor', minor_year(f.birth_year), 'class', f.class, 'club', c.name) order by l.created_at)
      from licenses l join fighters f on f.id = l.fighter_id left join clubs c on c.id = f.club_id where l.status = 'pending'), '[]'),
    'claims', claim_queue(),
    'external', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('name', trim(f.first_name || ' ' || f.last_name), 'club', c.name) order by x.created_at)
      from external_bouts x join fighters f on f.id = x.fighter_id left join clubs c on c.id = f.club_id where x.status = 'pending'), '[]'));
end $$;

create function incident_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_board() then raise exception 'Aðgang vantar'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('name', trim(f.first_name || ' ' || f.last_name), 'club', coalesce(c.name, f.guest_club),
      'event', (select e.name from bouts b join events e on e.id = b.event_id where b.id = i.bout_id), 'suspended_until', suspended_until(f.id, current_date)) order by i.happened_on desc), '[]')
    from incidents i join fighters f on f.id = i.fighter_id left join clubs c on c.id = f.club_id);
end $$;

-- Beiðni um eyðingu: persónugögn fara, úrslit mótherja haldast
create function anonymize_fighter(fid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_board() then raise exception 'Aðgang vantar'; end if;
  delete from licenses where fighter_id = fid; delete from incidents where fighter_id = fid; delete from suspensions where fighter_id = fid;
  delete from external_bouts where fighter_id = fid; delete from book_issues where fighter_id = fid; delete from fighter_users where fighter_id = fid;
  delete from invites where kind in ('fighter','guardian') and ref = fid;
  update fighters set first_name = 'Eytt', last_name = '', birth_year = null, weight = null, active = false, is_guest = true, guest_club = '', nationality = 'ISL' where id = fid;
end $$;

-- ---------- Réttindi á föllum -----------------------------------------------
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           join pg_language l on l.oid = p.prolang where n.nspname = 'public' and l.lanname in ('sql','plpgsql') and p.proowner = (select oid from pg_roles where rolname = current_user) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname in ('public_events','public_event','public_fighters','public_fighter','verify_book','app_config') then
      execute format('grant execute on function %s to anon, authenticated', r.sig);
    elsif r.proname not like 't\_%' and r.proname not in ('fighter_history','fighter_totals','fighter_issues','suspended_until','bout_json','shown_name') then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- ---------- Upphafsgögn -----------------------------------------------------
-- Flokkar og viðmið eru drög sem stjórn stillir í kerfinu undir Stillingar.
insert into app_settings (data) values ('{
  "show_minors": true,
  "license_months": 12,
  "pairing": {"max_weight": 3, "max_age": 2, "max_bouts": 5},
  "classes": [{"code":"C","rounds":3,"secs":120,"rest":60},{"code":"B","rounds":3,"secs":120,"rest":60},{"code":"A","rounds":3,"secs":180,"rest":60},{"code":"Unglingar","rounds":3,"secs":120,"rest":60}],
  "ages": [{"name":"10-11 ára","min":10,"max":11,"secs":60},{"name":"12-13 ára","min":12,"max":13,"secs":90},{"name":"14-15 ára","min":14,"max":15,"secs":120},{"name":"16-17 ára","min":16,"max":17,"secs":120},{"name":"Fullorðnir","min":18,"max":40,"secs":0}],
  "weights": [32,34,36,38,40,42,45,48,51,54,57,60,63.5,67,71,75,81,86,91]
}');
insert into clubs (name, location, status) values
  ('Imperium Fight Club','Kópavogur','approved'), ('VBC Bardagaklúbbur','Kópavogur','approved'), ('RVK MMA','Reykjavík','approved'),
  ('Vargr MMA','Hveragerði','approved'), ('Mjölnir MMA','Reykjavík','approved');

-- Fyrsti stjórnandinn: sá sem nýskráir sig með þessu netfangi fær stjórnaraðgang.
insert into invites (email, kind) values ('mtsi@mtsi.is', 'board');
