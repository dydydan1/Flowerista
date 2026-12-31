-- The recipient's page. Only the approved version of an active card can be read, and a
-- wrong, unapproved or deactivated slug gives the same empty answer.

create function public.open_card(p_slug text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'recipient_name', v.recipient_name,
    'sender_name', v.sender_name,
    'message', v.message,
    'occasion', v.occasion,
    'occasion_date', v.occasion_date,
    'template_id', v.template_id,
    'font_id', v.font_id,
    'brand_name', b.brand_name,
    'cta_label', b.cta_label,
    'cta_url', b.cta_url
  )
  from public.cards c
  join public.card_versions v on v.id = c.live_version_id and v.review_state = 'approved'
  cross join public.brand_settings b
  where c.public_slug = p_slug and c.deactivated_at is null
$$;

-- shortcut: anyone with the card's link can raise its count, add per-visitor limits if counts start to matter.
create function public.count_scan(p_slug text) returns void
language sql volatile security definer set search_path = ''
as $$
  update public.cards set scan_count = scan_count + 1, last_scanned_at = now()
  where public_slug = p_slug and live_version_id is not null and deactivated_at is null
    -- Staff opening the card to check it is not a scan.
    and not private.is_staff()
$$;

revoke all on function public.open_card(text), public.count_scan(text)
  from public, anon, authenticated;
grant execute on function public.open_card(text), public.count_scan(text) to anon, authenticated;
