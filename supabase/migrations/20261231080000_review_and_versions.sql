-- Staff review. A version waiting for review never changes: a correction makes a new one,
-- so approving a version id approves exactly what the reviewer saw.

-- An edit of a live card goes to review without changing the card's own status.
create or replace function private.submit_draft(p_card_id uuid, p_submitted_by uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  update public.card_versions
    set review_state = 'pending', submitted_at = now(), submitted_by = p_submitted_by
    where card_id = p_card_id and review_state = 'draft';
  update public.cards
    set status = case when status = 'draft' then 'pending_review' else status end
    where id = p_card_id;
end
$$;

-- Locks the card before reading the version, so two reviewers cannot act on it at once.
create function private.lock_version(p_version_id uuid) returns public.card_versions
language plpgsql set search_path = ''
as $$
declare
  v_version public.card_versions;
begin
  perform 1 from public.cards
    where id = (select card_id from public.card_versions where id = p_version_id)
      and deactivated_at is null
    for update;
  if not found then
    raise exception 'card_changed';
  end if;
  select * into v_version from public.card_versions where id = p_version_id;
  return v_version;
end
$$;

create function public.approve_version(p_version_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_version public.card_versions;
begin
  perform private.require_staff();
  v_version := private.lock_version(p_version_id);
  if v_version.review_state <> 'pending' then
    raise exception 'card_changed';
  end if;
  update public.card_versions set review_state = 'superseded'
    where card_id = v_version.card_id and review_state = 'approved';
  update public.card_versions
    set review_state = 'approved', approved_at = now(), approved_by = (select auth.uid())
    where id = p_version_id;
  update public.cards set
    live_version_id = p_version_id,
    status = case when status = 'pending_review' then 'approved' else status end
  where id = v_version.card_id;
end
$$;

-- A card that was never approved returns to draft with the same content, which also
-- reopens the customer's form link. A live card simply keeps its approved version.
create function public.reject_version(p_version_id uuid, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_version public.card_versions;
begin
  perform private.require_staff();
  v_version := private.lock_version(p_version_id);
  if v_version.review_state <> 'pending' then
    raise exception 'card_changed';
  end if;
  update public.card_versions
    set review_state = 'rejected', rejection_note = nullif(btrim(p_note, E' \t\r\n'), '')
    where id = p_version_id;
  update public.cards set status = 'draft'
    where id = v_version.card_id and status = 'pending_review';
  if found then
    insert into public.card_versions (card_id, version_no, recipient_name, sender_name, message,
      occasion, occasion_date, template_id, font_id, consent_at)
    values (v_version.card_id, v_version.version_no + 1, v_version.recipient_name,
      v_version.sender_name, v_version.message, v_version.occasion, v_version.occasion_date,
      v_version.template_id, v_version.font_id, v_version.consent_at);
  end if;
end
$$;

-- Starts from the waiting version (a correction) or the live one (an edit). Consent carries over.
create function public.revise_version(p_version_id uuid, p_content jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_version public.card_versions;
  v_updated_at timestamptz;
begin
  perform private.require_staff();
  v_version := private.lock_version(p_version_id);
  if v_version.review_state = 'pending' then
    update public.card_versions set review_state = 'superseded' where id = p_version_id;
  elsif v_version.review_state <> 'approved' or exists (
    select 1 from public.card_versions
      where card_id = v_version.card_id and review_state in ('draft', 'pending')
  ) then
    raise exception 'card_changed';
  end if;

  insert into public.card_versions (card_id, version_no, consent_at)
    select v_version.card_id, max(version_no) + 1, v_version.consent_at
      from public.card_versions where card_id = v_version.card_id
    returning updated_at into v_updated_at;
  perform private.write_draft(v_version.card_id, p_content || '{"consent": true}', v_updated_at);
  perform private.submit_draft(v_version.card_id, (select auth.uid()));
end
$$;

-- Only between Approved, Ready to Print, Printed and Completed. Going back fixes a wrong click.
create function public.move_card(p_card_id uuid, p_from public.card_status, p_to public.card_status)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  update public.cards set status = p_to
    where id = p_card_id and status = p_from and deactivated_at is null
      and p_from >= 'approved' and p_to >= 'approved';
  if not found then
    raise exception 'card_changed';
  end if;
end
$$;

-- Adds the reviewer's note from the last time the card was returned.
create or replace function public.open_form(p_token text) returns jsonb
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
    'note', (
      select r.rejection_note from public.card_versions r
      where r.card_id = c.id and r.review_state = 'rejected'
      order by r.version_no desc limit 1
    ),
    'suggestions', (
      select jsonb_agg(jsonb_build_object('occasion', s.occasion, 'body', s.body)
        order by s.occasion, s.sort_order)
      from public.message_suggestions s
    )
  )
  from public.cards c
  join public.card_versions v on v.card_id = c.id and v.review_state = 'draft'
  where c.id = private.card_for_form_token(p_token)
$$;

revoke all on function private.lock_version(uuid),
  public.approve_version(uuid), public.reject_version(uuid, text),
  public.revise_version(uuid, jsonb),
  public.move_card(uuid, public.card_status, public.card_status)
  from public, anon, authenticated;
grant execute on function
  public.approve_version(uuid), public.reject_version(uuid, text),
  public.revise_version(uuid, jsonb),
  public.move_card(uuid, public.card_status, public.card_status)
  to authenticated;
