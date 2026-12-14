'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormConEsito, type EsitoAzione } from './FormConEsito';
import { PulsanteInvio } from './PulsanteInvio';
import { Avviso } from './ui/avviso';
import { Finestra } from './ui/finestra';
import { Pulsante } from './ui/pulsante';
import { MESSAGGIO_DATI_CAMBIATI } from '@/lib/mailGiornalieraRojac';

// Pulsante "Conferma pasti" con anteprima della mail giornaliera a Rojac
// (specs/16, issue #457): mostra destinatario, oggetto e corpo così come
// partiranno, già calcolati dal server, e comunica i pasti solo dopo
// "Conferma". Il client manda all'azione solo la data e l'impronta del
// contenuto che la persona ha visto: il server ricalcola tutto e, se
// l'impronta non coincide, non registra nulla. La finestra (components/ui/
// finestra.tsx) tiene il focus dentro, si chiude con Esc e riporta il focus
// su "Conferma pasti" (come specs/61).
export function ConfermaPastiRojac({
  azione,
  data,
  impronta,
  telefono,
  destinatario,
  avviso,
  oggetto,
  corpo,
  pastiBambini,
  pastiInsegnanti,
  totalePasti,
}: {
  azione: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
  data: string;
  impronta: string;
  telefono: string;
  destinatario: string | null;
  // Cosa non andrà come previsto con la mail (data passata, Rojac non
  // configurato), già scritto; null se parte normalmente.
  avviso: string | null;
  oggetto: string;
  corpo: string;
  pastiBambini: number;
  pastiInsegnanti: number;
  totalePasti: number;
}) {
  const [aperta, setAperta] = useState(false);
  const router = useRouter();

  // Dati cambiati dopo l'anteprima: l'errore resta visibile e la pagina si
  // aggiorna, così l'anteprima mostra subito il contenuto nuovo da rileggere.
  async function azioneEAggiorna(stato: EsitoAzione, formData: FormData): Promise<EsitoAzione> {
    const esito = await azione(stato, formData);
    if (!esito.ok && esito.messaggio === MESSAGGIO_DATI_CAMBIATI) router.refresh();
    return esito;
  }

  return (
    <>
      <Pulsante variante="primario" misura="normale" onClick={() => setAperta(true)}>
        Conferma pasti
      </Pulsante>

      {aperta && (
        <Finestra titolo="Conferma pasti a Rojac" larghezza="lg" onChiudi={() => setAperta(false)}>
          <p className="mt-3 text-sm text-stone-700">
            Conferma <strong className="text-2xl font-extrabold">{pastiBambini}</strong> pasti a Rojac (
            <span className="whitespace-nowrap">{telefono}</span>)
          </p>
          {avviso && (
            <Avviso tono="attenzione" className="mt-3 p-3">
              {avviso}
            </Avviso>
          )}
          <dl className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <div className="flex gap-1">
                <dt>Pasti bambini:</dt>
                <dd className="font-medium">{pastiBambini}</dd>
              </div>
              <div className="flex gap-1">
                <dt>Pasti insegnanti:</dt>
                <dd className="font-medium">{pastiInsegnanti}</dd>
              </div>
              <div className="flex gap-1">
                <dt>Totale pasti:</dt>
                <dd className="font-semibold">{totalePasti}</dd>
              </div>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-stone-500">A</dt>
              <dd className="wrap-anywhere">{destinatario ?? 'indirizzo di Rojac non configurato'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-stone-500">Oggetto</dt>
              <dd className="wrap-anywhere">{oggetto}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase text-stone-500">Corpo</dt>
              <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-stone-50 p-2 text-stone-700 wrap-anywhere">
                {corpo}
              </dd>
            </div>
          </dl>
          <FormConEsito
            action={azioneEAggiorna}
            className="mt-4 flex flex-wrap justify-end gap-2"
            titoloPopupErrore="Pasti non comunicati"
          >
            <input type="hidden" name="data" value={data} />
            <input type="hidden" name="impronta" value={impronta} />
            <Pulsante variante="secondario" misura="normale" onClick={() => setAperta(false)}>
              Annulla
            </Pulsante>
            <PulsanteInvio variante="primario" misura="normale">
              Conferma
            </PulsanteInvio>
          </FormConEsito>
        </Finestra>
      )}
    </>
  );
}
