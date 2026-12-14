-- Girasole — anteprima e registro dell'esito della mail giornaliera a Rojac
-- (specs/16, issue #457). Applicazione: in test con
-- `supabase db push --remote=<ref-test>`; in produzione solo Matteo, a
-- mano, con `--remote=<ref>` esplicito (mai SQL Editor, mai automazioni).
-- Non incollare questo file nel SQL Editor.
--
-- Ordine di rilascio: applicare questa migration in produzione PRIMA del
-- deploy del codice (--dry-run prima). Senza le funzioni l'anteprima non si
-- apre; senza la tabella la comunicazione resta registrata ma l'esito della
-- mail non viene scritto.
--
-- 1) `elenco_bambini_pasto_asilo(date)`: elenco, di SOLA LETTURA, dei bambini
--    attivi di TUTTO l'asilo con il pasto "sì" nella data, con classe e nota
--    pasto (pasti.note). La maestra via RLS vede solo le proprie sezioni,
--    quindi serve una funzione `security definer` (stesso schema delle
--    migration 0056/0057): ruolo verificato dentro con
--    `assicura_accesso_pasti_asilo` (solo admin e maestra; la maestra solo
--    la giornata odierna; gli altri ricevono SQLSTATE 42501, mai un elenco
--    vuoto). Nessuna service_role.
-- 2) `modello_email_rojac_notifica()`: oggetto e corpo del modello della
--    notifica all'asilo per admin e maestra (la tabella è leggibile solo
--    dall'admin, come `modello_email_rojac_giornaliero()` della 0079): la
--    notifica parte dall'azione della maestra con la sua sessione.
-- 3) Tabella `invii_mail_giornaliera_rojac`: una riga per comunicazione con
--    l'esito della mail a Rojac, calcolato DOPO l'invio (quindi dopo la
--    scrittura di `pasti_comunicati`, che resta immutabile). Registro in
--    sola aggiunta: RLS attiva, SELECT per admin e maestra, INSERT per admin
--    (qualunque data) e maestra (solo oggi, a proprio nome); nessuna policy
--    né privilegio di UPDATE/DELETE per nessuno; nessun privilegio per anon
--    e service_role.

-- ---------------------------------------------------------------------
-- 1) Elenco dei bambini con pasto "sì" di tutto l'asilo
-- ---------------------------------------------------------------------
create or replace function public.elenco_bambini_pasto_asilo(p_data date)
returns table (bambino_id uuid, nome text, cognome text, sezione_id uuid, sezione_nome text, nota text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assicura_accesso_pasti_asilo(p_data);

  return query
    select b.id, b.nome::text, b.cognome::text, b.sezione_id, s.nome::text, pa.note::text
    from public.pasti pa
    join public.bambini b on b.id = pa.bambino_id
    left join public.sezioni s on s.id = b.sezione_id
    where pa.data = p_data
      and pa.mangiato = 'si'
      and b.attiva
    order by s.nome nulls last, b.cognome, b.nome, b.id;
end;
$$;

revoke all on function public.elenco_bambini_pasto_asilo(date) from public, anon;
grant execute on function public.elenco_bambini_pasto_asilo(date) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Modello della notifica all'asilo per admin e maestra
-- ---------------------------------------------------------------------
create or replace function public.modello_email_rojac_notifica()
returns table (oggetto text, corpo text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ruolo public.ruolo_utente := public.ruolo_corrente();
begin
  if v_ruolo is null or v_ruolo not in ('admin', 'maestra') then
    raise exception 'Accesso negato al modello della notifica all''asilo.' using errcode = '42501';
  end if;

  return query
    select m.oggetto, m.corpo
    from public.impostazioni_email_rojac_notifica m
    where m.id;
end;
$$;

revoke all on function public.modello_email_rojac_notifica() from public, anon;
grant execute on function public.modello_email_rojac_notifica() to authenticated;

-- ---------------------------------------------------------------------
-- 3) Registro dell'esito della mail giornaliera a Rojac
-- ---------------------------------------------------------------------
create table public.invii_mail_giornaliera_rojac (
  id uuid primary key default gen_random_uuid(),
  -- Una riga per comunicazione. Se la comunicazione venisse tolta (mai da
  -- app: serve solo alla pulizia dei dati di test) l'esito la segue.
  data date not null unique references public.pasti_comunicati(data) on delete cascade,
  esito text not null check (esito in ('inviata', 'fallita', 'data_passata', 'non_configurata')),
  registrato_il timestamptz not null default now(),
  registrato_da uuid references public.profili(id) on delete set null
);

alter table public.invii_mail_giornaliera_rojac enable row level security;

create policy "invii_mail_giornaliera_rojac_select_staff" on public.invii_mail_giornaliera_rojac
  for select using (public.ruolo_corrente() in ('admin', 'maestra'));

-- Stessa finestra della comunicazione (0020): admin qualunque data,
-- maestra solo oggi; sempre a proprio nome.
create policy "invii_mail_giornaliera_rojac_insert_staff" on public.invii_mail_giornaliera_rojac
  for insert with check (
    registrato_da = auth.uid()
    and (
      public.ruolo_corrente() = 'admin'
      or (public.ruolo_corrente() = 'maestra' and data = public.oggi_roma())
    )
  );

revoke all on public.invii_mail_giornaliera_rojac from public, anon, authenticated, service_role;
grant select, insert on public.invii_mail_giornaliera_rojac to authenticated;
