-- The customer's private edit link, turning cards off and on, and deleting abandoned drafts.

create extension if not exists pg_cron with schema pg_catalog;

-- p_submitted_by is null when the customer sends it.
create function private.revise(p_version_id uuid, p_content jsonb, p_submitted_by uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  v_version public.card_versions;
  v_updated_at timestamptz;
begin
  v_version := private.lock_version(p_version_id);
  if v_version.review_state = 'pending' then
    update public.card_versions set review_state = 'superseded' where id = p_version_id;
  elsif v_version.review_state <> 'approved' or exists (
    select 1 from public.card_versions
      where card_id = v_version.card_id and review_state in ('draft', 'pending')
  ) then
    raise exception 'card_changed';
  end if;

  -- Staff corrections carry the customer's consent over. A customer gives it again.
  insert into public.card_versions (card_id, version_no, consent_at)
    select v_version.card_id, max(version_no) + 1,
        case when p_submitted_by is not null then v_version.consent_at end
      from public.card_versions where card_id = v_version.card_id
    returning updated_at into v_updated_at;
  perform private.write_draft(v_version.card_id, p_content, v_updated_at);
  perform private.submit_draft(v_version.card_id, p_submitted_by);
end
$$;

create or replace function public.revise_version(p_version_id uuid, p_content jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  perform private.revise(p_version_id, p_content || '{"consent": true}', (select auth.uid()));
end
$$;

-- For approved cards; before that the customer uses the form link. A new link replaces the old one.
create function public.new_edit_link(p_card_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := private.new_token();
begin
  perform private.require_staff();
  update public.cards set edit_token_hash = private.hash_token(v_token)
    where id = p_card_id and live_version_id is not null and deactivated_at is null;
  if not found then
    raise exception 'not_editable';
  end if;
  return v_token;
end
$$;

create function private.card_for_edit_token(p_token text) returns uuid
language sql stable set search_path = ''
as $$
  select id from public.cards
    where edit_token_hash = private.hash_token(p_token)
      and live_version_id is not null and deactivated_at is null
$$;

-- What the customer continues from: changes still waiting, changes just rejected, or the live card.
create function private.newest_version(p_card_id uuid) returns public.card_versions
language sql stable set search_path = ''
as $$
  select * from public.card_versions
    where card_id = p_card_id and review_state <> 'superseded'
    order by version_no desc limit 1
$$;

create function public.open_edit(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_reference', c.order_reference,
    'recipient_name', v.recipient_name,
    'sender_name', v.sender_name,
    'message', v.message,
    'occasion', v.occasion,
    'occasion_date', v.occasion_date,
    'template_id', v.template_id,
    'font_id', v.font_id,
    'updated_at', v.updated_at,
    'note', v.rejection_note,
    'waiting', v.review_state = 'pending',
    'suggestions', (
      select jsonb_agg(jsonb_build_object('occasion', s.occasion, 'body', s.body)
        order by s.occasion, s.sort_order)
      from public.message_suggestions s
    )
  )
  from public.cards c
  cross join lateral private.newest_version(c.id) v
  where c.id = private.card_for_edit_token(p_token)
$$;

create function public.submit_edit(p_token text, p_content jsonb, p_expected timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card_id uuid := private.card_for_edit_token(p_token);
begin
  if v_card_id is null then
    raise exception 'not_editable';
  end if;
  perform 1 from public.cards where id = v_card_id for update;
  if (private.newest_version(v_card_id)).updated_at is distinct from p_expected then
    raise exception 'stale_draft';
  end if;
  perform private.revise(
    (select id from public.card_versions
      where card_id = v_card_id and review_state in ('pending', 'approved')
      order by version_no desc limit 1),
    p_content, null);
end
$$;

-- Turning a card back on returns it to the status it had, with the same QR code.
create function public.set_card_active(p_card_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  update public.cards set deactivated_at = case when p_active then null else now() end
    where id = p_card_id and status <> 'draft' and (deactivated_at is null) <> p_active;
  if not found then
    raise exception 'card_changed';
  end if;
end
$$;

-- Counts from the last change, so a draft someone is still working on is kept.
create function private.delete_old_drafts() returns void
language sql set search_path = ''
as $$
  delete from public.cards where status = 'draft' and updated_at < now() - interval '30 days'
$$;

-- Every day at 3:17 in the morning, Manila time.
select cron.schedule('delete-old-drafts', '17 19 * * *', 'select private.delete_old_drafts()');

revoke all on function private.revise(uuid, jsonb, uuid), private.card_for_edit_token(text),
  private.newest_version(uuid), private.delete_old_drafts(),
  public.new_edit_link(uuid), public.open_edit(text),
  public.submit_edit(text, jsonb, timestamptz), public.set_card_active(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.new_edit_link(uuid), public.set_card_active(uuid, boolean)
  to authenticated;
grant execute on function public.open_edit(text), public.submit_edit(text, jsonb, timestamptz)
  to anon, authenticated;
