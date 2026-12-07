'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { ESITO_INIZIALE, type EsitoAzione } from './FormConEsito';
import { Avviso } from './ui/avviso';
import { Campo } from './ui/campo';
import { Finestra } from './ui/finestra';
import { Pulsante } from './ui/pulsante';
import { StatoBonifico } from './StatoBonifico';
import { formattaImporto } from '@/lib/comunicazioneRetta';
import { validaImportoRicevuto, validaNotaBonifico } from '@/lib/quotaIscrizione';

// Verifica del bonifico di una comunicazione già inviata, nella sezione
// "Bonifico" della finestra "Gestisci" di "Pagamenti bambino" (specs/59, specs/60) (specs/59 -
// verifica-bonifico-retta.md): due azioni ("Bonifico corretto"/
// "Importo diverso") finché è "da verificare"; una volta marcato, uno
// stato di sola lettura con un pulsante "Annulla verifica" per tornare
// "da verificare" (per correggere un click sbagliato) — se lo stato
// annullato era "importo diverso", un avviso persistente invita
// l'admin a ricontrollare i crediti/debiti del bambino (l'annullo non
// li tocca automaticamente, specs/59), con un link di cortesia alla
// sua scheda.
//
// NON usa FormConEsito/<form> (a differenza della prima versione):
// quando viveva in "Rette", ogni riga stava già dentro il <form> "Invia
// comunicazioni" che avvolge l'intera tabella — un secondo <form> annidato
// qui dentro è HTML non valido e il browser lo gestisce spaginando/
// riposizionando il contenuto in modo imprevedibile (bug osservato in
// produzione). Le azioni vengono quindi invocate direttamente come
// funzioni async (una Server Action è chiamabile così, non solo
// tramite useFormState) dentro un useTransition, con pending/esito
// gestiti a mano — stesso genere di problema, e stessa soluzione di
// "niente form annidati", già presente per "Annulla invio"/"Invia
// comunicazione singola" in questa pagina, solo che lì basta un
// formAction bindato su un bottone perché non servono altri campi;
// "Importo diverso" ne ha tre, quindi niente <form>, solo ref letti al
// click di "Conferma".
//
// Serve anche alla quota di iscrizione (specs/59, ISC-16..ISC-19): senza
// `meseSuggerito` è in "modalità quota", cioè niente campo del mese, controlli
// dell'importo e della nota con le regole della quota, e dopo "importo
// diverso" un avviso persistente che ricorda di gestire la differenza a mano
// dalla scheda del bambino (nessun credito/debito automatico).
export function VerificaBonifico({
  bambinoId,
  bambinoNome,
  totale,
  stato,
  importoRicevuto,
  nota,
  verificatoDaNome,
  verificatoIl,
  meseSuggerito,
  meseMinimo,
  marcaCorretto,
  marcaImportoErrato,
  resettaVerifica,
}: {
  // comunicazioneId non è tra le prop: `marcaCorretto`/
  // `marcaImportoErrato`/`resettaVerifica` arrivano già "bindate" a
  // quell'id dal chiamante (app/admin/pagamenti-bambino/page.tsx) — coerente con
  // lo stesso pattern già usato per "Annulla invio"/"Invia
  // comunicazione". `bambinoId` invece serve qui per il link di
  // cortesia alla scheda del bambino dopo un annullo di "importo
  // diverso".
  bambinoId: string;
  bambinoNome: string;
  totale: number;
  stato: 'in_attesa' | 'corretto' | 'importo_errato';
  importoRicevuto: number | null;
  nota: string | null;
  verificatoDaNome: string | null;
  verificatoIl: string | null;
  meseSuggerito?: string;
  meseMinimo?: string;
  marcaCorretto: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
  marcaImportoErrato: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
  resettaVerifica: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
}) {
  const [apertoModale, setApertoModale] = useState(false);
  const [esitoCorretto, setEsitoCorretto] = useState<EsitoAzione>(ESITO_INIZIALE);
  const [esitoModale, setEsitoModale] = useState<EsitoAzione>(ESITO_INIZIALE);
  const [esitoReset, setEsitoReset] = useState<EsitoAzione>(ESITO_INIZIALE);
  const [avvisaControlloConguagli, setAvvisaControlloConguagli] = useState(false);
  const [avvisaGestioneManuale, setAvvisaGestioneManuale] = useState(false);
  const modoQuota = meseSuggerito === undefined;
  const [pendingCorretto, avviaCorretto] = useTransition();
  const [pendingModale, avviaModale] = useTransition();
  const [pendingReset, avviaReset] = useTransition();
  const importoRef = useRef<HTMLInputElement>(null);
  const notaRef = useRef<HTMLInputElement>(null);
  const meseRef = useRef<HTMLInputElement>(null);

  function confermaReset(statoAttuale: 'corretto' | 'importo_errato') {
    const messaggioConferma =
      statoAttuale === 'importo_errato'
        ? `Annullare la verifica del bonifico di ${bambinoNome}? Tornerà "da verificare" — ricordati di ricontrollare i crediti/debiti eventualmente generati sulla sua scheda.`
        : `Annullare la verifica del bonifico di ${bambinoNome}? Tornerà "da verificare".`;
    if (!window.confirm(messaggioConferma)) return;

    avviaReset(async () => {
      const risultato = await resettaVerifica(ESITO_INIZIALE, new FormData());
      setEsitoReset(risultato);
      setAvvisaGestioneManuale(false);
      if (risultato.ok && statoAttuale === 'importo_errato') {
        setAvvisaControlloConguagli(true);
      }
    });
  }

  const avvisoGestioneManuale = avvisaGestioneManuale && (
    <Avviso tono="attenzione" className="mb-1 mt-1 p-2 text-xs">
      <p>
        La differenza non crea nessun credito/debito: gestiscila a mano dalla scheda di {bambinoNome} —{' '}
        <Link href={`/admin/bambini/${bambinoId}`} className="underline">
          vai alla scheda
        </Link>
      </p>
    </Avviso>
  );

  if (stato === 'corretto' || stato === 'importo_errato') {
    return (
      <div className="mt-1">
        {avvisoGestioneManuale}
        <StatoBonifico
          stato={stato}
          totale={totale}
          importoRicevuto={importoRicevuto}
          nota={nota}
          verificatoDaNome={verificatoDaNome}
          verificatoIl={verificatoIl}
        />
        <Pulsante
          variante="secondario"
          misura="piccolo"
          disabled={pendingReset}
          aria-busy={pendingReset}
          onClick={() => confermaReset(stato)}
          className="mt-1 bg-transparent px-2 py-0.5"
        >
          Annulla verifica
        </Pulsante>
        {!esitoReset.ok && (
          <Avviso tono="errore" className="mt-1 p-2 text-xs">
            <p className="font-medium">{esitoReset.messaggio}</p>
            {esitoReset.dettaglio && <p className="mt-1 text-xs text-danger">{esitoReset.dettaglio}</p>}
          </Avviso>
        )}
      </div>
    );
  }

  function confermaBonificoCorretto() {
    if (
      !window.confirm(
        `Confermi che il bonifico di ${bambinoNome} è stato ricevuto per l'importo corretto (${formattaImporto(totale)})?`
      )
    ) {
      return;
    }
    avviaCorretto(async () => {
      setEsitoCorretto(await marcaCorretto(ESITO_INIZIALE, new FormData()));
    });
  }

  // Stessa validazione "campo obbligatorio" che un <input required>
  // darebbe nativamente dentro un <form> — qui va fatta a mano, perché
  // senza <form> l'attributo required non ha alcun effetto.
  function confermaImportoErrato() {
    const importoValore = importoRef.current?.value ?? '';
    const notaValore = (notaRef.current?.value ?? '').trim();
    if (!importoValore) {
      setEsitoModale({ ok: false, messaggio: "Inserisci l'importo realmente ricevuto." });
      return;
    }
    if (!notaValore) {
      setEsitoModale({ ok: false, messaggio: 'Scrivi una nota che spieghi la differenza.' });
      return;
    }
    if (modoQuota) {
      const controlli = [validaImportoRicevuto(importoValore), validaNotaBonifico(notaValore)];
      const errore = controlli.find((c) => !c.ok);
      if (errore && !errore.ok) {
        setEsitoModale({ ok: false, messaggio: errore.messaggio });
        return;
      }
    }

    const dati = new FormData();
    dati.set('importo_ricevuto', importoValore);
    dati.set('nota', notaValore);
    if (!modoQuota) dati.set('mese_competenza', meseRef.current?.value ?? '');
    avviaModale(async () => {
      const risultato = await marcaImportoErrato(ESITO_INIZIALE, dati);
      setEsitoModale(risultato);
      if (risultato.ok) {
        setApertoModale(false);
        if (modoQuota) setAvvisaGestioneManuale(true);
      }
    });
  }

  return (
    <>
      {avvisoGestioneManuale}
      {avvisaControlloConguagli && (
        <Avviso tono="attenzione" className="mt-1 p-2 text-xs">
          Hai annullato una verifica &quot;importo diverso&quot;: ricontrolla i crediti/debiti di {bambinoNome}, non
          sono stati toccati automaticamente —{' '}
          <Link href={`/admin/bambini/${bambinoId}`} className="underline">
            vai alla scheda
          </Link>
        </Avviso>
      )}
      <StatoBonifico
        stato={stato}
        totale={totale}
        importoRicevuto={importoRicevuto}
        nota={nota}
        verificatoDaNome={verificatoDaNome}
        verificatoIl={verificatoIl}
      />
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Pulsante
          variante="secondario"
          misura="piccolo"
          disabled={pendingCorretto}
          aria-busy={pendingCorretto}
          onClick={confermaBonificoCorretto}
          className="border-emerald-300 bg-transparent px-2 py-0.5 text-success hover:bg-success-soft"
        >
          Bonifico corretto
        </Pulsante>
        <Pulsante
          variante="secondario"
          misura="piccolo"
          onClick={() => {
            setEsitoModale(ESITO_INIZIALE);
            setApertoModale(true);
          }}
          className="border-amber-300 bg-transparent px-2 py-0.5 text-warning hover:bg-warning-soft"
        >
          Importo diverso
        </Pulsante>
      </div>
      {!esitoCorretto.ok && (
        <Avviso tono="errore" className="mt-2 p-2 text-xs">
          <p className="font-medium">{esitoCorretto.messaggio}</p>
          {esitoCorretto.dettaglio && <p className="mt-1 text-xs text-danger">{esitoCorretto.dettaglio}</p>}
        </Avviso>
      )}

      {apertoModale && (
        <Finestra
          titolo={`Importo bonifico diverso — ${bambinoNome}`}
          nome={`Importo bonifico diverso per ${bambinoNome}`}
          larghezza="sm"
          onChiudi={() => setApertoModale(false)}
        >
          <div className="mt-3 space-y-3">
            <p className="text-xs text-stone-600">Importo atteso: {formattaImporto(totale)}</p>
            <label className="block text-xs text-stone-600">
              Importo ricevuto (€)
              <Campo
                ref={importoRef}
                type="number"
                min={0}
                step={0.01}
                aria-label="Importo ricevuto (€)"
                className="mt-1 w-full"
              />
            </label>
            <label className="block text-xs text-stone-600">
              Nota (obbligatoria)
              <Campo
                ref={notaRef}
                placeholder="Motivo della differenza"
                aria-label="Nota bonifico"
                className="mt-1 w-full"
              />
            </label>
            {!modoQuota && (
              <label className="block text-xs text-stone-600">
                Mese su cui conteggiare la differenza
                <Campo
                  ref={meseRef}
                  type="month"
                  min={meseMinimo}
                  defaultValue={meseSuggerito}
                  aria-label="Mese su cui conteggiare la differenza"
                  className="mt-1 w-full"
                />
              </label>
            )}
            {!esitoModale.ok && (
              <Avviso tono="errore" className="p-2">
                <p className="font-medium">{esitoModale.messaggio}</p>
                {esitoModale.dettaglio && <p className="mt-1 text-xs text-danger">{esitoModale.dettaglio}</p>}
              </Avviso>
            )}
            <div className="flex justify-end gap-2">
              <Pulsante variante="secondario" misura="normale" onClick={() => setApertoModale(false)}>
                Annulla
              </Pulsante>
              <Pulsante
                variante="primario"
                misura="normale"
                disabled={pendingModale}
                aria-busy={pendingModale}
                onClick={confermaImportoErrato}
              >
                {pendingModale ? 'Attendere…' : 'Conferma'}
              </Pulsante>
            </div>
          </div>
        </Finestra>
      )}
    </>
  );
}
