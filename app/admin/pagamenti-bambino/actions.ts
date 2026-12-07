'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { calcolaDifferenzaBonifico, formattaImporto } from '@/lib/comunicazioneRetta';
import { formattaMeseItaliano, meseDaData, oggi } from '@/lib/date';
import { annoScolasticoDelMese, normalizzaNotaPagamento, type ComunicazioneImporti } from '@/lib/pagamentiBambino';
import { annoQuotaAmmesso, validaImportoRicevuto, validaNotaBonifico } from '@/lib/quotaIscrizione';
import { validaModificaImporti, valoriDaComunicazione, VOCI_MODIFICABILI, type ChiaveVoce } from '@/lib/modificaImporti';
import type { EsitoAzione } from '@/components/FormConEsito';

// Azioni di "Pagamenti bambino" (specs/59 verifica del bonifico, specs/60 nota
// per riga). Spostate qui da app/admin/rette/actions.ts (issue #417): ogni
// azione ricontrolla `requireAdmin` sul server, con la sessione dell'admin
// (RLS), mai con chiavi di servizio.

// Dopo una modifica si aggiornano sia questa pagina sia "Rette", che mostra lo
// stato del bonifico in sola lettura.
function revalidaPagine() {
  revalidatePath('/admin/pagamenti-bambino');
  revalidatePath('/admin/rette');
}

// Recupera una comunicazione ancora "da verificare" (specs/59): stesso
// controllo per "Bonifico corretto" e "Importo diverso", estratto per
// non duplicarlo (CLAUDE.md, jscpd).
async function comunicazioneDaVerificare(
  supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'],
  comunicazioneId: string
): Promise<{ ok: true; totale: number } | { ok: false; errore: EsitoAzione }> {
  const { data: comunicazione } = await supabase
    .from('comunicazioni_retta')
    .select('totale, bonifico_stato')
    .eq('id', comunicazioneId)
    .maybeSingle();
  if (!comunicazione) {
    return { ok: false, errore: { ok: false, messaggio: 'Comunicazione non trovata.' } };
  }
  if (comunicazione.bonifico_stato !== 'in_attesa') {
    return {
      ok: false,
      errore: { ok: false, messaggio: 'Il bonifico di questa comunicazione è già stato verificato.' },
    };
  }
  return { ok: true, totale: Number(comunicazione.totale) };
}

// Registra l'esito della verifica sulla comunicazione (specs/59): stesso
// update/gestione errore/revalidate per "corretto" e "importo diverso",
// estratto per non duplicarlo (CLAUDE.md, jscpd) — cambiano solo i tre
// campi passati in `esito`.
async function registraVerificaBonifico(
  supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'],
  comunicazioneId: string,
  esito: { stato: 'corretto' | 'importo_errato'; importoRicevuto: number; nota: string | null },
  verificatoDa: { id: string; nome: string }
): Promise<EsitoAzione> {
  const { error } = await supabase
    .from('comunicazioni_retta')
    .update({
      bonifico_stato: esito.stato,
      bonifico_importo_ricevuto: esito.importoRicevuto,
      bonifico_nota: esito.nota,
      bonifico_verificato_da: verificatoDa.id,
      bonifico_verificato_da_nome: verificatoDa.nome,
      bonifico_verificato_il: new Date().toISOString(),
    })
    .eq('id', comunicazioneId);
  if (error) {
    return { ok: false, messaggio: 'Impossibile registrare la verifica del bonifico.', dettaglio: error.message };
  }

  revalidaPagine();
  return { ok: true };
}

// specs/59 - verifica-bonifico-retta.md, scenario "marcare un bonifico
// come corretto": l'importo ricevuto è per definizione quello atteso
// (comunicazioni_retta.totale), nessuna nota, nessun credito/debito
// generato. Stesso schema di FormConEsito/useFormState di
// aggiungiCreditoDebito sopra (non il "formAction diretto" di
// annullaComunicazioneRetta) perché deve funzionare anche fuori dal
// form "Invia comunicazioni" — su un mese passato, in sola lettura per
// invio/annullo, la verifica del bonifico resta comunque possibile
// (specs/59, "verificare il bonifico anche su un mese passato"): ogni
// riga ha quindi il proprio `<form>` indipendente
// (components/VerificaBonifico.tsx), niente da annidare in nessun altro
// form. `comunicazioneId` è già "bindato" dal chiamante (vedi
// VerificaBonifico), coerente con l'uso di `.bind()` con
// `useFormState` — gli argomenti bindati precedono lo stato e la
// FormData nella firma.
export async function marcaBonificoCorretto(
  comunicazioneId: string,
  _stato: EsitoAzione,
  _formData: FormData
): Promise<EsitoAzione> {
  const { supabase, user, profilo } = await requireAdmin();

  const comunicazione = await comunicazioneDaVerificare(supabase, comunicazioneId);
  if (!comunicazione.ok) return comunicazione.errore;

  const verificatoDaNome = `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim() || user.email || 'Sconosciuto';
  return registraVerificaBonifico(
    supabase,
    comunicazioneId,
    { stato: 'corretto', importoRicevuto: comunicazione.totale, nota: null },
    { id: user.id, nome: verificatoDaNome }
  );
}

// specs/59, scenario "marcare un bonifico con importo diverso da
// quello atteso": richiede l'importo realmente ricevuto e una nota
// obbligatoria, genera un credito/debito (specs/58) sul bambino per il
// mese scelto pari alla differenza (positiva = debito, negativa =
// credito — calcolaDifferenzaBonifico, lib/comunicazioneRetta.ts),
// tranne quando la differenza è zero (l'admin ha comunque voluto
// lasciare una nota, ma non c'è nulla da conteggiare).
export async function marcaBonificoImportoErrato(
  comunicazioneId: string,
  bambinoId: string,
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  const { supabase, user, profilo } = await requireAdmin();

  const importoRicevuto = Number(formData.get('importo_ricevuto'));
  const nota = ((formData.get('nota') as string) || '').trim();
  const meseCompetenza = (formData.get('mese_competenza') as string) || '';

  if (!Number.isFinite(importoRicevuto) || importoRicevuto < 0) {
    return { ok: false, messaggio: "Inserisci l'importo realmente ricevuto." };
  }
  if (!nota) {
    return { ok: false, messaggio: 'Scrivi una nota che spieghi la differenza.' };
  }
  if (!/^\d{4}-\d{2}$/.test(meseCompetenza)) {
    return { ok: false, messaggio: 'Scegli un mese valido su cui conteggiare la differenza.' };
  }
  const meseCorrente = meseDaData(oggi());
  if (meseCompetenza < meseCorrente) {
    return { ok: false, messaggio: 'Il mese scelto non può essere precedente al mese corrente.' };
  }

  const comunicazione = await comunicazioneDaVerificare(supabase, comunicazioneId);
  if (!comunicazione.ok) return comunicazione.errore;

  const verificatoDaNome = `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim() || user.email || 'Sconosciuto';
  const differenza = calcolaDifferenzaBonifico(comunicazione.totale, importoRicevuto);

  if (differenza !== 0) {
    const { error: erroreCredito } = await supabase.from('crediti_debiti_bambini').insert({
      bambino_id: bambinoId,
      mese_competenza: meseCompetenza,
      importo: differenza,
      nota,
      origine: 'bonifico',
      creato_da: user.id,
      creato_da_nome: verificatoDaNome,
    });
    if (erroreCredito) {
      if (erroreCredito.code === '23505') {
        return {
          ok: false,
          messaggio: `Esiste già un credito/debito da conteggiare per ${formattaMeseItaliano(
            meseCompetenza
          )} su questo bambino: scegli un altro mese, oppure intervieni prima su quello esistente dalla sua scheda.`,
        };
      }
      return {
        ok: false,
        messaggio: 'Impossibile registrare il credito/debito generato dal bonifico.',
        dettaglio: erroreCredito.message,
      };
    }
  }

  const esito = await registraVerificaBonifico(
    supabase,
    comunicazioneId,
    { stato: 'importo_errato', importoRicevuto, nota },
    { id: user.id, nome: verificatoDaNome }
  );
  if (esito.ok) revalidatePath(`/admin/bambini/${bambinoId}`);
  return esito;
}

// specs/59, scenari "annullare la verifica di un bonifico marcato
// corretto/con importo diverso": riporta il bonifico "da verificare"
// (stesso stato di prima di qualunque decisione), per correggere un
// click sbagliato. Non tocca in nessun caso un eventuale
// credito/debito generato da "Importo diverso" (specs/58, "annullare
// l'invio di una comunicazione libera di nuovo il credito/debito" è
// l'unico caso che lo fa, e qui non si sta annullando l'invio): il
// chiamante (components/VerificaBonifico.tsx) è responsabile di
// avvisare l'admin di ricontrollarlo a mano quando lo stato annullato
// era "importo_errato" — l'unico dato che serve per deciderlo (lo
// stato prima del reset) è già noto lato client, nessun bisogno che il
// server lo rimandi indietro.
export async function resettaVerificaBonifico(
  comunicazioneId: string,
  _stato: EsitoAzione,
  _formData: FormData
): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();

  const { data: comunicazione } = await supabase
    .from('comunicazioni_retta')
    .select('bonifico_stato')
    .eq('id', comunicazioneId)
    .maybeSingle();
  if (!comunicazione) return { ok: false, messaggio: 'Comunicazione non trovata.' };
  if (comunicazione.bonifico_stato === 'in_attesa') {
    return { ok: false, messaggio: 'Il bonifico di questa comunicazione è già da verificare.' };
  }

  const { error } = await supabase
    .from('comunicazioni_retta')
    .update({
      bonifico_stato: 'in_attesa',
      bonifico_importo_ricevuto: null,
      bonifico_nota: null,
      bonifico_verificato_da: null,
      bonifico_verificato_da_nome: null,
      bonifico_verificato_il: null,
    })
    .eq('id', comunicazioneId);
  if (error) {
    return { ok: false, messaggio: 'Impossibile annullare la verifica del bonifico.', dettaglio: error.message };
  }

  revalidaPagine();
  return { ok: true };
}

// specs/60, PAG-05..PAG-08: salva la nota privata di una riga (mese già
// comunicato). Scrive solo `nota_pagamento`: `bonifico_nota` e lo stato del
// bonifico non si toccano mai. Una nota vuota la cancella (null); oltre 500
// caratteri è un errore (c'è anche il CHECK nel database). Non compare mai
// nell'email ai genitori né nel PDF: quelli non leggono questa colonna.
export async function salvaNotaPagamento(
  comunicazioneId: string,
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();

  const testo = formData.get('nota');
  const nota = normalizzaNotaPagamento(typeof testo === 'string' ? testo : null);
  if (!nota.ok) return { ok: false, messaggio: nota.messaggio };

  const { data, error } = await supabase
    .from('comunicazioni_retta')
    .update({ nota_pagamento: nota.valore })
    .eq('id', comunicazioneId)
    .select('id');
  if (error) {
    return { ok: false, messaggio: 'Impossibile salvare la nota.', dettaglio: error.message };
  }
  if (!data || data.length === 0) return { ok: false, messaggio: 'Comunicazione non trovata.' };

  revalidaPagine();
  return { ok: true };
}

const COLONNE_IMPORTI =
  'retta_mensile, marca_da_bollo, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo, gettoni_pre_asilo, gettoni_post_asilo, costi_extra, note_costi_extra, credito_debito, nota_credito_debito, totale, bonifico_stato';

// specs/60, PAG-05..PAG-09 (issue #421): corregge le voci di una retta già
// inviata. Il server ricontrolla tutto (admin, dati, bonifico): quello che
// mostra la finestra è solo comodità. La scrittura vera (voci, totale
// ricalcolato come somma, storico) è un'unica funzione del DB, tutto o niente,
// che rifiuta anche se nel frattempo il bonifico è stato verificato. Nessuna
// mail parte, e il numero dei gettoni non si tocca.
export async function modificaImportiComunicazione(
  comunicazioneId: string,
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();

  const { data: attuale } = await supabase
    .from('comunicazioni_retta')
    .select(COLONNE_IMPORTI)
    .eq('id', comunicazioneId)
    .maybeSingle();
  if (!attuale) return { ok: false, messaggio: 'Comunicazione non trovata.' };
  if (attuale.bonifico_stato !== 'in_attesa') {
    return {
      ok: false,
      messaggio: 'Il bonifico di questo mese è già stato verificato: annulla prima la verifica per modificare gli importi.',
    };
  }

  const testo = (nome: string) => {
    const valore = formData.get(nome);
    return typeof valore === 'string' ? valore : '';
  };
  const scritti = {} as Record<ChiaveVoce, string>;
  for (const voce of VOCI_MODIFICABILI) scritti[voce.chiave] = testo(voce.chiave);

  const esito = validaModificaImporti(
    scritti,
    { note_costi_extra: testo('note_costi_extra'), nota_credito_debito: testo('nota_credito_debito') },
    testo('motivo'),
    valoriDaComunicazione(attuale as unknown as ComunicazioneImporti)
  );
  if (!esito.ok) return { ok: false, messaggio: esito.messaggio };

  const { importi, note } = esito;
  const { error } = await supabase.rpc('modifica_importi_comunicazione_retta', {
    p_comunicazione_id: comunicazioneId,
    p_motivo: esito.motivo,
    p_retta_mensile: importi.retta_mensile,
    p_marca_da_bollo: importi.marca_da_bollo,
    p_costo_pasti: importi.costo_pasti,
    p_conguaglio_pasti: importi.conguaglio_pasti,
    p_costo_pre_asilo: importi.costo_pre_asilo,
    p_costo_post_asilo: importi.costo_post_asilo,
    p_gettoni_pre_asilo: importi.gettoni_pre_asilo,
    p_gettoni_post_asilo: importi.gettoni_post_asilo,
    p_costi_extra: importi.costi_extra,
    p_credito_debito: importi.credito_debito,
    p_note_costi_extra: note.note_costi_extra,
    p_nota_credito_debito: note.nota_credito_debito,
  });
  if (error) {
    // 55000: il bonifico è stato verificato dopo l'apertura della finestra.
    if (error.code === '55000') {
      return {
        ok: false,
        messaggio: 'Il bonifico di questo mese è stato appena verificato: annulla prima la verifica per modificare gli importi.',
      };
    }
    if (error.code === '22023') return { ok: false, messaggio: error.message };
    return { ok: false, messaggio: 'Impossibile salvare la modifica degli importi.', dettaglio: error.message };
  }

  revalidaPagine();
  return { ok: true };
}

// --- Quota di iscrizione (specs/59 ISC-16..ISC-22, specs/60 ISC-07..ISC-15; issue #441) ---
//
// Una riga per bambino e anno in `quote_iscrizione` (unique): nasce alla prima
// azione (verifica o nota) e non si cancella mai. L'importo atteso è il
// prezzo di "Prezzi" al momento della registrazione. Come per le rette, il
// server ricontrolla tutto e non genera nessun credito/debito.

type SupabaseAdmin = Awaited<ReturnType<typeof requireAdmin>>['supabase'];

const QUOTA_GIA_REGISTRATA =
  'La quota è già stata registrata da un altro utente: ricarica la pagina per vedere lo stato aggiornato.';
const QUOTA_GIA_DA_VERIFICARE = 'La quota è già «Da verificare».';

// Dati della richiesta ricontrollati sul server: bambino come testo e anno
// intero non oltre l'anno di riferimento (calcolato qui, come fa la pagina).
function richiestaQuotaValida(bambinoId: unknown, anno: unknown): boolean {
  return typeof bambinoId === 'string' && annoQuotaAmmesso(anno, annoScolasticoDelMese(meseDaData(oggi())));
}

// Prezzo attuale della quota in "Prezzi": null se manca o non si legge.
async function prezzoQuota(supabase: SupabaseAdmin): Promise<number | null> {
  const { data } = await supabase.from('prezzi_predefiniti').select('quota_iscrizione').eq('id', true).maybeSingle();
  const prezzo = data?.quota_iscrizione;
  return prezzo === null || prezzo === undefined ? null : Number(prezzo);
}

// Registra l'esito del bonifico di una quota (corretto o importo diverso):
// aggiorna la riga "in attesa" (magari nata da una nota) oppure la crea. Se
// nel frattempo un altro admin l'ha registrata, non sovrascrive niente.
async function registraVerificaQuota(
  bambinoId: string,
  anno: number,
  esito: { stato: 'corretto' | 'importo_diverso'; importoRicevuto: number | null; notaBonifico: string | null }
): Promise<EsitoAzione> {
  const { supabase, user, profilo } = await requireAdmin();
  if (!richiestaQuotaValida(bambinoId, anno)) return { ok: false, messaggio: 'Richiesta non valida.' };

  const atteso = await prezzoQuota(supabase);
  if (atteso === null || atteso <= 0) {
    return { ok: false, messaggio: 'La quota di iscrizione non è impostata in «Prezzi»: impostala prima di registrare il bonifico.' };
  }

  const { data: esistente } = await supabase
    .from('quote_iscrizione')
    .select('id, stato')
    .eq('bambino_id', bambinoId)
    .eq('anno_inizio', anno)
    .maybeSingle();
  if (esistente && esistente.stato !== 'in_attesa') return { ok: false, messaggio: QUOTA_GIA_REGISTRATA };

  const adesso = new Date().toISOString();
  const campi = {
    stato: esito.stato,
    importo_atteso: atteso,
    importo_ricevuto: esito.importoRicevuto ?? atteso,
    nota_bonifico: esito.notaBonifico,
    registrata_da: user.id,
    registrata_da_nome: `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim() || user.email || 'Sconosciuto',
    registrata_il: adesso,
    updated_at: adesso,
  };

  if (esistente) {
    const { data, error } = await supabase
      .from('quote_iscrizione')
      .update(campi)
      .eq('id', esistente.id)
      .eq('stato', 'in_attesa')
      .select('id');
    if (error) return { ok: false, messaggio: 'Impossibile registrare il bonifico della quota.', dettaglio: error.message };
    if (!data || data.length === 0) return { ok: false, messaggio: QUOTA_GIA_REGISTRATA };
  } else {
    const { error } = await supabase.from('quote_iscrizione').insert({ bambino_id: bambinoId, anno_inizio: anno, ...campi });
    if (error?.code === '23505') return { ok: false, messaggio: QUOTA_GIA_REGISTRATA };
    if (error?.code === '23503') return { ok: false, messaggio: 'Bambino non trovato.' };
    if (error) return { ok: false, messaggio: 'Impossibile registrare il bonifico della quota.', dettaglio: error.message };
  }

  revalidaPagine();
  return { ok: true };
}

// ISC-16: "Bonifico corretto" sulla quota; l'importo ricevuto è quello atteso.
export async function marcaQuotaCorretta(
  bambinoId: string,
  anno: number,
  _stato: EsitoAzione,
  _formData: FormData
): Promise<EsitoAzione> {
  return registraVerificaQuota(bambinoId, anno, { stato: 'corretto', importoRicevuto: null, notaBonifico: null });
}

// ISC-17, ISC-18: "Importo diverso" sulla quota: importo ricevuto e nota
// obbligatoria, nessun mese e nessun credito/debito (si gestisce a mano).
export async function marcaQuotaImportoDiverso(
  bambinoId: string,
  anno: number,
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  const importo = formData.get('importo_ricevuto');
  const nota = formData.get('nota');
  const importoValido = validaImportoRicevuto(typeof importo === 'string' ? importo : '');
  if (!importoValido.ok) return { ok: false, messaggio: importoValido.messaggio };
  const notaValida = validaNotaBonifico(typeof nota === 'string' ? nota : '');
  if (!notaValida.ok) return { ok: false, messaggio: notaValida.messaggio };
  return registraVerificaQuota(bambinoId, anno, {
    stato: 'importo_diverso',
    importoRicevuto: importoValido.valore,
    notaBonifico: notaValida.valore,
  });
}

// ISC-19, ISC-21: "Annulla verifica": la quota torna "in attesa" senza
// importi né dati di chi l'ha registrata; la nota privata resta; i crediti/debiti
// non si toccano.
export async function resettaVerificaQuota(
  bambinoId: string,
  anno: number,
  _stato: EsitoAzione,
  _formData: FormData
): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();
  if (!richiestaQuotaValida(bambinoId, anno)) return { ok: false, messaggio: 'Richiesta non valida.' };

  const { data, error } = await supabase
    .from('quote_iscrizione')
    .update({
      stato: 'in_attesa',
      importo_atteso: null,
      importo_ricevuto: null,
      nota_bonifico: null,
      registrata_da: null,
      registrata_da_nome: null,
      registrata_il: null,
      updated_at: new Date().toISOString(),
    })
    .eq('bambino_id', bambinoId)
    .eq('anno_inizio', anno)
    .neq('stato', 'in_attesa')
    .select('id');
  if (error) return { ok: false, messaggio: 'Impossibile annullare la verifica della quota.', dettaglio: error.message };
  if (!data || data.length === 0) return { ok: false, messaggio: QUOTA_GIA_DA_VERIFICARE };

  revalidaPagine();
  return { ok: true };
}

// ISC-20: nota privata della quota. Se la riga non c'è ancora (quota "da
// verificare" mai toccata) la crea "in attesa" con la nota; una nota vuota la
// cancella. Mai nella mail ai genitori.
export async function salvaNotaQuota(
  bambinoId: string,
  anno: number,
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();
  if (!richiestaQuotaValida(bambinoId, anno)) return { ok: false, messaggio: 'Richiesta non valida.' };

  const testo = formData.get('nota');
  const nota = normalizzaNotaPagamento(typeof testo === 'string' ? testo : null);
  if (!nota.ok) return { ok: false, messaggio: nota.messaggio };

  const aggiorna = () =>
    supabase
      .from('quote_iscrizione')
      .update({ nota: nota.valore, updated_at: new Date().toISOString() })
      .eq('bambino_id', bambinoId)
      .eq('anno_inizio', anno)
      .select('id');
  const errore = (dettaglio: string): EsitoAzione => ({ ok: false, messaggio: 'Impossibile salvare la nota.', dettaglio });

  let { data, error } = await aggiorna();
  if (error) return errore(error.message);
  if (!data || data.length === 0) {
    // Niente riga: con la nota vuota non c'è nulla da cancellare; altrimenti si
    // crea, ma solo se la quota esiste davvero (prezzo maggiore di zero).
    if (nota.valore === null) return { ok: true };
    const prezzo = await prezzoQuota(supabase);
    if (prezzo === null || prezzo <= 0) {
      return { ok: false, messaggio: 'La quota di iscrizione non è impostata: non c\'è una quota a cui aggiungere la nota.' };
    }
    const { error: erroreInserimento } = await supabase
      .from('quote_iscrizione')
      .insert({ bambino_id: bambinoId, anno_inizio: anno, nota: nota.valore });
    if (erroreInserimento?.code === '23503') return { ok: false, messaggio: 'Bambino non trovato.' };
    if (erroreInserimento?.code === '23505') {
      // Creata nel frattempo da un altro admin: si aggiorna la sua.
      ({ data, error } = await aggiorna());
      if (error) return errore(error.message);
      if (!data || data.length === 0) return { ok: false, messaggio: QUOTA_GIA_REGISTRATA };
    } else if (erroreInserimento) {
      return errore(erroreInserimento.message);
    }
  }

  revalidaPagine();
  return { ok: true };
}
