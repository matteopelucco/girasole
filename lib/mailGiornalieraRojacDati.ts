import type { SupabaseClient } from '@supabase/supabase-js';
import { destinatarioRojac } from '@/lib/email';
import { formattaDataItaliana, oggi } from '@/lib/date';
import { componiEmailGiornalieraRojac } from '@/lib/emailPastiRojac';
import { PASTI_INSEGNANTI_AL_GIORNO } from '@/lib/emailRojac';
import {
  etichetteBambini,
  improntaMailGiornaliera,
  oggettoSenzaAcapo,
  previsioneMailRojac,
  type BambinoConPasto,
  type PrevisioneMailRojac,
} from '@/lib/mailGiornalieraRojac';

// Lettura e composizione della mail giornaliera a Rojac (specs/16, issue
// #457). Solo letture via RPC con la sessione di chi guarda (migration 0056,
// 0079, 0080: ruolo verificato dentro le funzioni, nessuna service_role). La
// logica è in lib/mailGiornalieraRojac.ts e lib/emailPastiRojac.ts (pure, con
// unit test): qui nessun calcolo, quindi coperto da e2e e pgTAP. Un errore
// riporta solo il messaggio del database, mai nomi o note dei bambini.

type RigaElenco = {
  bambino_id: string;
  nome: string;
  cognome: string;
  sezione_nome: string | null;
  nota: string | null;
};

export type AnteprimaMailRojac = {
  data: string;
  destinatario: string | null;
  previsione: PrevisioneMailRojac;
  oggetto: string;
  testo: string;
  html: string;
  pastiBambini: number;
  pastiInsegnanti: number;
  totalePasti: number;
  impronta: string;
};

// Compone l'anteprima (e, identica, la mail che parte alla conferma) per la
// data: elenco dei bambini con pasto "sì" di tutto l'asilo, modello della
// mail giornaliera, impronta. `comunicatoDa` è il nome di chi sta comunicando.
export async function caricaAnteprimaMailRojac(
  supabase: SupabaseClient,
  data: string,
  comunicatoDa: string
): Promise<AnteprimaMailRojac> {
  const [{ data: righe, error: erroreElenco }, { data: modelli, error: erroreModello }] = await Promise.all([
    supabase.rpc('elenco_bambini_pasto_asilo', { p_data: data }),
    supabase.rpc('modello_email_rojac_giornaliero'),
  ]);
  if (erroreElenco) throw new Error(`lettura elenco pasti: ${erroreElenco.message}`);
  if (erroreModello) throw new Error(`lettura modello mail giornaliera: ${erroreModello.message}`);
  const modello = (modelli as { oggetto: string; corpo: string }[] | null)?.[0];
  if (!modello) throw new Error('modello della mail giornaliera a Rojac non trovato');

  const bambiniConPasto: BambinoConPasto[] = ((righe as RigaElenco[] | null) ?? []).map((r) => ({
    id: r.bambino_id,
    nome: r.nome,
    cognome: r.cognome,
    classe: r.sezione_nome,
    nota: r.nota,
  }));
  const bambini = etichetteBambini(bambiniConPasto);
  const pastiBambini = bambini.length;
  const pastiInsegnanti = PASTI_INSEGNANTI_AL_GIORNO;

  const mail = componiEmailGiornalieraRojac(modello, {
    data: formattaDataItaliana(data),
    pastiBambini,
    pastiInsegnanti,
    bambini,
    comunicatoDa,
  });
  const destinatario = destinatarioRojac();

  return {
    data,
    destinatario,
    previsione: previsioneMailRojac(data, oggi(), destinatario),
    oggetto: oggettoSenzaAcapo(mail.oggetto),
    testo: mail.testo,
    html: mail.html,
    pastiBambini,
    pastiInsegnanti,
    totalePasti: pastiBambini + pastiInsegnanti,
    impronta: improntaMailGiornaliera({ data, numeroPasti: pastiBambini, bambini, modello, comunicatoDa }),
  };
}
