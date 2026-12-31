-- Card design choices, sample messages for the customer form, and sending a draft to review.

-- The app owns the list of designs and fonts; this only keeps stray text out.
alter table public.card_versions
  add constraint template_id_format check (template_id ~ '^[a-z-]{1,30}$'),
  add constraint font_id_format check (font_id ~ '^[a-z-]{1,30}$');

create or replace function private.write_draft(p_card_id uuid, p_content jsonb, p_expected timestamptz)
returns timestamptz
language plpgsql set search_path = ''
as $$
declare
  v_version public.card_versions;
  v_recipient text := nullif(btrim(p_content ->> 'recipient_name'), '');
  v_sender text := nullif(btrim(p_content ->> 'sender_name'), '');
  v_message text := nullif(btrim(p_content ->> 'message', E' \t\r\n'), '');
  v_consent boolean := coalesce((p_content ->> 'consent')::boolean, false);
  v_updated_at timestamptz;
begin
  select * into v_version from public.card_versions
    where card_id = p_card_id and review_state = 'draft' for update;
  if not found then
    raise exception 'not_editable';
  end if;
  if v_version.updated_at is distinct from p_expected then
    raise exception 'stale_draft';
  end if;
  if not v_consent and coalesce(v_recipient, v_sender, v_message) is not null then
    raise exception 'consent_required';
  end if;

  update public.card_versions set
    recipient_name = v_recipient,
    sender_name = v_sender,
    message = v_message,
    occasion = nullif(p_content ->> 'occasion', '')::public.occasion,
    occasion_date = nullif(p_content ->> 'occasion_date', '')::date,
    template_id = nullif(p_content ->> 'template_id', ''),
    font_id = nullif(p_content ->> 'font_id', ''),
    consent_at = case when v_consent then coalesce(consent_at, now()) end
  where id = v_version.id
  returning updated_at into v_updated_at;

  -- Moves cards.updated_at, which orders the list and dates abandoned drafts.
  update public.cards set status = status where id = p_card_id;
  return v_updated_at;
end
$$;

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

-- The table's submitted_versions_are_complete check refuses an unfinished card.
create function private.submit_draft(p_card_id uuid, p_submitted_by uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  update public.card_versions
    set review_state = 'pending', submitted_at = now(), submitted_by = p_submitted_by
    where card_id = p_card_id and review_state = 'draft';
  update public.cards set status = 'pending_review' where id = p_card_id;
end
$$;

-- Both save and submit in one step, so what was confirmed is exactly what is reviewed.
create function public.submit_card(
  p_card_id uuid, p_order_reference text, p_customer_contact text, p_content jsonb, p_expected timestamptz
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.save_card_draft(p_card_id, p_order_reference, p_customer_contact, p_content, p_expected);
  perform private.submit_draft(p_card_id, (select auth.uid()));
end
$$;

create function public.submit_form(p_token text, p_content jsonb, p_expected timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card_id uuid := private.card_for_form_token(p_token);
begin
  perform public.save_form(p_token, p_content, p_expected);
  perform private.submit_draft(v_card_id, null);
end
$$;

revoke all on function private.submit_draft(uuid, uuid),
  public.submit_card(uuid, text, text, jsonb, timestamptz),
  public.submit_form(text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.submit_card(uuid, text, text, jsonb, timestamptz) to authenticated;
grant execute on function public.submit_form(text, jsonb, timestamptz) to anon, authenticated;
