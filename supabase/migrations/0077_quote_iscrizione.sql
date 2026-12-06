-- Girasole — registro della quota di iscrizione (specs/60 ISC-07..ISC-15,
-- specs/59 ISC-16..ISC-22; issue #441). Applicazione: in test con
-- `supabase db push --remote=<ref-test>`; in produzione solo Matteo,
-- a mano, con `--remote=<ref>` esplicito (prima `--dry-run`; mai SQL Editor,
-- mai automazioni). Non incollare questo file nel SQL Editor.
--
-- Una riga per bambino e anno scolastico (`anno_inizio` = anno di settembre):
-- lo stato del bonifico della quota, come per le rette (specs/59), senza
-- comunicazione propria. `importo_atteso` è il prezzo "Quota di iscrizione"
-- di "Prezzi" al momento della registrazione (null finché è "in attesa"), poi
-- non cambia più (ISC-15). `nota` è privata dell'admin, al massimo 500
-- caratteri (come PAG-21); `nota_bonifico` è il motivo dell'importo diverso.
--
-- Sicurezza: RLS solo admin (select, insert, update), nessuna policy di delete
-- (le quote non si cancellano: si annulla la verifica). GRANT minimi nella
-- stessa migration: `authenticated` select, insert, update; nulla ad `anon` e
-- `service_role` (nessun codice la usa con la chiave di servizio). La revoca
-- iniziale azzera i privilegi di default che Supabase può dare a una tabella
-- nuova.

create table public.quote_iscrizione (
  id uuid primary key default gen_random_uuid(),
  bambino_id uuid not null references public.bambini(id) on delete cascade,
  anno_inizio integer not null,
  stato text not null default 'in_attesa'
    check (stato in ('in_attesa', 'corretto', 'importo_diverso')),
  importo_atteso numeric(6, 2),
  importo_ricevuto numeric(6, 2),
  nota_bonifico text,
  nota text check (nota is null or char_length(nota) <= 500),
  registrata_da uuid references public.profili(id),
  registrata_da_nome text,
  registrata_il timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bambino_id, anno_inizio)
);

alter table public.quote_iscrizione enable row level security;

create policy "quote_iscrizione_admin_select" on public.quote_iscrizione
  for select using (public.ruolo_corrente() = 'admin');

create policy "quote_iscrizione_admin_insert" on public.quote_iscrizione
  for insert with check (public.ruolo_corrente() = 'admin');

create policy "quote_iscrizione_admin_update" on public.quote_iscrizione
  for update using (public.ruolo_corrente() = 'admin')
  with check (public.ruolo_corrente() = 'admin');

revoke all on public.quote_iscrizione from anon, authenticated, service_role;
grant select, insert, update on public.quote_iscrizione to authenticated;
