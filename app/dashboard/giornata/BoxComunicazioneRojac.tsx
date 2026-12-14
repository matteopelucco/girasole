import type { SupabaseClient } from '@supabase/supabase-js';
import { CardRiepilogo } from '@/components/CardRiepilogo';
import { ConfermaPastiRojac } from '@/components/ConfermaPastiRojac';
import { Avviso } from '@/components/ui/avviso';
import { puoScrivereData, requireProfilo } from '@/lib/auth';
import { testoEsitoMailRojac, type EsitoMailRojac } from '@/lib/emailPastiRojac';
import { caricaAnteprimaMailRojac } from '@/lib/mailGiornalieraRojacDati';
import {
  AVVISO_MAIL_ROJAC_FALLITA,
  AVVISO_MAIL_ROJAC_NON_CONFIGURATA,
  avvisoAnteprimaMailRojac,
  esitoMailRojacValido,
  nomeComunicante,
} from '@/lib/mailGiornalieraRojac';
import { formattaDataOraItaliana } from '@/lib/date';
import {
  bambiniSenzaPresenzaOggiTuttoAsilo,
  bambiniConIncoerenzeOggiTuttoAsilo,
  TELEFONO_ROJAC,
  type BambinoSenzaPresenza,
} from '@/lib/pastiRojac';
import type { BambinoConIncoerenze } from '@/lib/consistenza';
import { comunicaPastiRojac } from '../pasti/actions';

export type ComunicazioneGiorno = {
  numero_pasti: number;
  comunicato_at: string;
  comunicato_da_nome: string;
};

const TITOLO = 'Comunicazione pasti a Rojac';

// Esito della mail a Rojac registrato dopo la comunicazione (migration
// 0080): null se non c'è (comunicazione precedente alla funzione, o scrittura
// non riuscita) o se la lettura fallisce: la riga è solo informativa.
// grant-check: authenticated
async function leggiEsitoMailRojac(supabase: SupabaseClient, data: string): Promise<EsitoMailRojac | null> {
  const { data: riga } = await supabase
    .from('invii_mail_giornaliera_rojac')
    .select('esito')
    .eq('data', data)
    .maybeSingle();
  return esitoMailRojacValido(riga?.esito) ? riga.esito : null;
}

// Messaggio di blocco con l'elenco dei bambini da correggere (presenza
// mancante o dati incoerenti, specs/16): ogni bambino la cui card è in
// questa stessa pagina è un'ancora alla sua card (#bambino-<id>), gli
// altri sono testo semplice. Nomi senza spazi anche molto lunghi (es.
// quelli generati dagli e2e): overflow-wrap:anywhere li spezza invece di
// allargare la pagina oltre lo schermo del telefono (specs/10, 375px).
function BloccoComunicazione({
  messaggio,
  etichettaElenco,
  bambini,
  idBambiniInPagina,
}: {
  messaggio: string;
  etichettaElenco: string;
  bambini: { id: string; nome: string; cognome: string; dettagli: string[] }[];
  idBambiniInPagina: Set<string>;
}) {
  return (
    <div className="rounded-lg border border-stone-300 bg-stone-50 p-3 text-sm text-stone-700">
      <p>{messaggio}</p>
      <ul aria-label={etichettaElenco} className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
        {bambini.map((b) => (
          <li key={b.id}>
            {idBambiniInPagina.has(b.id) ? (
              <a href={`#bambino-${b.id}`} className="font-medium underline">
                {b.nome} {b.cognome}
              </a>
            ) : (
              <>
                {b.nome} {b.cognome}
              </>
            )}
            {b.dettagli.length > 0 && <> — {b.dettagli.join(' ')}</>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Box di comunicazione pasti a Rojac (specs/16), in cima alla schermata
// "Presenze e pasti" dentro la card del riepilogo aggregato (specs/10). Un'unica
// azione al giorno sull'intero asilo, non sulle sole sezioni visibili a
// chi guarda: conteggi e controlli passano da RPC con la sessione di chi
// guarda (migration 0056), senza service_role. Solo maestra e admin: la pagina non lo renderizza (né
// legge pasti_comunicati) per l'assistente. Il pulsante "Conferma pasti"
// compare solo se tutti i bambini attivi hanno una presenza e nessuno ha
// dati incoerenti (pasti > presenti, specs/16): altrimenti, al suo posto,
// i messaggi di blocco con l'elenco dei bambini da correggere.
// grant-check: authenticated
export async function BoxComunicazioneRojac({
  supabase,
  data,
  ruolo,
  comunicazione,
  idBambiniInPagina,
  capitoloDiCard,
}: {
  supabase: SupabaseClient;
  data: string;
  ruolo: string | null;
  comunicazione: ComunicazioneGiorno | null;
  idBambiniInPagina: Set<string>;
  capitoloDiCard: boolean;
}) {
  let contenuto;
  if (comunicazione) {
    const esitoMail = await leggiEsitoMailRojac(supabase, data);
    contenuto = (
      <div className="space-y-2">
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <span aria-hidden="true" className="text-green-600">
            ✓
          </span>{' '}
          Pasti comunicati a Rojac il {formattaDataOraItaliana(comunicazione.comunicato_at)}:{' '}
          {comunicazione.numero_pasti} pasti (da {comunicazione.comunicato_da_nome}).
          {esitoMail && <> Mail a Rojac: {testoEsitoMailRojac(esitoMail)}.</>}
        </p>
        {(esitoMail === 'fallita' || esitoMail === 'non_configurata') && (
          <Avviso tono="attenzione" role="alert" className="p-3">
            {esitoMail === 'fallita' ? AVVISO_MAIL_ROJAC_FALLITA : AVVISO_MAIL_ROJAC_NON_CONFIGURATA}
          </Avviso>
        )}
      </div>
    );
  } else if (!puoScrivereData(ruolo, data)) {
    return null;
  } else {
    // Le RPC rifiutano chi non ha il permesso (o una data non consentita,
    // es. orologi app/database sfasati a cavallo della mezzanotte): senza i
    // controlli non si offre il pulsante, invece di mandare in errore
    // l'intera pagina. Nessun permesso allargato.
    let controlli: [BambinoSenzaPresenza[], BambinoConIncoerenze[]] | null = null;
    try {
      controlli = await Promise.all([
        bambiniSenzaPresenzaOggiTuttoAsilo(supabase, data),
        bambiniConIncoerenzeOggiTuttoAsilo(supabase, data),
      ]);
    } catch (errore) {
      console.error('BoxComunicazioneRojac: controlli di comunicazione non disponibili', errore);
    }
    const [bambiniSenzaPresenza, bambiniIncoerenti] = controlli ?? [[], []];
    if (!controlli) {
      contenuto = (
        <p className="rounded-lg border border-stone-300 bg-stone-50 p-3 text-sm text-stone-700">
          Al momento non è possibile verificare le presenze e i pasti per la comunicazione a Rojac. Ricarica la
          pagina.
        </p>
      );
    } else if (bambiniSenzaPresenza.length > 0 || bambiniIncoerenti.length > 0) {
      contenuto = (
        <div className="space-y-3">
          {bambiniSenzaPresenza.length > 0 && (
            <BloccoComunicazione
              messaggio={`Non puoi ancora comunicare i pasti: ${bambiniSenzaPresenza.length} ${bambiniSenzaPresenza.length === 1 ? 'bambino non ha' : 'bambini non hanno'} ancora la presenza segnata per oggi.`}
              etichettaElenco="Bambini senza presenza"
              bambini={bambiniSenzaPresenza.map((b) => ({ ...b, dettagli: [] }))}
              idBambiniInPagina={idBambiniInPagina}
            />
          )}
          {bambiniIncoerenti.length > 0 && (
            <BloccoComunicazione
              messaggio={`Non puoi ancora comunicare i pasti: ${bambiniIncoerenti.length} ${bambiniIncoerenti.length === 1 ? 'bambino ha' : 'bambini hanno'} dati incoerenti (i pasti segnati sono più dei bambini presenti). Correggi presenza o pasto.`}
              etichettaElenco="Bambini con dati incoerenti"
              bambini={bambiniIncoerenti.map((b) => ({ ...b, dettagli: b.problemi }))}
              idBambiniInPagina={idBambiniInPagina}
            />
          )}
        </div>
      );
    } else {
      // Anteprima della mail: se non si riesce a comporla non si offre la
      // conferma (stesso criterio dei controlli sopra).
      let anteprima = null;
      try {
        const { user, profilo } = await requireProfilo();
        anteprima = await caricaAnteprimaMailRojac(supabase, data, nomeComunicante(profilo, user.email));
      } catch (errore) {
        console.error('BoxComunicazioneRojac: anteprima non disponibile', errore instanceof Error ? errore.message : '');
      }
      contenuto = anteprima ? (
        <ConfermaPastiRojac
          azione={comunicaPastiRojac}
          data={data}
          impronta={anteprima.impronta}
          telefono={TELEFONO_ROJAC}
          destinatario={anteprima.destinatario}
          avviso={avvisoAnteprimaMailRojac(anteprima.previsione)}
          oggetto={anteprima.oggetto}
          corpo={anteprima.testo}
          pastiBambini={anteprima.pastiBambini}
          pastiInsegnanti={anteprima.pastiInsegnanti}
          totalePasti={anteprima.totalePasti}
        />
      ) : (
        <p className="rounded-lg border border-stone-300 bg-stone-50 p-3 text-sm text-stone-700">
          Al momento non è possibile preparare la mail a Rojac. Ricarica la pagina.
        </p>
      );
    }
  }

  // Di norma è un capitolo dentro la card "Riepilogo giornaliero"
  // (specs/10); se quella card non c'è (nessun bambino visibile a chi
  // guarda, ma l'asilo ne ha) resta una card a sé.
  if (!capitoloDiCard) {
    return (
      <div id="comunicazione-rojac" className="scroll-mt-4">
        <CardRiepilogo titolo={TITOLO}>{contenuto}</CardRiepilogo>
      </div>
    );
  }
  return (
    <section id="comunicazione-rojac" className="mt-3 scroll-mt-4 border-t border-border pt-3">
      <h3 className="mb-2 text-sm font-semibold text-stone-800">{TITOLO}</h3>
      {contenuto}
    </section>
  );
}
