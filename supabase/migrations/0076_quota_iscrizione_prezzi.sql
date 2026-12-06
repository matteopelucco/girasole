-- Girasole — quota di iscrizione tra i prezzi (specs/62 ISC-01..ISC-03,
-- specs/07 ISC-04..ISC-06; issue #440). Applicazione: in test con
-- `supabase db push --remote=<ref-test>`; in produzione solo Matteo,
-- a mano, con `--remote=<ref>` esplicito (prima `--dry-run`; mai SQL Editor,
-- mai automazioni). Non incollare questo file nel SQL Editor.
--
-- Nuova colonna `quota_iscrizione` su `prezzi_predefiniti`: importo annuale,
-- uguale per tutti i bambini, da 0 a 9999,99 (0 = nessuna quota). Valore
-- iniziale 112. NON viene copiata in `costi_bambini` né in
-- `crea_bambino_con_costi` (ISC-03): è un parametro unico.
--
-- Privilegi: la 0067 dà UPDATE per colonna a `authenticated`, quindi serve il
-- grant sulla nuova colonna. La SELECT di `authenticated` e di `service_role`
-- (cron dell'allarme prezzi, 0068) è già a livello di tabella.

alter table public.prezzi_predefiniti
  add column quota_iscrizione numeric(6, 2) not null default 112
    check (quota_iscrizione between 0 and 9999.99);

grant update (quota_iscrizione) on public.prezzi_predefiniti to authenticated;
