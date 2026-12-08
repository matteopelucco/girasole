import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { NavHeader } from '@/components/NavHeader';
import { AnnullaInvioRetta } from '@/components/AnnullaInvioRetta';
import { GestionePagamento } from '@/components/GestionePagamento';
import { IconaNota } from '@/components/icone';
import { ModificaImporti } from '@/components/ModificaImporti';
import { NotaPagamento } from '@/components/NotaPagamento';
import { StoricoModifiche } from '@/components/StoricoModifiche';
import { VerificaBonifico } from '@/components/VerificaBonifico';
import { Avviso } from '@/components/ui/avviso';
import { Etichetta } from '@/components/ui/etichetta';
import { EtichettaPillola } from '@/components/ui/etichetta-pillola';
import { Pulsante } from '@/components/ui/pulsante';
import { Selezione } from '@/components/ui/selezione';
import { StatoVuoto } from '@/components/ui/stato-vuoto';
import { Tabella, TabellaCella, TabellaCorpo, TabellaIntestazione, TabellaPiede, TabellaRiga, TabellaScorrevole, TabellaTitolo } from '@/components/ui/tabella';
import { requireAdmin } from '@/lib/auth';
import { formattaImporto } from '@/lib/comunicazioneRetta';
import { formattaDataOraItaliana, formattaMeseItaliano, meseDaData, meseSuccessivo, oggi } from '@/lib/date';
import {
  annoScolasticoDelMese,
  annoScolasticoRichiesto,
  annullaInvioPossibile,
  ETICHETTE_VOCI,
  etichettaAnnoScolastico,
  mesiAnnoScolastico,
  statoPagamento,
  vociComunicazione,
  type StatoPagamento,
} from '@/lib/pagamentiBambino';
import { esitoRigaQuota, importoQuota, quotaPagata, statoQuotaInBreve, totaleAnnoConQuota, type StatoQuota } from '@/lib/quotaIscrizione';
import { valoriDaComunicazione, type ModificaStorico } from '@/lib/modificaImporti';
import { annullaComunicazioneRetta } from '@/app/admin/rette/actions';
import {
  marcaBonificoCorretto,
  marcaBonificoImportoErrato,
  marcaQuotaCorretta,
  marcaQuotaImportoDiverso,
  modificaImportiComunicazione,
  resettaVerificaBonifico,
  resettaVerificaQuota,
  salvaNotaPagamento,
  salvaNotaQuota,
} from './actions';

export const dynamic = 'force-dynamic';

// Data e ora di un istante ("gg/mm/aaaa" e "hh:mm"): il formato base le
// separa con "_", pensato per i log.
function dataEOra(istante: string): { data: string; ora: string } {
  const [data, ora] = formattaDataOraItaliana(istante).split('_');
  return { data, ora };
}

// Larghezze delle colonne delle voci (predefinita: w-[4.25rem]); le tre con
// note o con intestazioni lunghe sono un po' più larghe. "Stato" prende lo
// spazio che resta.
const LARGHEZZE_COLONNE: Record<string, string> = {
  'Conguaglio pasti': 'w-[4.75rem]',
  'Costi extra': 'w-[5rem]',
  'Credito/Debito': 'w-[5rem]',
};

const COLONNE_QUOTA =
  'stato, importo_atteso, importo_ricevuto, nota_bonifico, nota, registrata_da_nome, registrata_il';

const COLONNE_COMUNICAZIONE =
  'id, mese, retta_mensile, marca_da_bollo, costo_pasti, conguaglio_pasti, costo_pre_asilo, costo_post_asilo, gettoni_pre_asilo, numero_gettoni_pre_asilo, gettoni_post_asilo, numero_gettoni_post_asilo, costi_extra, note_costi_extra, credito_debito, nota_credito_debito, totale, inviata_il, bonifico_stato, bonifico_importo_ricevuto, bonifico_nota, bonifico_verificato_da_nome, bonifico_verificato_il, nota_pagamento, modificata_il, modificata_da_nome, totale_mail, promemoria_iscrizione_incluso, importo_iscrizione_promemoria';

// Una sezione della finestra "Gestisci", con il suo titolo.
function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-stone-200 pt-3">
      <h3 className="text-sm font-semibold text-stone-900">{titolo}</h3>
      {children}
    </section>
  );
}

// Etichetta dello stato del bonifico (e "Nota" se c'è una nota privata), uguale
// per i mesi e per la quota di iscrizione.
function PillolaStato({ stato, conNota }: { stato: StatoPagamento['bonifico']; conNota: boolean }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <EtichettaPillola tono={stato.tono}>{stato.etichetta}</EtichettaPillola>
      {conNota && (
        <EtichettaPillola tono="neutro" className="inline-flex items-center gap-1">
          <IconaNota className="h-3 w-3" />
          Nota
        </EtichettaPillola>
      )}
    </div>
  );
}

type RegistrazioneQuotaDb = {
  stato: StatoQuota;
  importo_atteso: number | string | null;
  importo_ricevuto: number | string | null;
  nota_bonifico: string | null;
  nota: string | null;
  registrata_da_nome: string | null;
  registrata_il: string | null;
};

// Riga della quota di iscrizione, sopra settembre (specs/60, ISC-07, ISC-10):
// importo, stato e "Gestisci" con la stessa finestra dei mesi, ma senza voci,
// importi da modificare né invio da annullare (non ha comunicazione propria).
// Il bonifico è separato dalle rette: l'importo conta solo nel totale
// dell'anno.
function RigaQuota({
  bambino,
  anno,
  registrazione,
  importo,
  prezzoAttuale,
}: {
  bambino: { id: string; nome: string };
  anno: number;
  registrazione: RegistrazioneQuotaDb | null;
  importo: number | null;
  prezzoAttuale: number | null;
}) {
  const stato = statoQuotaInBreve({ stato: registrazione?.stato ?? 'in_attesa', nota: registrazione?.nota ?? null });
  const annoEtichetta = etichettaAnnoScolastico(anno);
  const diverso = registrazione?.stato === 'importo_diverso' && registrazione.importo_ricevuto !== null;
  const registrata = registrazione !== null && quotaPagata(registrazione.stato);
  const quando = registrazione?.registrata_il ? dataEOra(registrazione.registrata_il) : null;
  return (
    <TabellaRiga id={`quota-iscrizione-${anno}`} className={registrata ? 'scroll-mt-4 bg-emerald-50/40' : 'scroll-mt-4'}>
      <TabellaCella allinea="sinistra" className="break-words px-1.5 py-2 align-top text-sm font-medium">
        Quota di iscrizione {annoEtichetta}
      </TabellaCella>
      <TabellaCella allinea="sinistra" colSpan={ETICHETTE_VOCI.length} className="px-1.5 py-2 align-top text-xs text-stone-600">
        <p>Bonifico separato dalle rette mensili</p>
        {diverso && <p className="text-amber-800">Ricevuti {formattaImporto(Number(registrazione.importo_ricevuto))} €</p>}
      </TabellaCella>
      <TabellaCella allinea="destra" className="whitespace-nowrap px-1.5 py-2 align-top text-sm font-bold tabular-nums text-stone-900">
        {importo !== null ? `${formattaImporto(importo)} €` : '—'}
      </TabellaCella>
      <TabellaCella allinea="sinistra" data-testid="stato-pagamento" className="px-2 py-2 align-top text-xs">
        <PillolaStato stato={stato} conNota={stato.conNota} />
      </TabellaCella>
      <TabellaCella allinea="sinistra" className="px-1.5 py-2 align-top">
        <GestionePagamento
          ancora={`quota-iscrizione-${anno}`}
          titolo={`Quota di iscrizione di ${bambino.nome}, ${annoEtichetta}`}
          nomePulsante={`Gestisci quota di iscrizione ${annoEtichetta}`}
        >
          <div className="space-y-0.5">
            <p className="font-semibold text-stone-900">
              Importo atteso: {importo !== null ? `${formattaImporto(importo)} €` : '—'}
            </p>
            {registrata && registrazione ? (
              <p className="text-xs text-emerald-800">
                {quando && `Registrata il ${quando.data} alle ${quando.ora} da ${registrazione.registrata_da_nome}`}
              </p>
            ) : (
              <p className="text-xs text-stone-600">Non ancora registrata: l&apos;importo si salva alla registrazione.</p>
            )}
          </div>

          <Sezione titolo="Bonifico">
            <div className="text-xs">
              <VerificaBonifico
                bambinoId={bambino.id}
                bambinoNome={bambino.nome}
                totale={importo ?? prezzoAttuale ?? 0}
                stato={registrazione?.stato === 'importo_diverso' ? 'importo_errato' : (registrazione?.stato ?? 'in_attesa')}
                importoRicevuto={registrazione?.importo_ricevuto != null ? Number(registrazione.importo_ricevuto) : null}
                nota={registrazione?.nota_bonifico ?? null}
                verificatoDaNome={registrazione?.registrata_da_nome ?? null}
                verificatoIl={registrazione?.registrata_il ?? null}
                marcaCorretto={marcaQuotaCorretta.bind(null, bambino.id, anno)}
                marcaImportoErrato={marcaQuotaImportoDiverso.bind(null, bambino.id, anno)}
                resettaVerifica={resettaVerificaQuota.bind(null, bambino.id, anno)}
              />
            </div>
          </Sezione>

          <Sezione titolo="Nota">
            <NotaPagamento
              notaIniziale={registrazione?.nota ?? null}
              nomeCampo={`Nota per ${bambino.nome}, ${annoEtichetta}`}
              salva={salvaNotaQuota.bind(null, bambino.id, anno)}
            />
          </Sezione>
        </GestionePagamento>
      </TabellaCella>
    </TabellaRiga>
  );
}

// specs/60 - pagamenti-bambino.md: vista riservata all'admin degli importi
// richiesti a un bambino mese per mese lungo un anno scolastico
// (settembre-giugno). Gli importi sono quelli registrati nella comunicazione
// retta (`comunicazioni_retta`, specs/56), cioè esattamente quelli della mail:
// nessun ricalcolo; si cambiano solo con "Modifica importi" (#421, con storico).
// La tabella è solo da consultare: voci, totale e uno "Stato" per riga
// (PAG-25). Tutte le azioni del mese (importi, annullo dell'invio, verifica del
// bonifico di specs/59, nota privata) stanno nella finestra "Gestisci"
// (PAG-24, PAG-26, PAG-27; issue #435).
// Letture e scritture con la sessione dell'admin (RLS), nessuna chiave di
// servizio.
export default async function PagamentiBambinoPage(
  props: {
    searchParams: Promise<{ bambino?: string; anno?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const { supabase, user, profilo } = await requireAdmin();

  // Anche i bambini non più attivi: lo storico resta consultabile.
  const { data: bambini } = await supabase
    .from('bambini')
    .select('id, nome, cognome, attiva')
    .order('cognome')
    .order('nome');
  // Il bambino scelto deve essere uno di quelli elencati: un id non valido o
  // inesistente equivale a nessuna scelta.
  const bambino = (bambini ?? []).find((b) => b.id === searchParams.bambino) ?? null;

  const annoRiferimento = annoScolasticoDelMese(meseDaData(oggi()));
  const anno = annoScolasticoRichiesto(searchParams.anno, annoRiferimento);
  const mesi = mesiAnnoScolastico(anno);

  const comunicazioni = bambino
    ? ((
        await supabase
          .from('comunicazioni_retta')
          .select(COLONNE_COMUNICAZIONE)
          .eq('bambino_id', bambino.id)
          .in('mese', mesi)
      ).data ?? [])
    : [];
  const comunicazionePerMese = new Map(comunicazioni.map((c) => [c.mese as string, c]));

  // Quota di iscrizione dell'anno (specs/60, ISC-07..ISC-15): la registrazione
  // di questo bambino, se c'è, e il prezzo attuale di "Prezzi" (null se manca o
  // non si legge: la riga non si inventa un importo).
  const letturaQuota = bambino
    ? await supabase
        .from('quote_iscrizione')
        .select(COLONNE_QUOTA)
        .eq('bambino_id', bambino.id)
        .eq('anno_inizio', anno)
        .maybeSingle()
    : null;
  // Un errore di lettura non vale "nessuna riga": si mostra l'errore.
  const erroreLetturaQuota = letturaQuota?.error != null;
  const registrazione = letturaQuota?.data ?? null;
  const prezzoQuota = bambino
    ? ((await supabase.from('prezzi_predefiniti').select('quota_iscrizione').eq('id', true).maybeSingle()).data
        ?.quota_iscrizione ?? null)
    : null;
  const prezzoAttuale = prezzoQuota === null ? null : Number(prezzoQuota);
  const esitoQuota = bambino && !erroreLetturaQuota
    ? esitoRigaQuota({
        registrazione,
        bambinoAttivo: bambino.attiva,
        annoInizio: anno,
        annoRiferimento,
        prezzoAttuale,
      })
    : 'nessuna';
  const importoDellaQuota = esitoQuota === 'riga' ? importoQuota(registrazione, prezzoAttuale) : null;
  const totaleAnno = totaleAnnoConQuota(comunicazioni, importoDellaQuota);

  // Storico delle modifiche degli importi (PAG-08), dalla più recente.
  const storicoPerComunicazione = new Map<string, ModificaStorico[]>();
  if (comunicazioni.length > 0) {
    const { data: storico } = await supabase
      .from('modifiche_comunicazioni_retta')
      .select('id, comunicazione_id, modificata_il, modificata_da_nome, motivo, totale_prima, totale_dopo, modifiche')
      .in(
        'comunicazione_id',
        comunicazioni.map((c) => c.id)
      )
      .order('modificata_il', { ascending: false });
    for (const riga of storico ?? []) {
      const elenco = storicoPerComunicazione.get(riga.comunicazione_id) ?? [];
      elenco.push(riga as ModificaStorico);
      storicoPerComunicazione.set(riga.comunicazione_id, elenco);
    }
  }

  const meseCorrente = meseDaData(oggi());

  const href = (annoDestinazione: number) =>
    `/admin/pagamenti-bambino?bambino=${encodeURIComponent(bambino?.id ?? '')}&anno=${annoDestinazione}`;

  return (
    <NavHeader nome={profilo?.nome || user.email || ''} ruolo={profilo?.ruolo ?? null}>
      <main className="mx-auto max-w-[100rem] space-y-6 px-4 py-8">
        <div>
          <h1 className="text-lg font-medium">Pagamenti bambino</h1>
          <p className="mt-1 text-sm text-stone-600">
            Importo richiesto mese per mese, scomposto nelle voci che lo compongono: è quello comunicato ai genitori
            con la mail delle rette. Lo «Stato» riassume invio e bonifico; con «Gestisci» correggi gli importi,
            verifichi il bonifico, annulli l&apos;invio del mese corrente e scrivi una nota solo per te.
          </p>
        </div>

        <form method="get" className="flex flex-wrap items-end gap-2">
          {/* Il menu prende la larghezza dell'opzione più lunga: su telefono non deve superare la pagina. */}
          <div className="flex min-w-0 max-w-full flex-col gap-1">
            <Etichetta htmlFor="bambino">Bambino</Etichetta>
            <Selezione id="bambino" name="bambino" defaultValue={bambino?.id ?? ''} className="min-w-[16rem] max-w-full bg-white">
              <option value="">— Seleziona —</option>
              {(bambini ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.cognome} {b.nome}
                  {b.attiva ? '' : ' (non attivo)'}
                </option>
              ))}
            </Selezione>
          </div>
          <Pulsante type="submit" variante="primario" misura="normale">
            Mostra
          </Pulsante>
        </form>

        {!bambino ? (
          <StatoVuoto allineamento="centro">Scegli un bambino per vedere i suoi pagamenti.</StatoVuoto>
        ) : (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-semibold text-stone-900">
                {bambino.nome} {bambino.cognome}
              </h2>
              <div className="flex items-center gap-2">
                <Pulsante asChild variante="secondario" misura="normale" className="px-3 py-1.5">
                  <Link href={href(anno - 1)} aria-label="Anno scolastico precedente">
                    ←
                  </Link>
                </Pulsante>
                <span className="text-sm font-medium text-stone-700">
                  Anno scolastico {etichettaAnnoScolastico(anno)}
                </span>
                {anno < annoRiferimento && (
                  <Pulsante asChild variante="secondario" misura="normale" className="px-3 py-1.5">
                    <Link href={href(anno + 1)} aria-label="Anno scolastico successivo">
                      →
                    </Link>
                  </Pulsante>
                )}
              </div>
            </div>

            <TabellaScorrevole
              role="region"
              tabIndex={0}
              aria-label={`Importi richiesti a ${bambino.nome} ${bambino.cognome}, scorrevole in orizzontale`}
            >
              {/* Layout fisso: a 1440 px e oltre le colonne stanno nella pagina; sotto la tabella
                  scorre dentro il suo riquadro (min-w). */}
              <Tabella separatori className="min-w-[70rem] table-fixed">
                <colgroup>
                  <col className="w-[5.5rem]" />
                  {ETICHETTE_VOCI.map((etichetta) => (
                    <col key={etichetta} className={LARGHEZZE_COLONNE[etichetta] ?? 'w-[4.25rem]'} />
                  ))}
                  <col className="w-[5.5rem]" />
                  <col />
                  <col className="w-[6rem]" />
                </colgroup>
                <caption className="sr-only">
                  Importi richiesti a {bambino.nome} {bambino.cognome}, anno scolastico {etichettaAnnoScolastico(anno)}
                </caption>
                <TabellaIntestazione>
                  <TabellaRiga>
                    <TabellaTitolo allinea="sinistra" scope="col" className="px-1.5 py-1.5 align-bottom font-medium text-stone-700">
                      Mese
                    </TabellaTitolo>
                    {ETICHETTE_VOCI.map((etichetta) => (
                      <TabellaTitolo allinea="destra"
                        key={etichetta}
                        scope="col"
                        className="break-words px-1 py-1.5 align-bottom text-xs font-medium leading-tight text-stone-700"
                      >
                        {/* "Credito/Debito" va a capo dopo la barra, non a metà parola. */}
                        {etichetta.split('/').map((parte, i) => (
                          <Fragment key={parte}>
                            {i > 0 && (
                              <>
                                /<wbr />
                              </>
                            )}
                            {parte}
                          </Fragment>
                        ))}
                      </TabellaTitolo>
                    ))}
                    <TabellaTitolo allinea="destra" scope="col" className="px-1.5 py-1.5 align-bottom text-sm font-semibold text-stone-900">
                      Totale
                    </TabellaTitolo>
                    <TabellaTitolo allinea="sinistra" scope="col" className="px-2 py-1.5 align-bottom font-medium text-stone-700">
                      Stato
                    </TabellaTitolo>
                    <TabellaTitolo allinea="sinistra" scope="col" className="px-1.5 py-1.5 align-bottom font-medium text-stone-700">
                      Azioni
                    </TabellaTitolo>
                  </TabellaRiga>
                </TabellaIntestazione>
                <TabellaCorpo separatori>
                  {erroreLetturaQuota && (
                    <TabellaRiga>
                      <TabellaCella
                        allinea="sinistra"
                        colSpan={ETICHETTE_VOCI.length + 4}
                        data-testid="quota-errore-lettura"
                        className="px-1.5 py-2 text-xs"
                      >
                        <Avviso tono="errore" className="p-2 text-xs">
                          Non riesco a leggere la quota di iscrizione. Ricarica la pagina; se resta, riprova più tardi.
                        </Avviso>
                      </TabellaCella>
                    </TabellaRiga>
                  )}
                  {esitoQuota === 'non_impostata' && (
                    <TabellaRiga>
                      <TabellaCella
                        allinea="sinistra"
                        colSpan={ETICHETTE_VOCI.length + 4}
                        data-testid="quota-non-impostata"
                        className="px-1.5 py-2 text-xs"
                      >
                        <Avviso tono="attenzione" className="p-2 text-xs">
                          Quota di iscrizione non impostata: senza il prezzo la riga della quota non compare.{' '}
                          <Link href="/admin/parametri-funzionamento" className="underline">
                            Prezzi
                          </Link>
                        </Avviso>
                      </TabellaCella>
                    </TabellaRiga>
                  )}
                  {esitoQuota === 'riga' && (
                    <RigaQuota
                      bambino={{ id: bambino.id, nome: `${bambino.nome} ${bambino.cognome}` }}
                      anno={anno}
                      registrazione={registrazione}
                      importo={importoDellaQuota}
                      prezzoAttuale={prezzoAttuale}
                    />
                  )}
                  {mesi.map((mese) => {
                    const comunicazione = comunicazionePerMese.get(mese);
                    const meseEtichetta = formattaMeseItaliano(mese);
                    const bambinoNome = `${bambino.nome} ${bambino.cognome}`;
                    const stato = comunicazione ? statoPagamento(comunicazione) : null;
                    const annullo = comunicazione
                      ? annullaInvioPossibile(mese, meseCorrente, comunicazione.bonifico_stato)
                      : null;
                    return (
                      <TabellaRiga
                        key={mese}
                        id={`mese-${mese}`}
                        className={comunicazione ? 'scroll-mt-4 bg-emerald-50/40' : 'scroll-mt-4'}
                      >
                        <TabellaTitolo allinea="sinistra" scope="row" className="px-1.5 py-2 align-top font-normal capitalize">
                          {meseEtichetta}
                        </TabellaTitolo>
                        {comunicazione && stato && annullo ? (
                          <>
                            {vociComunicazione(comunicazione).map((voce) => (
                              <TabellaCella
                                allinea="destra"
                                key={voce.etichetta}
                                className="px-1 py-2 align-top text-xs tabular-nums"
                              >
                                {/* Le voci a zero sono più discrete (grigio), il testo resta. */}
                                <div
                                  className={
                                    voce.importo === 0
                                      ? 'whitespace-nowrap text-stone-500'
                                      : 'whitespace-nowrap font-medium text-stone-900'
                                  }
                                >
                                  {formattaImporto(voce.importo)} €
                                </div>
                                {voce.numeroGettoni !== undefined && (
                                  <div className="whitespace-nowrap text-stone-500">{voce.numeroGettoni} gettoni</div>
                                )}
                                {/* Note al massimo su due righe: il testo intero passandoci sopra e in
                                    "Modifica importi" (PAG-23). */}
                                {voce.nota && (
                                  <div
                                    title={voce.nota}
                                    className="mt-0.5 line-clamp-2 hyphens-auto break-words text-left text-stone-500"
                                  >
                                    {voce.nota}
                                  </div>
                                )}
                              </TabellaCella>
                            ))}
                            <TabellaCella allinea="destra" className="whitespace-nowrap px-1.5 py-2 align-top text-sm font-bold tabular-nums text-stone-900">
                              {formattaImporto(Number(comunicazione.totale))} €
                            </TabellaCella>
                            <TabellaCella
                              allinea="sinistra"
                              data-testid="stato-pagamento"
                              className="px-2 py-2 align-top text-xs"
                            >
                              <div
                                className={
                                  stato.comunicazione.testo === 'Modificata il' ? 'text-amber-800' : 'text-emerald-800'
                                }
                              >
                                {stato.comunicazione.testo} {dataEOra(stato.comunicazione.istante).data}
                              </div>
                              <PillolaStato stato={stato.bonifico} conNota={stato.conNota} />
                            </TabellaCella>
                            <TabellaCella allinea="sinistra" className="px-1.5 py-2 align-top">
                              <GestionePagamento
                                ancora={`mese-${mese}`}
                                titolo={`Pagamento di ${bambinoNome}, ${meseEtichetta}`}
                                nomePulsante={`Gestisci ${meseEtichetta}`}
                              >
                                <div className="space-y-0.5">
                                  <p className="font-semibold text-stone-900">
                                    Totale del mese: {formattaImporto(Number(comunicazione.totale))} €
                                  </p>
                                  <p className="text-xs text-emerald-800">
                                    Inviata il {dataEOra(comunicazione.inviata_il).data} alle{' '}
                                    {dataEOra(comunicazione.inviata_il).ora}
                                  </p>
                                  {comunicazione.promemoria_iscrizione_incluso &&
                                    comunicazione.importo_iscrizione_promemoria !== null && (
                                      <p className="text-xs text-stone-600">
                                        La mail conteneva il promemoria dell&apos;iscrizione (
                                        {formattaImporto(Number(comunicazione.importo_iscrizione_promemoria))} €)
                                      </p>
                                    )}
                                  {comunicazione.modificata_il && (
                                    <>
                                      <p className="text-xs text-amber-800">
                                        Modificata il {dataEOra(comunicazione.modificata_il).data} alle{' '}
                                        {dataEOra(comunicazione.modificata_il).ora} da {comunicazione.modificata_da_nome}
                                      </p>
                                      <p className="text-xs text-stone-600">
                                        Totale della mail: {formattaImporto(Number(comunicazione.totale_mail))} €
                                      </p>
                                    </>
                                  )}
                                </div>

                                <Sezione titolo="Importi">
                                  <ModificaImporti
                                    bambinoNome={bambinoNome}
                                    meseEtichetta={meseEtichetta}
                                    attuali={valoriDaComunicazione(comunicazione)}
                                    gettoni={{
                                      pre: comunicazione.numero_gettoni_pre_asilo ?? 0,
                                      post: comunicazione.numero_gettoni_post_asilo ?? 0,
                                    }}
                                    bloccata={comunicazione.bonifico_stato !== 'in_attesa'}
                                    salva={modificaImportiComunicazione.bind(null, comunicazione.id)}
                                  />
                                  <StoricoModifiche modifiche={storicoPerComunicazione.get(comunicazione.id) ?? []} />
                                </Sezione>

                                <Sezione titolo="Comunicazione">
                                  {annullo.possibile ? (
                                    <AnnullaInvioRetta
                                      descrizione={`${bambinoNome}, ${meseEtichetta}`}
                                      annulla={annullaComunicazioneRetta.bind(null, bambino.id, mese)}
                                    />
                                  ) : (
                                    <p className="text-xs text-stone-600">{annullo.motivo}</p>
                                  )}
                                </Sezione>

                                <Sezione titolo="Bonifico">
                                  <div className="text-xs">
                                    <VerificaBonifico
                                      bambinoId={bambino.id}
                                      bambinoNome={bambinoNome}
                                      totale={Number(comunicazione.totale)}
                                      stato={comunicazione.bonifico_stato}
                                      importoRicevuto={
                                        comunicazione.bonifico_importo_ricevuto !== null
                                          ? Number(comunicazione.bonifico_importo_ricevuto)
                                          : null
                                      }
                                      nota={comunicazione.bonifico_nota}
                                      verificatoDaNome={comunicazione.bonifico_verificato_da_nome}
                                      verificatoIl={comunicazione.bonifico_verificato_il}
                                      meseSuggerito={meseSuccessivo(mese)}
                                      meseMinimo={meseCorrente}
                                      marcaCorretto={marcaBonificoCorretto.bind(null, comunicazione.id)}
                                      marcaImportoErrato={marcaBonificoImportoErrato.bind(null, comunicazione.id, bambino.id)}
                                      resettaVerifica={resettaVerificaBonifico.bind(null, comunicazione.id)}
                                    />
                                  </div>
                                </Sezione>

                                <Sezione titolo="Nota">
                                  <NotaPagamento
                                    notaIniziale={comunicazione.nota_pagamento}
                                    nomeCampo={`Nota per ${bambinoNome}, ${meseEtichetta}`}
                                    salva={salvaNotaPagamento.bind(null, comunicazione.id)}
                                  />
                                </Sezione>
                              </GestionePagamento>
                            </TabellaCella>
                          </>
                        ) : (
                          <TabellaCella allinea="sinistra"
                            colSpan={ETICHETTE_VOCI.length + 3}
                            className="px-1.5 py-2 text-xs text-stone-500"
                          >
                            Non ancora comunicata
                          </TabellaCella>
                        )}
                      </TabellaRiga>
                    );
                  })}
                </TabellaCorpo>
                {(comunicazioni.length > 0 || importoDellaQuota !== null) && (
                  <TabellaPiede>
                    <TabellaRiga className="border-t-2 border-stone-300 bg-stone-50">
                      <TabellaCella allinea="destra"
                        colSpan={ETICHETTE_VOCI.length + 1}
                        className="px-2 py-2 text-sm font-semibold text-stone-700"
                      >
                        Totale richiesto (
                        {comunicazioni.length > 0
                          ? `${comunicazioni.length} ${comunicazioni.length === 1 ? 'mese' : 'mesi'}${importoDellaQuota !== null ? ' e quota di iscrizione' : ''}`
                          : 'solo quota di iscrizione'}
                        )
                        {totaleAnno.diCuiQuota !== null && (
                          <div className="text-xs font-normal text-stone-600">
                            di cui quota di iscrizione {formattaImporto(totaleAnno.diCuiQuota)} €
                          </div>
                        )}
                      </TabellaCella>
                      <TabellaCella allinea="destra" className="whitespace-nowrap px-2 py-2 text-base font-bold text-stone-900">
                        {formattaImporto(totaleAnno.totale)} €
                      </TabellaCella>
                      <TabellaCella colSpan={2} />
                    </TabellaRiga>
                  </TabellaPiede>
                )}
              </Tabella>
            </TabellaScorrevole>
          </section>
        )}
      </main>
    </NavHeader>
  );
}
