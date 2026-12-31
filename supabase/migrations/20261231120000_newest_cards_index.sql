-- The unfiltered card list is newest first. Without this, every visit sorted every card.
create index cards_updated_idx on public.cards (updated_at desc, id);
