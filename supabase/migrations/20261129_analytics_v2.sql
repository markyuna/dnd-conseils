-- Analytics v2 : canaux d'acquisition, temps passé, profondeur de lecture,
-- sessions (visites), filtres, temps réel et parcours des dernières visites.
-- À exécuter après les migrations du 22/11/2026.

-- 1) Nouvelles colonnes ------------------------------------------------------

alter table public.analytics_events
  add column if not exists pv_id      uuid,
  add column if not exists duration_s integer,
  add column if not exists scroll_pct smallint,
  add column if not exists channel    text;

create unique index if not exists analytics_events_pv_id_idx
  on public.analytics_events (pv_id) where pv_id is not null;
create index if not exists analytics_events_visitor_idx
  on public.analytics_events (visitor_hash, created_at);

-- Canal des données déjà collectées (déduit de l'ancienne colonne "source").
update public.analytics_events set channel = case
  when source in ('Google','Bing','DuckDuckGo','Qwant','Ecosia','Yahoo','Brave') then 'Recherche naturelle'
  when source in ('Instagram','Facebook','LinkedIn','X / Twitter','YouTube','TikTok','Pinterest','WhatsApp','Messenger') then 'Réseaux sociaux'
  when source = 'Email' then 'Email'
  when source = 'Autre site' then 'Sites référents'
  when utm_source is not null or utm_campaign is not null then 'Campagnes'
  else 'Accès direct'
end
where channel is null;

-- 2) Vue d'ensemble filtrable ----------------------------------------------
-- Une "visite" = suite de pages d'un même visiteur sans pause de plus de 30 min.
-- Le canal d'une visite est celui de sa page d'entrée.

create or replace function public.analytics_overview(
  p_from    timestamptz,
  p_to      timestamptz,
  p_bucket  text default 'day',
  p_device  text default null,
  p_country text default null,
  p_channel text default null
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with
params as (
  select case when p_bucket = 'hour' then 'hour' else 'day' end as bucket
),
allpv as (
  select * from analytics_events
  where event_type = 'pageview' and created_at >= p_from and created_at < p_to
),
pvf as (
  select * from allpv
  where (p_device is null or device = p_device)
    and (p_country is null or country = p_country)
),
flagged as (
  select pvf.*,
         case when lag(created_at) over w is null
                or created_at - lag(created_at) over w > interval '30 minutes'
              then 1 else 0 end as is_new
  from pvf
  window w as (partition by visitor_hash order by created_at, id)
),
numbered as (
  select flagged.*,
         sum(is_new) over (partition by visitor_hash order by created_at, id
                           rows unbounded preceding) as sn
  from flagged
),
firsts as (
  select distinct on (visitor_hash, sn)
         visitor_hash, sn, created_at as started, path as entry_path,
         coalesce(nullif(channel, 'Interne'), 'Accès direct') as channel,
         case when channel = 'Interne' then 'Direct' else coalesce(source, 'Direct') end as source,
         case when channel = 'Interne' then null else referrer_host end as referrer_host,
         utm_source, utm_medium, utm_campaign,
         country, region, city, device, browser, os, language
  from numbered
  order by visitor_hash, sn, created_at, id
),
lasts as (
  select distinct on (visitor_hash, sn)
         visitor_hash, sn, path as exit_path, created_at as ended
  from numbered
  order by visitor_hash, sn, created_at desc, id desc
),
aggs as (
  select visitor_hash, sn, count(*) as pages, coalesce(sum(duration_s), 0) as dur
  from numbered group by visitor_hash, sn
),
sess as (
  select f.*, l.exit_path, l.ended, a.pages, a.dur
  from firsts f
  join lasts l using (visitor_hash, sn)
  join aggs  a using (visitor_hash, sn)
  where p_channel is null or f.channel = p_channel
),
pvs as (
  select n.* from numbered n join sess s using (visitor_hash, sn)
),
evs as (
  select e.* from analytics_events e
  where e.event_type = 'event' and e.created_at >= p_from and e.created_at < p_to
    and (p_device  is null or e.device  = p_device)
    and (p_country is null or e.country = p_country)
    and (p_channel is null or exists (
          select 1 from sess s
          where s.visitor_hash = e.visitor_hash
            and e.created_at >= s.started
            and e.created_at <= s.ended + interval '30 minutes'))
),
sess_c as (
  select s.*,
         exists (
           select 1 from evs e
           where e.event_name = 'lead_submitted'
             and e.visitor_hash = s.visitor_hash
             and e.created_at >= s.started
             and e.created_at <= s.ended + interval '30 minutes'
         ) as has_lead
  from sess s
),
-- Séries temporelles (heure de Paris)
buckets as (
  select g as t
  from params,
       generate_series(
         date_trunc(params.bucket, p_from at time zone 'Europe/Paris'),
         date_trunc(params.bucket, (p_to - interval '1 second') at time zone 'Europe/Paris'),
         ('1 ' || params.bucket)::interval
       ) g
),
s_by_bucket as (
  select date_trunc((select bucket from params), started at time zone 'Europe/Paris') as t,
         count(distinct visitor_hash) as visitors, count(*) as visits
  from sess_c group by 1
),
pv_by_bucket as (
  select date_trunc((select bucket from params), created_at at time zone 'Europe/Paris') as t,
         count(*) as pageviews
  from pvs group by 1
),
-- Tableaux par dimension (une ligne par visite et par dimension)
dimrows as (
  select d.dim, d.label, s.visitor_hash, s.pages, s.dur, s.has_lead
  from sess_c s
  cross join lateral (values
    ('channel',      s.channel),
    ('source',       s.source),
    ('referrer',     s.referrer_host),
    ('utm_source',   s.utm_source),
    ('utm_medium',   s.utm_medium),
    ('utm_campaign', s.utm_campaign),
    ('country',      coalesce(s.country, '??')),
    ('region',       case when s.region is not null then concat_ws('|', s.region, s.country) end),
    ('city',         case when s.city   is not null then concat_ws('|', s.city,   s.country) end),
    ('device',       coalesce(s.device,  'inconnu')),
    ('browser',      coalesce(s.browser, 'inconnu')),
    ('os',           coalesce(s.os,      'inconnu')),
    ('language',     coalesce(s.language, '??'))
  ) as d(dim, label)
  where d.label is not null
),
dimagg as (
  select dim, label,
         count(distinct visitor_hash) as visitors,
         count(*) as visits,
         round(100.0 * count(*) filter (where pages = 1) / count(*), 1) as bounce,
         count(*) filter (where has_lead) as leads,
         round(avg(dur) filter (where dur > 0)) as avg_duration,
         row_number() over (partition by dim
                            order by count(distinct visitor_hash) desc, count(*) desc, label) as rn
  from dimrows
  group by dim, label
),
dims_json as (
  select coalesce(jsonb_object_agg(dim, arr), '{}'::jsonb) as j
  from (
    select dim, jsonb_agg(jsonb_build_object(
             'label', label, 'visitors', visitors, 'visits', visits,
             'bounce', bounce, 'leads', leads, 'avg_duration', avg_duration
           ) order by rn) as arr
    from dimagg where rn <= 30
    group by dim
  ) x
),
page_stats as (
  select path,
         count(*) as views,
         count(distinct visitor_hash) as visitors,
         round(avg(duration_s) filter (where duration_s > 0)) as avg_time,
         round(avg(scroll_pct) filter (where scroll_pct is not null)) as avg_scroll
  from pvs group by path
),
event_rows as (
  select event_name, count(*) as total, count(distinct visitor_hash) as visitors
  from evs group by event_name
)
select jsonb_build_object(
  'bucket', (select bucket from params),

  'kpis', (
    select jsonb_build_object(
      'visitors',        count(distinct visitor_hash),
      'visits',          count(*),
      'pageviews',       (select count(*) from pvs),
      'pages_per_visit', coalesce(round(avg(pages), 2), 0),
      'avg_duration',    coalesce(round(avg(dur) filter (where dur > 0)), 0),
      'bounce_rate',     case when count(*) = 0 then 0
                              else round(100.0 * count(*) filter (where pages = 1) / count(*), 1) end,
      'lead_visits',     count(*) filter (where has_lead),
      'conversion_rate', case when count(*) = 0 then 0
                              else round(100.0 * count(*) filter (where has_lead) / count(*), 2) end
    )
    from sess_c
  ),

  'series', (
    select coalesce(jsonb_agg(jsonb_build_object(
             't', b.t,
             'visitors',  coalesce(s.visitors, 0),
             'visits',    coalesce(s.visits, 0),
             'pageviews', coalesce(p.pageviews, 0)
           ) order by b.t), '[]'::jsonb)
    from buckets b
    left join s_by_bucket  s on s.t = b.t
    left join pv_by_bucket p on p.t = b.t
  ),

  'heatmap', (
    select coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'hour', h, 'visits', n)), '[]'::jsonb)
    from (
      select extract(isodow from started at time zone 'Europe/Paris')::int as dow,
             extract(hour   from started at time zone 'Europe/Paris')::int as h,
             count(*) as n
      from sess_c group by 1, 2
    ) x
  ),

  'dims', (select j from dims_json),

  'top_pages', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', path, 'views', views, 'visitors', visitors,
             'avg_time', avg_time, 'avg_scroll', avg_scroll
           ) order by views desc, path), '[]'::jsonb)
    from (select * from page_stats order by views desc, path limit 30) x
  ),

  'entry_pages', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', entry_path, 'visits', n, 'bounce', bounce, 'leads', leads
           ) order by n desc, entry_path), '[]'::jsonb)
    from (
      select entry_path, count(*) as n,
             round(100.0 * count(*) filter (where pages = 1) / count(*), 1) as bounce,
             count(*) filter (where has_lead) as leads
      from sess_c group by entry_path order by n desc, entry_path limit 30
    ) x
  ),

  'exit_pages', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', exit_path, 'exits', n, 'exit_rate', rate
           ) order by n desc, exit_path), '[]'::jsonb)
    from (
      select s.exit_path, count(*) as n,
             round(100.0 * count(*) / nullif(max(ps.views), 0), 1) as rate
      from sess_c s left join page_stats ps on ps.path = s.exit_path
      group by s.exit_path order by n desc, s.exit_path limit 30
    ) x
  ),

  'events', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', er.event_name, 'total', er.total, 'visitors', er.visitors,
             'pages', (
               select coalesce(jsonb_agg(jsonb_build_object('label', path, 'total', n) order by n desc, path), '[]'::jsonb)
               from (select path, count(*) as n from evs
                     where evs.event_name = er.event_name
                     group by path order by n desc, path limit 8) p
             )
           ) order by er.total desc, er.event_name), '[]'::jsonb)
    from event_rows er
  ),

  'funnel', jsonb_build_array(
    jsonb_build_object('step', 'visitors', 'label', 'Visiteurs',
      'visitors', (select count(distinct visitor_hash) from sess_c)),
    jsonb_build_object('step', 'devis_page', 'label', 'Page /devis vue',
      'visitors', (select count(distinct visitor_hash) from pvs where path = '/devis')),
    jsonb_build_object('step', 'quote_started', 'label', 'Devis démarré',
      'visitors', (select count(distinct visitor_hash) from evs where event_name = 'quote_started')),
    jsonb_build_object('step', 'lead_submitted', 'label', 'Demande envoyée',
      'visitors', (select count(distinct visitor_hash) from evs where event_name = 'lead_submitted'))
  ),

  'options', jsonb_build_object(
    'countries', (
      select coalesce(jsonb_agg(country order by n desc, country), '[]'::jsonb)
      from (select country, count(distinct visitor_hash) as n from allpv
            where country is not null group by country order by n desc, country limit 40) x
    ),
    'devices', (
      select coalesce(jsonb_agg(device order by device), '[]'::jsonb)
      from (select distinct device from allpv where device is not null) x
    )
  )
);
$$;

-- 3) Temps réel ---------------------------------------------------------------

create or replace function public.analytics_realtime()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with
recent as (
  select * from analytics_events
  where event_type = 'pageview' and created_at >= now() - interval '30 minutes'
),
active as (
  select distinct on (visitor_hash) *
  from recent
  where created_at >= now() - interval '5 minutes'
  order by visitor_hash, created_at desc, id desc
),
mins as (
  select generate_series(date_trunc('minute', now()) - interval '29 minutes',
                         date_trunc('minute', now()), interval '1 minute') as m
)
select jsonb_build_object(
  'now', now(),
  'active', (select count(*) from active),
  'per_minute', (
    select jsonb_agg(jsonb_build_object(
             't', m,
             'pageviews', (select count(*) from recent r where date_trunc('minute', r.created_at) = mins.m)
           ) order by m)
    from mins
  ),
  'pages', (
    select coalesce(jsonb_agg(jsonb_build_object('label', path, 'visitors', n) order by n desc, path), '[]'::jsonb)
    from (select path, count(*) as n from active group by path order by n desc, path limit 10) x
  ),
  'visitors', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'path', path, 'at', created_at, 'country', country, 'city', city,
             'device', device, 'browser', browser, 'os', os
           ) order by created_at desc), '[]'::jsonb)
    from (select * from active order by created_at desc limit 15) x
  )
);
$$;

-- 4) Dernières visites avec leur parcours page par page -----------------------

create or replace function public.analytics_recent_visits(p_limit integer default 25)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with
pv as (
  select * from analytics_events
  where event_type = 'pageview' and created_at >= now() - interval '7 days'
),
flagged as (
  select pv.*,
         case when lag(created_at) over w is null
                or created_at - lag(created_at) over w > interval '30 minutes'
              then 1 else 0 end as is_new
  from pv
  window w as (partition by visitor_hash order by created_at, id)
),
numbered as (
  select flagged.*,
         sum(is_new) over (partition by visitor_hash order by created_at, id
                           rows unbounded preceding) as sn
  from flagged
),
sess as (
  select visitor_hash, sn, min(created_at) as started, max(created_at) as ended
  from numbered
  group by visitor_hash, sn
  order by max(created_at) desc
  limit greatest(1, least(coalesce(p_limit, 25), 100))
)
select coalesce(jsonb_agg(v order by (v->>'ended')::timestamptz desc), '[]'::jsonb)
from (
  select jsonb_build_object(
    'started', s.started,
    'ended',   s.ended,
    'country', f.country, 'region', f.region, 'city', f.city,
    'device',  f.device,  'browser', f.browser, 'os', f.os, 'language', f.language,
    'channel', coalesce(nullif(f.channel, 'Interne'), 'Accès direct'),
    'source',  case when f.channel = 'Interne' then 'Direct' else f.source end,
    'referrer', case when f.channel = 'Interne' then null else f.referrer_host end,
    'utm_campaign', f.utm_campaign,
    'pages', (
      select jsonb_agg(jsonb_build_object(
               'path', n.path, 'at', n.created_at,
               'duration', n.duration_s, 'scroll', n.scroll_pct
             ) order by n.created_at, n.id)
      from numbered n where n.visitor_hash = s.visitor_hash and n.sn = s.sn
    ),
    'events', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'name', e.event_name, 'at', e.created_at, 'path', e.path
             ) order by e.created_at), '[]'::jsonb)
      from analytics_events e
      where e.event_type = 'event'
        and e.visitor_hash = s.visitor_hash
        and e.created_at >= s.started
        and e.created_at <= s.ended + interval '30 minutes'
    )
  ) as v
  from sess s
  cross join lateral (
    select * from numbered n
    where n.visitor_hash = s.visitor_hash and n.sn = s.sn
    order by n.created_at, n.id limit 1
  ) f
) x;
$$;

-- 5) Droits : uniquement côté serveur (service role) --------------------------

revoke all on function public.analytics_overview(timestamptz, timestamptz, text, text, text, text) from public, anon, authenticated;
revoke all on function public.analytics_realtime() from public, anon, authenticated;
revoke all on function public.analytics_recent_visits(integer) from public, anon, authenticated;
grant execute on function public.analytics_overview(timestamptz, timestamptz, text, text, text, text) to service_role;
grant execute on function public.analytics_realtime() to service_role;
grant execute on function public.analytics_recent_visits(integer) to service_role;

notify pgrst, 'reload schema';
