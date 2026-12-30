-- Creating cards, editing drafts, and the private customer form link.
-- Tokens are returned once and only their hash is stored. The token travels in the
-- request body, never in a URL that a server could log.

create function private.new_token() returns text
language sql volatile set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_')
$$;

create function private.hash_token(p_token text) returns text
language sql immutable set search_path = ''
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

create function private.require_staff() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;
end
$$;

-- p_expected is the updated_at the editor loaded, so two people cannot silently overwrite each other.
create function private.write_draft(p_card_id uuid, p_content jsonb, p_expected timestamptz)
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
    consent_at = case when v_consent then coalesce(consent_at, now()) end
  where id = v_version.id
  returning updated_at into v_updated_at;

  -- Moves cards.updated_at, which orders the list and dates abandoned drafts.
  update public.cards set status = status where id = p_card_id;
  return v_updated_at;
end
$$;

create function public.create_card(p_order_reference text, p_customer_contact text, p_content jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_card_id uuid;
  v_updated_at timestamptz;
begin
  perform private.require_staff();
  insert into public.cards (order_reference, customer_contact, created_by)
    values (btrim(p_order_reference), nullif(btrim(p_customer_contact), ''), (select auth.uid()))
    returning id into v_card_id;
  insert into public.card_versions (card_id, version_no) values (v_card_id, 1)
    returning updated_at into v_updated_at;
  perform private.write_draft(v_card_id, p_content, v_updated_at);
  return v_card_id;
end
$$;

create function public.save_card_draft(
  p_card_id uuid, p_order_reference text, p_customer_contact text, p_content jsonb, p_expected timestamptz
) returns timestamptz
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff();
  update public.cards set
    order_reference = btrim(p_order_reference),
    customer_contact = nullif(btrim(p_customer_contact), '')
  where id = p_card_id and status = 'draft' and deactivated_at is null;
  if not found then
    raise exception 'not_editable';
  end if;
  return private.write_draft(p_card_id, p_content, p_expected);
end
$$;

-- Making a new link replaces the old one.
create function public.new_form_link(p_card_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_token text := private.new_token();
begin
  perform private.require_staff();
  update public.cards set form_token_hash = private.hash_token(v_token)
    where id = p_card_id and status = 'draft' and deactivated_at is null;
  if not found then
    raise exception 'not_editable';
  end if;
  return v_token;
end
$$;

create function private.card_for_form_token(p_token text) returns uuid
language sql stable set search_path = ''
as $$
  select id from public.cards
    where form_token_hash = private.hash_token(p_token)
      and status = 'draft' and deactivated_at is null
$$;

-- Returns null for a wrong, replaced or closed link. Never returns contact details.
create function public.open_form(p_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_reference', c.order_reference,
    'recipient_name', v.recipient_name,
    'sender_name', v.sender_name,
    'message', v.message,
    'occasion', v.occasion,
    'occasion_date', v.occasion_date,
    'consent', v.consent_at is not null,
    'updated_at', v.updated_at
  )
  from public.cards c
  join public.card_versions v on v.card_id = c.id and v.review_state = 'draft'
  where c.id = private.card_for_form_token(p_token)
$$;

create function public.save_form(p_token text, p_content jsonb, p_expected timestamptz)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_card_id uuid := private.card_for_form_token(p_token);
begin
  if v_card_id is null then
    raise exception 'not_editable';
  end if;
  return private.write_draft(v_card_id, p_content, p_expected);
end
$$;

revoke all on function
  private.new_token(), private.hash_token(text), private.require_staff(),
  private.write_draft(uuid, jsonb, timestamptz), private.card_for_form_token(text),
  public.create_card(text, text, jsonb),
  public.save_card_draft(uuid, text, text, jsonb, timestamptz),
  public.new_form_link(uuid), public.open_form(text), public.save_form(text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function
  public.create_card(text, text, jsonb),
  public.save_card_draft(uuid, text, text, jsonb, timestamptz),
  public.new_form_link(uuid)
  to authenticated;
grant execute on function public.open_form(text), public.save_form(text, jsonb, timestamptz)
  to anon, authenticated;
