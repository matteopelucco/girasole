'use server';

import { revalidatePath } from 'next/cache';
import { PERCORSO_GIORNATA } from '@/lib/giornata';
import { requireProfilo, assicuraScrivibile, assicuraAccessoPasti, puoScrivereData } from '@/lib/auth';
import { assicuraGiornoApribile } from '@/lib/calendarioScolastico';
import {
  bambiniSenzaPresenzaOggiTuttoAsilo,
  bambiniConIncoerenzeOggiTuttoAsilo,
  comunicaPastiRojacDb,
} from '@/lib/pastiRojac';
import { destinatarioNotifiche, destinatarioRojac, inviaEmail } from '@/lib/email';
import { formattaDataItaliana, oggi } from '@/lib/date';
import { componiNotificaAsilo, type EsitoMailRojac } from '@/lib/emailPastiRojac';
import { caricaAnteprimaMailRojac } from '@/lib/mailGiornalieraRojacDati';
import {
  esitoDopoInvioMail,
  MESSAGGIO_DATI_CAMBIATI,
  nomeComunicante,
  oggettoSenzaAcapo,
  previsioneMailRojac,
} from '@/lib/mailGiornalieraRojac';
import { normalizzaNotaPasto } from '@/lib/notaPasto';
import type { EsitoAzione } from '@/components/FormConEsito';
import type { SupabaseClient } from '@supabase/supabase-js';

type StatoPasto = 'si' | 'no';

// Un bambino "assente" non può avere un pasto segnato (specs/14 -
// segna-pasto.md): controllo esplicito qui per un messaggio d'errore
// chiaro, oltre al trigger DB che è la difesa reale (vedi
// supabase/migrations/0012_pasto_senza_parziale.sql).
async function assicuraNonAssente(supabase: SupabaseClient, bambinoId: string, data: string) {
  const { data: presenza } = await supabase
    .from('presenze')
    .select('stato')
    .eq('bambino_id', bambinoId)
    .eq('data', data)
    .maybeSingle();
  if (presenza?.stato === 'assente') {
    throw new Error('Impossibile segnare il pasto: il bambino è assente in questa data.');
  }
}

// La nota pasto (`pasti.note`, issue #455, specs/14) ha un'azione propria
// (salvaNotaPasto): l'upsert non include `note`, quindi sui record
// esistenti ON CONFLICT aggiorna solo le colonne passate e segnare Sì/No
// non la azzera.
export async function segnaPasto(bambinoId: string, mangiato: StatoPasto, data: string) {
  const { supabase, user, profilo } = await requireProfilo();
  assicuraAccessoPasti(profilo?.ruolo);
  assicuraScrivibile(profilo?.ruolo, data);
  await assicuraGiornoApribile(supabase, data);
  await assicuraNonAssente(supabase, bambinoId, data);

  const { error } = await supabase.from('pasti').upsert(
    { bambino_id: bambinoId, data, mangiato, inserito_da: user.id },
    { onConflict: 'bambino_id,data' }
  );
  if (error) throw new Error(`Impossibile salvare il pasto: ${error.message}`);

  revalidatePath(PERCORSO_GIORNATA);
}

// Salva la nota pasto del giorno (specs/14, issue #455): solo per un
// pasto già segnato "sì", stessa regola di scrittura del pasto (maestra
// solo oggi, admin qualunque data; dopo la comunicazione la maestra è
// bloccata dal trigger pasti_blocca_se_comunicato). Tetto di 500
// caratteri qui (nessun vincolo nel database).
export async function salvaNotaPasto(bambinoId: string, data: string, formData: FormData) {
  const { supabase, profilo } = await requireProfilo();
  assicuraAccessoPasti(profilo?.ruolo);
  assicuraScrivibile(profilo?.ruolo, data);
  await assicuraGiornoApribile(supabase, data);

  const esito = normalizzaNotaPasto(formData.get('nota_pasto') as string | null);
  if (!esito.ok) throw new Error(esito.messaggio);

  const { data: righe, error } = await supabase
    .from('pasti')
    .update({ note: esito.valore })
    .eq('bambino_id', bambinoId)
    .eq('data', data)
    .eq('mangiato', 'si')
    .select('bambino_id');
  if (error) throw new Error(`Impossibile salvare la nota pasto: ${error.message}`);
  if (!righe?.length) throw new Error('Impossibile salvare la nota pasto: il pasto non è segnato "sì".');

  revalidatePath(PERCORSO_GIORNATA);
}

// Modello della notifica all'asilo quando la riga non si legge (non
// dovrebbe succedere: la migration 0079 la inserisce): lo stesso testo di
// default, così la notifica parte comunque.
const MODELLO_NOTIFICA_DI_RIPIEGO = {
  oggetto: 'Pasti comunicati a Rojac — {{data}}',
  corpo: '{{comunicato_da}} ha comunicato a Rojac {{numero_pasti}} pasti per il {{data}}.\n\nMail a Rojac: {{esito_mail_rojac}}',
};

// Esito dell'invio a Rojac: scritto DOPO l'invio nel registro in sola
// aggiunta (migration 0080), perché `pasti_comunicati` è immutabile.
// Best-effort: se la scrittura fallisce la comunicazione resta valida.
// grant-check: authenticated
async function registraEsitoMailRojac(
  supabase: SupabaseClient,
  data: string,
  esito: EsitoMailRojac,
  utenteId: string
): Promise<void> {
  const { error } = await supabase
    .from('invii_mail_giornaliera_rojac')
    .insert({ data, esito, registrato_da: utenteId });
  if (error) console.error('comunicaPastiRojac: registrazione esito mail non riuscita', error.code);
}

// Notifica all'asilo con il suo modello e l'esito della mail a Rojac.
// Best-effort. Niente nomi o note dei bambini: solo chi comunica e i numeri.
async function inviaNotificaAsilo(
  supabase: SupabaseClient,
  dati: { data: string; numeroPasti: number; comunicatoDa: string; esito: EsitoMailRojac }
): Promise<void> {
  try {
    const { data: modelli } = await supabase.rpc('modello_email_rojac_notifica');
    const modello = (modelli as { oggetto: string; corpo: string }[] | null)?.[0] ?? MODELLO_NOTIFICA_DI_RIPIEGO;
    const mail = componiNotificaAsilo(modello, {
      data: formattaDataItaliana(dati.data),
      numeroPasti: dati.numeroPasti,
      comunicatoDa: dati.comunicatoDa,
      esito: dati.esito,
    });
    await inviaEmail({ a: destinatarioNotifiche(), oggetto: oggettoSenzaAcapo(mail.oggetto), html: mail.html });
  } catch (erroreEmail) {
    console.error('comunicaPastiRojac: invio email di notifica fallito', erroreEmail);
  }
}

// Comunica a Rojac il totale dei pasti dell'INTERO asilo per una data
// (specs/16 - comunicazione-pasti-rojac.md — corretto in corso d'opera:
// non è un'azione per singola classe, è un'unica comunicazione al
// giorno su tutte le classi). Registra un log immutabile (numero di
// pasti "sì" ricalcolato in quel momento su tutto l'asilo, chi ha
// confermato) che da quel momento blocca la modifica dei pasti per la
// maestra, in qualunque classe (non per l'admin — vedi il trigger
// pasti_blocca_se_comunicato in
// supabase/migrations/0020_pasti_comunicati_globale.sql, che è la
// difesa reale). Controlli di blocco e registrazione sono RPC con la
// sessione dell'utente, senza service_role key (migrations 0056 e 0057:
// una sessione maestra vede via RLS solo le proprie sezioni, ma il
// totale da comunicare è sull'intero asilo; ruolo, totale e nome sono
// verificati/calcolati dentro la funzione, e l'INSERT diretto in
// pasti_comunicati non è più concesso ad authenticated). I controlli
// qui sotto servono solo a dare messaggi chiari prima dell'RPC, che li
// ripete come difesa reale.
// Alla conferma il server ricalcola la mail giornaliera a Rojac (elenco,
// modello, numero) e ne confronta l'impronta con quella dell'anteprima che
// la persona ha visto (campo `impronta`): se diversa non registra nulla
// (specs/16). Registrata la comunicazione, la mail parte SOLO se la data è
// oggi e Rojac è configurato; l'esito (inviata / fallita / data passata /
// non configurato) si registra dopo l'invio e finisce nella notifica
// all'asilo. Un invio fallito non annulla la comunicazione.
// Segue la firma di useFormState (FormConEsito/ConfermaAzione), a
// differenza di segnaPasto sopra che non ha bisogno del
// feedback avviato/riuscito/fallita di specs/05.
export async function comunicaPastiRojac(_stato: EsitoAzione, formData: FormData): Promise<EsitoAzione> {
  const { supabase, user, profilo } = await requireProfilo();
  assicuraAccessoPasti(profilo?.ruolo);

  const data = formData.get('data') as string;
  const improntaAnteprima = formData.get('impronta');
  if (!data) return { ok: false, messaggio: 'Dati non validi.' };

  if (!puoScrivereData(profilo?.ruolo, data)) {
    return { ok: false, messaggio: 'Le maestre possono comunicare solo i pasti della giornata odierna.' };
  }

  const numeroSenzaPresenza = (await bambiniSenzaPresenzaOggiTuttoAsilo(supabase, data)).length;
  if (numeroSenzaPresenza > 0) {
    return {
      ok: false,
      messaggio: `Impossibile comunicare i pasti: ${numeroSenzaPresenza} ${numeroSenzaPresenza === 1 ? 'bambino non ha' : 'bambini non hanno'} ancora la presenza segnata per oggi.`,
    };
  }

  // Pasti segnati > presenti (specs/16): la pagina non offre il pulsante
  // in questo caso, ma potrebbe essere stata aperta prima della modifica
  // che ha creato l'incoerenza — il controllo è ripetuto qui, prima di
  // registrare la comunicazione (che è irreversibile).
  const incoerenti = await bambiniConIncoerenzeOggiTuttoAsilo(supabase, data);
  if (incoerenti.length > 0) {
    const elenco = incoerenti.map((b) => `${b.nome} ${b.cognome}`).join(', ');
    return {
      ok: false,
      messaggio: `Impossibile comunicare i pasti: ${incoerenti.length === 1 ? 'un bambino ha' : `${incoerenti.length} bambini hanno`} dati incoerenti (${elenco}). Correggi presenza o pasto e riprova.`,
    };
  }

  // Anteprima ricalcolata ora e confrontata con quella vista dalla persona:
  // se qualcosa che compare nella mail è cambiato, non si registra nulla.
  const comunicatoDa = nomeComunicante(profilo, user.email);
  let mail;
  try {
    mail = await caricaAnteprimaMailRojac(supabase, data, comunicatoDa);
  } catch (errore) {
    console.error('comunicaPastiRojac: anteprima non calcolabile', errore instanceof Error ? errore.message : '');
    return { ok: false, messaggio: 'Impossibile preparare la mail a Rojac. Ricarica la pagina e riprova.' };
  }
  if (typeof improntaAnteprima !== 'string' || improntaAnteprima !== mail.impronta) {
    return { ok: false, messaggio: MESSAGGIO_DATI_CAMBIATI };
  }

  // Totale e nome di chi comunica li decide il database (RPC
  // comunica_pasti_rojac, migration 0057): non vengono passati dall'app.
  const { esito, errore } = await comunicaPastiRojacDb(supabase, data);
  if (!esito) {
    if (errore?.code === '23505') {
      return { ok: false, messaggio: 'I pasti di oggi sono già stati comunicati a Rojac.' };
    }
    return { ok: false, messaggio: 'Impossibile comunicare i pasti a Rojac.', dettaglio: errore?.message };
  }
  const { numero: numeroPasti, nome: comunicatoDaNome } = esito;

  // Mail a Rojac (specs/16): solo se la data è oggi e l'indirizzo c'è. A:
  // Rojac, nessuno in copia, risposte all'asilo. Il contenuto è quello
  // dell'anteprima (stessa impronta). Un errore non annulla la
  // comunicazione e non porta con sé nomi o note nei log.
  const destinatario = destinatarioRojac();
  const previsione = previsioneMailRojac(data, oggi(), destinatario);
  let inviata = false;
  if (previsione === 'si_invia' && destinatario) {
    try {
      await inviaEmail({
        a: destinatario,
        rispondiA: destinatarioNotifiche(),
        oggetto: mail.oggetto,
        html: mail.html,
      });
      inviata = true;
    } catch (erroreInvio) {
      // Solo il codice di stato: il testo dell'errore potrebbe citare il
      // contenuto della mail (nomi e note dei bambini).
      const stato = erroreInvio instanceof Error ? /\((\d{3})\)/.exec(erroreInvio.message)?.[1] : undefined;
      console.error(`comunicaPastiRojac: invio della mail a Rojac fallito${stato ? ` (${stato})` : ''}`);
    }
  }
  const esitoMail = esitoDopoInvioMail(previsione, inviata);
  await registraEsitoMailRojac(supabase, data, esitoMail, user.id);

  await inviaNotificaAsilo(supabase, { data, numeroPasti, comunicatoDa: comunicatoDaNome, esito: esitoMail });

  revalidatePath(PERCORSO_GIORNATA);
  return { ok: true };
}
