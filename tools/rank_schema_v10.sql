-- v10 (2026-12-23): 랭킹에서 삭제된 사람의 안내 기록(removed_notes) 보관 규칙
--  - 본인이 삭제 안내를 한 번 받으면 그 기록을 바로 지움
--  - 안내를 안 받은 기록도 삭제한 날부터 30일이 지나면 지움
--    (누군가 랭킹 상태를 확인할 때 같이 정리. 정해진 시각에 도는 방식이 아님)
--  - 기록을 지우려면 함수가 쓰기를 해야 해서 STABLE을 뗌(VOLATILE)
-- 사이트(rank.js)는 그대로: 안내를 한 번 창으로 보여 주고, 다음에 열면 '랭킹에 아직 안 올렸어요'로 돌아감
create or replace function public.my_status(p_token text)
 returns table(status text, nickname text, server text, cp bigint, memo text, upd_status text, upd_cp bigint, upd_memo text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare h text := encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
begin
  -- 랭킹에서 삭제된 사람의 안내 기록(removed_notes)은 30일이 지나면 지움(가끔씩 정리)
  if random() < 0.05 then
    delete from public.removed_notes x where x.at < now() - interval '30 days';
  end if;
  return query
  select case when p.hidden then 'hidden' else 'approved' end::text, p.nickname, p.server, p.cp,
         case when p.hidden then p.hide_reason else null end::text, l.status, l.cp, l.memo
  from public.player_secrets s join public.players p on p.id = s.player_id
  left join lateral (
    select c.status, c.cp, c.memo from public.cp_history c where c.player_id = p.id order by c.created_at desc limit 1) l on true
  where s.token_hash = h;
  if found then return; end if;
  return query
  select a.status, a.nickname, a.server, a.cp, a.memo, null::text, null::bigint, null::text
  from public.applications a
  where a.token_hash = h
    and not (a.status = 'rejected' and (
      exists (select 1 from public.applications b where lower(b.nickname) = lower(a.nickname) and b.created_at > a.created_at)
      or exists (select 1 from public.players q where lower(q.nickname) = lower(a.nickname))))
  order by a.created_at desc limit 1;
  if found then return; end if;
  -- 랭킹에서 삭제된 사람: 삭제 안내(닉네임·사유)를 한 번 돌려주고, 돌려준 기록은 바로 지움(본인이 보면 지움).
  -- 안 본 기록도 30일이 지나면 지움. 같은 닉네임으로 다시 등록·신청했으면 안내 없이 지움
  delete from public.removed_notes x where x.at < now() - interval '30 days';
  return query
  with gone as (
    delete from public.removed_notes r where r.token_hash = h
    returning r.nickname as nick, r.reason as why, r.at as at0)
  select 'removed'::text, g.nick, null::text, null::bigint, g.why, null::text, null::bigint, null::text
  from gone g
  where not exists (select 1 from public.players q where lower(q.nickname) = lower(g.nick))
    and not exists (select 1 from public.applications b where lower(b.nickname) = lower(g.nick) and b.created_at > g.at0);
end
$function$;

notify pgrst, 'reload schema';

-- 되돌릴 때는 아래 이전 정의를 실행(주석을 풀고)
-- CREATE OR REPLACE FUNCTION public.my_status(p_token text) RETURNS TABLE(status text, nickname text, server text, cp bigint, memo text, upd_status text, upd_cp bigint, upd_memo text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $function$ declare h text := encode(digest(coalesce(p_token, ''), 'sha256'), 'hex'); begin return query select case when p.hidden then 'hidden' else 'approved' end::text, p.nickname, p.server, p.cp, case when p.hidden then p.hide_reason else null end::text, l.status, l.cp, l.memo from public.player_secrets s join public.players p on p.id = s.player_id left join lateral ( select c.status, c.cp, c.memo from public.cp_history c where c.player_id = p.id order by c.created_at desc limit 1) l on true where s.token_hash = h; if found then return; end if; return query select a.status, a.nickname, a.server, a.cp, a.memo, null::text, null::bigint, null::text from public.applications a where a.token_hash = h and not (a.status = 'rejected' and ( exists (select 1 from public.applications b where lower(b.nickname) = lower(a.nickname) and b.created_at > a.created_at) or exists (select 1 from public.players q where lower(q.nickname) = lower(a.nickname)))) order by a.created_at desc limit 1; if found then return; end if; return query select 'removed'::text, r.nickname, null::text, null::bigint, r.reason, null::text, null::bigint, null::text from public.removed_notes r where r.token_hash = h and not exists (select 1 from public.players q where lower(q.nickname) = lower(r.nickname)) and not exists (select 1 from public.applications b where lower(b.nickname) = lower(r.nickname) and b.created_at > r.at); end $function$;
