import type { SupabaseClient } from '@supabase/supabase-js';
import { annoScolasticoDelMese } from './pagamentiBambino';
import {
  calcolaPromemoriaIscrizione,
  TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO,
  type PromemoriaIscrizione,
  type RegistrazioneQuota,
} from './comunicazioneRetta';

// Dati per decidere il promemoria della quota di iscrizione nella mail delle
// rette (specs/56 ISC-24, ISC-28; issue #442), letti con la sessione
// dell'admin (RLS, nessuna chiave di servizio): il prezzo attuale della quota
// in "Prezzi" (null se manca o non si legge) e le registrazioni
// dell'anno scolastico del mese, per bambino. Le usano l'anteprima (dati
// caricati con la pagina) e l'invio (dati del momento): la decisione la
// prende `calcolaPromemoriaIscrizione`, funzione pura.
export type DatiPromemoriaIscrizione = {
  prezzoQuota: number | null;
  registrazioniPerBambino: Map<string, RegistrazioneQuota[]>;
};

// grant-check: authenticated
export async function leggiDatiPromemoriaIscrizione(
  supabase: SupabaseClient,
  bambinoIds: string[],
  mese: string
): Promise<DatiPromemoriaIscrizione> {
  const [{ data: prezzi }, { data: quote }] = await Promise.all([
    supabase.from('prezzi_predefiniti').select('quota_iscrizione').eq('id', true).maybeSingle(),
    bambinoIds.length
      ? supabase
          .from('quote_iscrizione')
          .select('bambino_id, anno_inizio, stato')
          .in('bambino_id', bambinoIds)
          .eq('anno_inizio', annoScolasticoDelMese(mese))
      : Promise.resolve({ data: [] as { bambino_id: string; anno_inizio: number; stato: string }[] }),
  ]);

  const registrazioniPerBambino = new Map<string, RegistrazioneQuota[]>();
  for (const q of quote ?? []) {
    const elenco = registrazioniPerBambino.get(q.bambino_id) ?? [];
    elenco.push({ anno_inizio: q.anno_inizio, stato: q.stato });
    registrazioniPerBambino.set(q.bambino_id, elenco);
  }
  const prezzo = prezzi?.quota_iscrizione;
  return {
    prezzoQuota: prezzo === null || prezzo === undefined ? null : Number(prezzo),
    registrazioniPerBambino,
  };
}

// Il promemoria di un bambino: stessa decisione per anteprima e invio. Se il
// modello non si legge si usa il testo predefinito.
export function promemoriaDelBambino(
  dati: DatiPromemoriaIscrizione,
  testo: string | null | undefined,
  mese: string,
  bambinoId: string
): PromemoriaIscrizione {
  return calcolaPromemoriaIscrizione({
    testo: testo ?? TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO,
    mese,
    prezzoQuota: dati.prezzoQuota,
    registrazioni: dati.registrazioniPerBambino.get(bambinoId) ?? [],
  });
}
