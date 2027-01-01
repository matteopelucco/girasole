import { redirect } from 'next/navigation';
import { NavHeader } from '@/components/NavHeader';
import { FormConEsito } from '@/components/FormConEsito';
import { CampoImporto, FormImporti } from '@/components/FormImporti';
import { PulsanteInvio } from '@/components/PulsanteInvio';
import { EtichettaPillola } from '@/components/ui/etichetta-pillola';
import { Avviso } from '@/components/ui/avviso';
import { riquadroVariants } from '@/components/ui/riquadro';
import { Campo } from '@/components/ui/campo';
import { Selezione } from '@/components/ui/selezione';
import { requireAdmin } from '@/lib/auth';
import { sezioniAssegnabili } from '@/lib/anniScolastici';
import { formattaImporto } from '@/lib/comunicazioneRetta';
import { formattaDataOraItaliana, formattaMeseItaliano, meseDaData, meseSuccessivo, oggi } from '@/lib/date';
import { formattaImporto as formattaImportoInput, rettaPerTipo, type TipoSezione } from '@/lib/prezzi';
import { leggiPrezzi } from '@/lib/prezziDati';
import { cn } from '@/lib/utils';
import {
  aggiornaBambino,
  aggiornaCostiBambino,
  aggiungiCreditoDebito,
  eliminaCreditoDebito,
  toggleAttivaBambino,
} from '../../actions';

export const dynamic = 'force-dynamic';

export default async function BambinoDettaglioPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase, user, profilo } = await requireAdmin();

  const [{ data: bambino }, { data: sezioni }, { data: costi }, { data: creditiDebiti }, { data: anni }] = await Promise.all([
    supabase
      .from('bambini')
      .select('id, nome, cognome, data_nascita, sesso, sezione_id, note_allergie, altre_note, attiva, updated_at')
      .eq('id', params.id)
      .maybeSingle(),
    supabase.from('sezioni').select('id, nome, tipo, anno_scolastico_id').order('nome'),
    supabase
      .from('costi_bambini')
      .select(
        'prezzo_mensile, prezzo_buono_pasto, prezzo_marca_da_bollo, pre_asilo_richiesto, prezzo_pre_asilo, post_asilo_richiesto, prezzo_post_asilo, gettone_pre_asilo, gettone_post_asilo, email_promemoria, updated_at'
      )
      .eq('bambino_id', params.id)
      .maybeSingle(),
    supabase
      .from('crediti_debiti_bambini')
      .select('id, mese_competenza, importo, nota, origine, creato_da_nome, created_at, applicato_il')
      .eq('bambino_id', params.id)
      .order('created_at', { ascending: false }),
    supabase.from('anni_scolastici').select('id, nome, stato'),
  ]);

  if (!bambino) redirect('/admin');

  // specs/65: si scelgono solo le sezioni dell'anno attivo (più quella attuale).
  const idAnnoAttivo = anni?.find((anno) => anno.stato === 'attivo')?.id;
  const sezioniScelta = sezioniAssegnabili(sezioni ?? [], idAnnoAttivo, bambino.sezione_id);

  // Valori della scheda Costi (specs/55). Con la riga salvata: quelli salvati.
  // Senza (COS-02, COS-04): una PROPOSTA dai prezzi predefiniti, non salvata
  // finché l'admin non conferma; la retta segue il tipo attuale della sezione e
  // resta vuota se manca il tipo. Mai valori fissi nel codice: se i prezzi non
  // si leggono i campi restano vuoti e la pagina lo dice.
  const formatta = (valore: number | string) => formattaImportoInput(Number(valore));
  const prezziPredefiniti = costi ? null : await leggiPrezzi(supabase);
  const proposta = prezziPredefiniti?.prezzi;
  const tipoSezione = (sezioni?.find((sezione) => sezione.id === bambino.sezione_id)?.tipo ?? null) as TipoSezione | null;
  const rettaProposta = proposta
    ? rettaPerTipo(tipoSezione, { rettaMaterna: proposta.retta_materna, rettaPrimavera: proposta.retta_primavera })
    : null;
  const valoriCosti = {
    retta: costi ? formatta(costi.prezzo_mensile) : rettaProposta === null ? '' : formatta(rettaProposta),
    buonoPasto: costi ? formatta(costi.prezzo_buono_pasto) : proposta ? formatta(proposta.buono_pasto) : '',
    marcaDaBollo: costi ? formatta(costi.prezzo_marca_da_bollo) : proposta ? formatta(proposta.marca_da_bollo) : '',
    preAsilo: costi ? formatta(costi.prezzo_pre_asilo) : proposta ? formatta(proposta.abbonamento_pre_asilo) : '',
    postAsilo: costi ? formatta(costi.prezzo_post_asilo) : proposta ? formatta(proposta.abbonamento_post_asilo) : '',
    gettonePreAsilo: costi ? formatta(costi.gettone_pre_asilo) : proposta ? formatta(proposta.gettone_pre_asilo) : '',
    gettonePostAsilo: costi ? formatta(costi.gettone_post_asilo) : proposta ? formatta(proposta.gettone_post_asilo) : '',
  };
  const prezziNonLeggibili = !costi && prezziPredefiniti === null;

  // specs/58, "il mese di competenza è precompilato con la prossima
  // retta utile": suggerimento, non un vincolo (min lasciato al mese
  // corrente, mai un mese già trascorso — vedi aggiungiCreditoDebito).
  const meseSuggerito = meseSuccessivo(meseDaData(oggi()));
  const meseMinimo = meseDaData(oggi());

  return (
    <NavHeader nome={profilo?.nome || user.email || ''} ruolo={profilo?.ruolo ?? null}>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <a href="/admin" className="text-sm text-stone-600 hover:text-stone-900">
          ← Torna a Sezioni e bambini
        </a>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-medium">
            {bambino.nome} {bambino.cognome}
          </h1>
          {!bambino.attiva && (
            <EtichettaPillola className="font-normal">Disattivato</EtichettaPillola>
          )}
        </div>

        <section aria-labelledby="titolo-anagrafica" className="space-y-2">
        <h2 id="titolo-anagrafica" className="text-base font-medium">
          Anagrafica
        </h2>
        <FormConEsito
          action={aggiornaBambino}
          className={cn(riquadroVariants(), 'space-y-2 p-4')}
        >
          <input type="hidden" name="bambino_id" value={bambino.id} />
          <div className="flex gap-2">
            <Campo
              name="nome"
              required
              defaultValue={bambino.nome}
              placeholder="Nome"
              className="flex-1"
            />
            <Campo
              name="cognome"
              required
              defaultValue={bambino.cognome}
              placeholder="Cognome"
              className="flex-1"
            />
          </div>
          <div className="flex gap-2">
            <Campo
              name="data_nascita"
              type="date"
              required
              defaultValue={bambino.data_nascita ?? ''}
              aria-label="Data di nascita"
              className="flex-1"
            />
            <Selezione
              name="sesso"
              required
              defaultValue={bambino.sesso ?? ''}
              aria-label="Sesso"
              className="flex-1"
            >
              <option value="" disabled>
                Sesso
              </option>
              <option value="F">Femmina</option>
              <option value="M">Maschio</option>
            </Selezione>
          </div>
          <Selezione
            name="sezione_id"
            defaultValue={bambino.sezione_id ?? ''}
            aria-label="Sezione"
            className="w-full"
          >
            <option value="">Nessuna sezione</option>
            {sezioniScelta.map((sezione) => (
              <option key={sezione.id} value={sezione.id}>
                {sezione.nome}
                {sezione.anno_scolastico_id !== idAnnoAttivo &&
                  ` (${anni?.find((anno) => anno.id === sezione.anno_scolastico_id)?.nome ?? 'altro anno'})`}
              </option>
            ))}
          </Selezione>
          <Campo
            name="note_allergie"
            defaultValue={bambino.note_allergie ?? ''}
            placeholder="Allergie o intolleranze (opzionale)"
            className="w-full"
          />
          <Campo
            name="altre_note"
            defaultValue={bambino.altre_note ?? ''}
            placeholder="Altre note (opzionale)"
            className="w-full"
          />
          <PulsanteInvio variante="primario" misura="normale">
            Salva modifiche
          </PulsanteInvio>
          {bambino.updated_at && (
            <p className="text-xs text-stone-500">
              Ultimo salvataggio: {formattaDataOraItaliana(bambino.updated_at).replace('_', ' alle ')}
            </p>
          )}
        </FormConEsito>

        <FormConEsito action={toggleAttivaBambino}>
          <input type="hidden" name="bambino_id" value={bambino.id} />
          <input type="hidden" name="attiva_attuale" value={String(bambino.attiva)} />
          <PulsanteInvio variante="secondario" misura="normale" className="border-red-300 bg-transparent text-danger hover:bg-danger-soft">
            {bambino.attiva ? 'Disattiva bambino' : 'Riattiva bambino'}
          </PulsanteInvio>
        </FormConEsito>
        </section>

        <div className="space-y-2">
          {prezziNonLeggibili && (
            <Avviso tono="attenzione">
              Impossibile leggere i prezzi predefiniti: i campi sono vuoti. Compilali a mano prima di salvare (un
              campo vuoto vale 0).
            </Avviso>
          )}
          <FormImporti
            action={aggiornaCostiBambino}
            chiave={costi?.updated_at ?? 'nuovi'}
            className="space-y-6"
          >
            <input type="hidden" name="bambino_id" value={bambino.id} />

            <section aria-labelledby="titolo-retta-pasti" className="space-y-2">
              <h2 id="titolo-retta-pasti" className="text-base font-medium">
                Retta e pasti
              </h2>
              <div className={cn(riquadroVariants(), 'flex flex-wrap gap-2 p-4')}>
                <CampoImporto
                  name="prezzo_mensile"
                  etichetta="Prezzo retta mensile (€)"
                  nomeAccessibile="Prezzo retta mensile (€)"
                  defaultValue={valoriCosti.retta}
                  avvisoSeVuoto="Retta non impostata: se salvi senza compilarla vale 0 €."
                  className="flex-1"
                />
                <CampoImporto
                  name="prezzo_buono_pasto"
                  etichetta="Prezzo buono pasto (€)"
                  nomeAccessibile="Prezzo buono pasto (€)"
                  defaultValue={valoriCosti.buonoPasto}
                  className="flex-1"
                />
                <CampoImporto
                  name="prezzo_marca_da_bollo"
                  etichetta="Prezzo marca da bollo (€)"
                  nomeAccessibile="Prezzo marca da bollo (€)"
                  defaultValue={valoriCosti.marcaDaBollo}
                  className="flex-1"
                />
              </div>
            </section>

            <section aria-labelledby="titolo-pre-asilo" className="space-y-2">
              <h2 id="titolo-pre-asilo" className="text-base font-medium">
                Pre-asilo
              </h2>
              <div className={cn(riquadroVariants(), 'space-y-3 p-4')}>
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    name="pre_asilo_richiesto"
                    defaultChecked={costi?.pre_asilo_richiesto ?? false}
                    className="h-4 w-4"
                  />
                  Abbonamento mensile pre-asilo
                </label>
                <div className="flex flex-wrap gap-2">
                  <CampoImporto
                    name="prezzo_pre_asilo"
                    etichetta="Prezzo (€)"
                    nomeAccessibile="Prezzo pre-asilo (€)"
                    defaultValue={valoriCosti.preAsilo}
                    classeCampo="block w-36"
                  />
                  <CampoImporto
                    name="gettone_pre_asilo"
                    etichetta="Prezzo gettone (€)"
                    nomeAccessibile="Prezzo gettone pre-asilo (€)"
                    defaultValue={valoriCosti.gettonePreAsilo}
                    avvisoGettone={{ voce: 'pre', abbonamento: { name: 'prezzo_pre_asilo', defaultValue: valoriCosti.preAsilo } }}
                    classeCampo="block w-36"
                  />
                </div>
              </div>
            </section>

            <section aria-labelledby="titolo-post-asilo" className="space-y-2">
              <h2 id="titolo-post-asilo" className="text-base font-medium">
                Post-asilo
              </h2>
              <div className={cn(riquadroVariants(), 'space-y-3 p-4')}>
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    name="post_asilo_richiesto"
                    defaultChecked={costi?.post_asilo_richiesto ?? false}
                    className="h-4 w-4"
                  />
                  Abbonamento mensile post-asilo
                </label>
                <div className="flex flex-wrap gap-2">
                  <CampoImporto
                    name="prezzo_post_asilo"
                    etichetta="Prezzo (€)"
                    nomeAccessibile="Prezzo post-asilo (€)"
                    defaultValue={valoriCosti.postAsilo}
                    classeCampo="block w-36"
                  />
                  <CampoImporto
                    name="gettone_post_asilo"
                    etichetta="Prezzo gettone (€)"
                    nomeAccessibile="Prezzo gettone post-asilo (€)"
                    defaultValue={valoriCosti.gettonePostAsilo}
                    avvisoGettone={{ voce: 'post', abbonamento: { name: 'prezzo_post_asilo', defaultValue: valoriCosti.postAsilo } }}
                    classeCampo="block w-36"
                  />
                </div>
              </div>
            </section>

            <section aria-labelledby="titolo-comunicazioni" className="space-y-2">
              <h2 id="titolo-comunicazioni" className="text-base font-medium">
                Comunicazioni
              </h2>
              <div className={cn(riquadroVariants(), 'space-y-3 p-4')}>
                <label className="block text-xs text-stone-600">
                  Email promemoria retta
                  <Campo
                    name="email_promemoria"
                    defaultValue={costi?.email_promemoria ?? ''}
                    placeholder="genitore@esempio.it (opzionale, più indirizzi separati da ;)"
                    aria-label="Email promemoria retta"
                    className="mt-1 w-full"
                  />
                </label>
                <PulsanteInvio variante="primario" misura="normale">
                  Salva
                </PulsanteInvio>
                {costi?.updated_at && (
                  <p className="text-xs text-stone-500">
                    Ultimo salvataggio: {formattaDataOraItaliana(costi.updated_at).replace('_', ' alle ')}
                  </p>
                )}
              </div>
            </section>
          </FormImporti>
        </div>

        <section aria-labelledby="titolo-crediti-debiti" className="space-y-2">
          <h2 id="titolo-crediti-debiti" className="text-base font-medium">Crediti e debiti</h2>
          <p className="text-xs text-stone-600">
            Un credito o debito verso l&apos;asilo non derivante dal calcolo automatico della retta: verrà
            proposto in sola lettura nella comunicazione del mese di competenza scelto — per correggerlo prima
            dell&apos;invio, modifica o elimina la riga qui sotto.
          </p>

          {creditiDebiti && creditiDebiti.length > 0 && (
            <ul className="space-y-2">
              {creditiDebiti.map((voce) => {
                const eCredito = Number(voce.importo) < 0;
                return (
                  <li
                    key={voce.id}
                    className={cn(riquadroVariants(), 'flex flex-wrap items-center justify-between gap-2 p-3 text-sm')}
                  >
                    <div>
                      <span className={eCredito ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                        {eCredito ? 'Credito' : 'Debito'} di {formattaImporto(Math.abs(Number(voce.importo)))}
                      </span>{' '}
                      <span className="text-stone-600">— {voce.nota}</span>
                      <div className="text-xs text-stone-500">
                        {voce.applicato_il
                          ? `Conteggiato nella retta di ${formattaMeseItaliano(voce.mese_competenza)}`
                          : `Da conteggiare su ${formattaMeseItaliano(voce.mese_competenza)}`}
                        {' — '}
                        {voce.origine === 'bonifico' ? 'da verifica bonifico' : 'inserito manualmente'}, da{' '}
                        {voce.creato_da_nome} il {formattaDataOraItaliana(voce.created_at)}
                      </div>
                    </div>
                    {!voce.applicato_il && (
                      <FormConEsito action={eliminaCreditoDebito}>
                        <input type="hidden" name="id" value={voce.id} />
                        <input type="hidden" name="bambino_id" value={bambino.id} />
                        <PulsanteInvio
                          confermaMessaggio="Eliminare questo credito/debito?"
                          variante="secondario"
                          misura="piccolo"
                          className="border-red-300 bg-transparent text-danger hover:bg-danger-soft"
                        >
                          Elimina
                        </PulsanteInvio>
                      </FormConEsito>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <FormConEsito
            action={aggiungiCreditoDebito}
            className={cn(riquadroVariants(), 'space-y-3 p-4')}
          >
            <input type="hidden" name="bambino_id" value={bambino.id} />
            <div className="flex flex-wrap gap-2">
              <label className="text-xs text-stone-600">
                Tipo
                <Selezione
                  name="tipo"
                  defaultValue="debito"
                  aria-label="Tipo"
                  className="mt-1 block w-28"
                >
                  <option value="debito">Debito</option>
                  <option value="credito">Credito</option>
                </Selezione>
              </label>
              <label className="flex-1 text-xs text-stone-600">
                Importo (€)
                <Campo
                  name="importo"
                  type="number"
                  min={0.01}
                  step={0.01}
                  aria-label="Importo (€)"
                  className="mt-1 w-full"
                />
              </label>
              <label className="text-xs text-stone-600">
                Mese di competenza
                <Campo
                  name="mese_competenza"
                  type="month"
                  min={meseMinimo}
                  defaultValue={meseSuggerito}
                  aria-label="Mese di competenza"
                  className="mt-1 block"
                />
              </label>
            </div>
            <label className="block text-xs text-stone-600">
              Nota (obbligatoria)
              <Campo
                name="nota"
                required
                placeholder="Motivo del credito/debito"
                aria-label="Nota"
                className="mt-1 w-full"
              />
            </label>
            <PulsanteInvio variante="primario" misura="normale">
              Aggiungi credito/debito
            </PulsanteInvio>
          </FormConEsito>
        </section>
      </main>
    </NavHeader>
  );
}
