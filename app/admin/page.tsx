import Link from 'next/link';
import { NavHeader } from '@/components/NavHeader';
import { FormConEsito } from '@/components/FormConEsito';
import { PulsanteInvio } from '@/components/PulsanteInvio';
import { Avviso } from '@/components/ui/avviso';
import { EtichettaPillola } from '@/components/ui/etichetta-pillola';
import { Riquadro, riquadroVariants } from '@/components/ui/riquadro';
import { StatoVuoto } from '@/components/ui/stato-vuoto';
import { Campo } from '@/components/ui/campo';
import { Selezione } from '@/components/ui/selezione';
import { Etichetta } from '@/components/ui/etichetta';
import { SelettorePillole } from '@/components/ui/selettore-pillole';
import {
  annoDaMostrare,
  ETICHETTA_STATO_ANNO,
  proponiAnnoSuccessivo,
  type AnnoScolastico,
} from '@/lib/anniScolastici';
import { requireAdmin } from '@/lib/auth';
import { nomePrezzo, ETICHETTA_TIPO_SEZIONE, type TipoSezione } from '@/lib/prezzi';
import { calcolaPrezziESezioni } from '@/lib/prezziDati';
import { PERCORSO_PREZZI } from '@/lib/elencoAllarmi';
import { cn } from '@/lib/utils';
import {
  creaSezione,
  aggiornaTipoSezione,
  toggleAttivaSezione,
  creaAnnoScolastico,
  creaBambino,
  assegnaSezioneBambino,
} from './actions';

export const dynamic = 'force-dynamic';

export default async function AdminPage(props: {
  searchParams: Promise<{ anno?: string | string[] }>;
}) {
  const searchParams = await props.searchParams;
  const { supabase, user, profilo } = await requireAdmin();

  const [{ data: anniScolastici }, { data: tutteLeSezioni }, { data: bambini }, prezziSezioni] = await Promise.all([
    supabase.from('anni_scolastici').select('id, nome, stato, data_inizio, data_fine').order('nome'),
    supabase.from('sezioni').select('id, nome, attiva, anno_scolastico_id, tipo').order('nome'),
    supabase
      .from('bambini')
      .select('id, nome, cognome, sezione_id, note_allergie, attiva')
      .order('cognome'),
    // Riga breve vicino al form dei bambini (specs/07, #397). Se la lettura
    // non riesce la riga manca, ma la pagina funziona.
    calcolaPrezziESezioni(supabase).catch((errore) => {
      console.error('Allarme prezzi e sezioni non calcolato:', errore instanceof Error ? errore.message : errore);
      return null;
    }),
  ]);

  const tuttiBambini = bambini ?? [];
  const bambiniPerSezione = new Map<string, typeof tuttiBambini>();
  for (const bambino of tuttiBambini) {
    if (!bambino.sezione_id || !bambino.attiva) continue;
    const lista = bambiniPerSezione.get(bambino.sezione_id) ?? [];
    lista.push(bambino);
    bambiniPerSezione.set(bambino.sezione_id, lista);
  }

  // specs/65 ANN-04: si guarda un anno alla volta, e solo le sue sezioni.
  const anni = (anniScolastici ?? []) as AnnoScolastico[];
  const annoScelto = annoDaMostrare(anni, searchParams.anno);
  const annoAttivo = anni.find((anno) => anno.stato === 'attivo');
  const modificabile = !!annoScelto && annoScelto.stato !== 'concluso';
  // Bambini: si iscrivono e si assegnano solo nell'anno attivo.
  const suAnnoAttivo = annoScelto?.stato === 'attivo';
  const sezioni = (tutteLeSezioni ?? []).filter((s) => s.anno_scolastico_id === annoScelto?.id);
  const idSezioniScelte = new Set(sezioni.map((s) => s.id));
  const bambiniSenzaClasseODisattivati = tuttiBambini.filter(
    (bambino) => !bambino.sezione_id || !bambino.attiva || !idSezioniScelte.has(bambino.sezione_id)
  );
  const proposta =
    annoAttivo && !anni.some((anno) => anno.stato === 'in_preparazione')
      ? proponiAnnoSuccessivo(annoAttivo)
      : null;

  return (
    <NavHeader nome={profilo?.nome || user.email || ''} ruolo={profilo?.ruolo ?? null}>
      <main className="mx-auto max-w-3xl space-y-10 px-4 py-8">
        <section>
          <h1 className="text-lg font-medium">Anni scolastici</h1>
          {annoScelto && (
            <p data-testid="anno-scelto" className="mt-3 flex items-center gap-2 text-sm">
              <span className="font-semibold">{annoScelto.nome}</span>
              <EtichettaPillola tono={suAnnoAttivo ? 'successo' : 'neutro'}>
                {ETICHETTA_STATO_ANNO[annoScelto.stato]}
              </EtichettaPillola>
            </p>
          )}
          <SelettorePillole
            etichetta="Anno scolastico"
            className="mt-3"
            attiva={annoScelto?.id ?? ''}
            voci={anni.map((anno) => ({ id: anno.id, etichetta: anno.nome, href: `/admin?anno=${anno.id}` }))}
          />
          {!anni.length && <StatoVuoto>Nessun anno scolastico ancora creato.</StatoVuoto>}

          {proposta && (
            <FormConEsito
              action={creaAnnoScolastico}
              className={cn(riquadroVariants(), 'mt-4 space-y-3 p-4')}
            >
              <h2 className="text-sm font-medium text-stone-700">Prepara il nuovo anno</h2>
              <div className="flex flex-wrap gap-2">
                <div className="flex-1 space-y-1">
                  <Etichetta htmlFor="anno-nome">Anno scolastico</Etichetta>
                  <Campo id="anno-nome" name="nome" required defaultValue={proposta.nome} className="w-full" />
                </div>
                <div className="flex-1 space-y-1">
                  <Etichetta htmlFor="anno-inizio">Data di inizio</Etichetta>
                  <Campo
                    id="anno-inizio"
                    name="data_inizio"
                    type="date"
                    required
                    defaultValue={proposta.data_inizio}
                    className="w-full"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <Etichetta htmlFor="anno-fine">Data di fine</Etichetta>
                  <Campo
                    id="anno-fine"
                    name="data_fine"
                    type="date"
                    required
                    defaultValue={proposta.data_fine}
                    className="w-full"
                  />
                </div>
              </div>
              <PulsanteInvio variante="primario" misura="normale">
                Crea anno
              </PulsanteInvio>
            </FormConEsito>
          )}
        </section>

        <section>
          <h1 className="text-lg font-medium">Sezioni</h1>
          {annoScelto?.stato === 'concluso' && (
            <p className="mt-3 text-sm text-stone-600">Anno concluso: si può solo consultare.</p>
          )}
          {modificabile && (
            <FormConEsito action={creaSezione} resetSuOk className="mt-3 flex flex-wrap gap-2">
              <Campo
                name="nome"
                required
                placeholder="Nome sezione (es. Girasoli)"
                className="flex-1"
              />
              <input type="hidden" name="anno_scolastico_id" value={annoScelto.id} />
              <Selezione name="tipo" defaultValue="" aria-label="Tipo">
                <option value="">Nessuno</option>
                <option value="materna">Materna</option>
                <option value="primavera">Primavera</option>
              </Selezione>
              <PulsanteInvio variante="primario" misura="normale">
                Crea
              </PulsanteInvio>
            </FormConEsito>
          )}

          <ul className="mt-4 space-y-1">
            {sezioni.map((sezione) => (
              <li
                key={sezione.id}
                className={cn(
                  riquadroVariants(),
                  'rounded-lg flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm'
                )}
              >
                <span>
                  {sezione.nome}
                  {sezione.tipo && (
                    <EtichettaPillola data-testid="tipo-sezione" className="ml-2 font-normal">
                      {ETICHETTA_TIPO_SEZIONE[sezione.tipo as TipoSezione]}
                    </EtichettaPillola>
                  )}
                  {!sezione.attiva && (
                    <EtichettaPillola className="ml-2 font-normal">non attiva</EtichettaPillola>
                  )}
                </span>
                {modificabile && (
                  <>
                    <FormConEsito action={aggiornaTipoSezione} className="flex items-center gap-2">
                      <input type="hidden" name="sezione_id" value={sezione.id} />
                      <Selezione
                        name="tipo"
                        defaultValue={sezione.tipo ?? ''}
                        aria-label={`Tipo di ${sezione.nome}`}
                        misura="piccolo"
                      >
                        <option value="">Nessuno</option>
                        <option value="materna">Materna</option>
                        <option value="primavera">Primavera</option>
                      </Selezione>
                      <PulsanteInvio variante="secondario" misura="piccolo">
                        Salva tipo
                      </PulsanteInvio>
                    </FormConEsito>
                    <FormConEsito action={toggleAttivaSezione}>
                      <input type="hidden" name="sezione_id" value={sezione.id} />
                      <input type="hidden" name="attiva_attuale" value={String(sezione.attiva)} />
                      <PulsanteInvio className="text-xs text-stone-600 underline hover:text-stone-900">
                        {sezione.attiva ? 'Disattiva' : 'Riattiva'}
                      </PulsanteInvio>
                    </FormConEsito>
                  </>
                )}
              </li>
            ))}
            {!sezioni.length && (
              <li>
                <StatoVuoto>Nessuna sezione ancora creata.</StatoVuoto>
              </li>
            )}
          </ul>
        </section>

        <section>
          <h1 className="text-lg font-medium">Bambini</h1>
          {suAnnoAttivo ? (
            <>
              {prezziSezioni?.daSistemare && (
                <Avviso tono="attenzione" data-testid="avviso-prezzi-incompleti" className="mt-3">
                  <p>
                    I prezzi o i tipi delle sezioni non sono completi: la scheda dei nuovi bambini potrebbe restare
                    senza costi.
                  </p>
                  {prezziSezioni.prezziMancanti.length > 0 && (
                    <p className="mt-1">
                      Prezzi mancanti: {prezziSezioni.prezziMancanti.map(nomePrezzo).join(', ')}.{' '}
                      <Link href={PERCORSO_PREZZI} className="underline">
                        Vai a Prezzi
                      </Link>
                    </p>
                  )}
                  {prezziSezioni.sezioniSenzaTipo.length > 0 && (
                    <p className="mt-1">
                      Sezioni senza tipo: {prezziSezioni.sezioniSenzaTipo.map((sezione) => sezione.nome).join(', ')}.
                    </p>
                  )}
                </Avviso>
              )}
              <FormConEsito
                action={creaBambino}
                className={cn(riquadroVariants(), 'mt-3 space-y-2 p-4')}
              >
                <div className="flex gap-2">
                  <Campo
                    name="nome"
                    required
                    placeholder="Nome"
                    className="flex-1"
                  />
                  <Campo
                    name="cognome"
                    required
                    placeholder="Cognome"
                    className="flex-1"
                  />
                </div>
                <div className="flex gap-2">
                  <Campo
                    name="data_nascita"
                    type="date"
                    required
                    aria-label="Data di nascita"
                    className="flex-1"
                  />
                  <Selezione
                    name="sesso"
                    required
                    defaultValue=""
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
                  defaultValue=""
                  aria-label="Sezione"
                  className="w-full"
                >
                  <option value="">Nessuna sezione (assegna dopo)</option>
                  {sezioni.map((sezione) => (
                    <option key={sezione.id} value={sezione.id}>
                      {sezione.nome}
                    </option>
                  ))}
                </Selezione>
                <Campo
                  name="note_allergie"
                  placeholder="Allergie o intolleranze (opzionale)"
                  className="w-full"
                />
                <Campo
                  name="altre_note"
                  placeholder="Altre note (opzionale)"
                  className="w-full"
                />
                <PulsanteInvio variante="primario" misura="normale">
                  Aggiungi bambino
                </PulsanteInvio>
              </FormConEsito>
            </>
          ) : (
            <p className="mt-3 text-sm text-stone-600">
              I bambini si aggiungono e si assegnano solo nell&apos;anno attivo.
            </p>
          )}

          <div id="classi-e-bambini-assegnati" className="mt-6 space-y-4">
            <h2 className="text-sm font-medium text-stone-700">Classi e bambini assegnati</h2>
            {sezioni.map((sezione) => {
              const lista = bambiniPerSezione.get(sezione.id) ?? [];
              return (
                <Riquadro key={sezione.id} className="rounded-lg p-3">
                  <h3 className="text-sm font-semibold">{sezione.nome}</h3>
                  <ul className="mt-2 space-y-1">
                    {lista.map((bambino) => (
                      <li
                        key={bambino.id}
                        className="flex items-center justify-between rounded-lg border border-stone-100 px-3 py-2 text-sm"
                      >
                        <Link href={`/admin/bambini/${bambino.id}`} className="hover:underline">
                          {bambino.nome} {bambino.cognome}
                        </Link>
                        {bambino.note_allergie && (
                          <EtichettaPillola className="bg-amber-100 font-medium text-amber-800">
                            {bambino.note_allergie}
                          </EtichettaPillola>
                        )}
                      </li>
                    ))}
                    {!lista.length && (
                      <li className="text-xs text-stone-600">Nessun bambino assegnato.</li>
                    )}
                  </ul>
                </Riquadro>
              );
            })}
            {!sezioni.length && (
              <StatoVuoto>Nessuna sezione ancora creata.</StatoVuoto>
            )}
          </div>

          {suAnnoAttivo && (
            <Riquadro id="bambini-senza-classe" className="mt-6 rounded-lg p-3">
              <h2 className="text-sm font-medium text-stone-700">Bambini senza classe o disattivati</h2>
              <ul className="mt-2 space-y-2">
                {bambiniSenzaClasseODisattivati.map((bambino) => (
                  <li key={bambino.id} className="rounded-lg border border-stone-100 px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/admin/bambini/${bambino.id}`} className="hover:underline">
                        {bambino.nome} {bambino.cognome}
                      </Link>
                      {!bambino.attiva && (
                        <EtichettaPillola className="font-normal">Disattivato</EtichettaPillola>
                      )}
                    </div>
                    <FormConEsito action={assegnaSezioneBambino} className="mt-2 flex items-center gap-2">
                      <input type="hidden" name="bambino_id" value={bambino.id} />
                      <Selezione
                        name="sezione_id"
                        required
                        defaultValue=""
                        aria-label={`Sezione per ${bambino.nome} ${bambino.cognome}`}
                        misura="piccolo"
                      >
                        <option value="" disabled>
                          Assegna a...
                        </option>
                        {sezioni.map((sezione) => (
                          <option key={sezione.id} value={sezione.id}>
                            {sezione.nome}
                          </option>
                        ))}
                      </Selezione>
                      <PulsanteInvio variante="secondario" misura="piccolo">
                        Assegna
                      </PulsanteInvio>
                    </FormConEsito>
                  </li>
                ))}
                {!bambiniSenzaClasseODisattivati.length && (
                  <li className="text-xs text-stone-600">Nessuno.</li>
                )}
              </ul>
            </Riquadro>
          )}
        </section>
      </main>
    </NavHeader>
  );
}
