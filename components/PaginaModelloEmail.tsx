import Link from 'next/link';
import { NavHeader } from '@/components/NavHeader';
import { FormConEsito, type EsitoAzione } from '@/components/FormConEsito';
import { PulsanteInvio } from '@/components/PulsanteInvio';
import { riquadroVariants } from '@/components/ui/riquadro';
import { Campo } from '@/components/ui/campo';
import { TestoLungo } from '@/components/ui/testo-lungo';
import { formattaDataOraItaliana } from '@/lib/date';
import { cn } from '@/lib/utils';

export function FormModelloEmail({
  action,
  oggetto,
  corpo,
  testoPromemoria,
  updatedAt,
}: {
  action: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
  oggetto: string;
  corpo: string;
  // Solo per il modello delle rette (specs/56 ISC-23); assente = nessun campo.
  testoPromemoria?: string;
  updatedAt: string | null | undefined;
}) {
  return (
    <FormConEsito action={action} className={cn(riquadroVariants(), 'space-y-3 p-4')}>
      <label className="block text-xs text-stone-600">
        Oggetto
        <Campo
          name="oggetto"
          required
          defaultValue={oggetto}
          aria-label="Oggetto"
          className="mt-1 w-full"
        />
      </label>
      <label className="block text-xs text-stone-600">
        Corpo
        <TestoLungo
          name="corpo"
          required
          rows={14}
          defaultValue={corpo}
          aria-label="Corpo"
          className="mt-1 w-full"
        />
      </label>
      {testoPromemoria !== undefined && (
        <label className="block text-xs text-stone-600">
          Testo del promemoria iscrizione
          <TestoLungo
            name="testo_promemoria_iscrizione"
            required
            rows={5}
            defaultValue={testoPromemoria}
            aria-label="Testo del promemoria iscrizione"
            className="mt-1 w-full"
          />
        </label>
      )}
      <PulsanteInvio variante="primario" misura="normale">
        Salva modello
      </PulsanteInvio>
      {updatedAt && (
        <p className="text-xs text-stone-500">
          Ultimo salvataggio: {formattaDataOraItaliana(updatedAt).replace('_', ' alle ')}
        </p>
      )}
    </FormConEsito>
  );
}

// Pagina di modifica di un modello email (oggetto + corpo), condivisa tra
// "Modello email retta" (specs/56) e "Modello email Rojac" (specs/61):
// stesso layout, stessi segnaposto elencati, stesso feedback e stessa data
// dell'ultimo salvataggio (specs/05). Chi la usa ha già verificato che
// l'utente sia admin e letto il modello.
export function PaginaModelloEmail({
  nome,
  ruolo,
  hrefIndietro,
  etichettaIndietro,
  titolo,
  descrizione,
  placeholder,
  segnapostiSpiegati,
  action,
  modello,
}: {
  nome: string;
  ruolo: string | null;
  hrefIndietro: string;
  etichettaIndietro: string;
  titolo: string;
  descrizione: string;
  placeholder: string[];
  // Segnaposto con una breve spiegazione, sotto l'elenco (specs/56 ISC-23).
  segnapostiSpiegati?: { segnaposto: string; spiegazione: string }[];
  action: (statoPrecedente: EsitoAzione, formData: FormData) => Promise<EsitoAzione>;
  modello: { oggetto: string; corpo: string; testo_promemoria_iscrizione?: string; updated_at: string | null } | null;
}) {
  return (
    <NavHeader nome={nome} ruolo={ruolo}>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        <Link href={hrefIndietro} className="text-sm text-stone-600 hover:text-stone-900">
          ← {etichettaIndietro}
        </Link>

        <div>
          <h1 className="text-lg font-medium">{titolo}</h1>
          <p className="mt-1 text-sm text-stone-600">{descrizione}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs text-stone-600">
            {placeholder.map((segnaposto) => (
              <span key={segnaposto}>{segnaposto}</span>
            ))}
          </p>
          {segnapostiSpiegati && (
            <ul className="mt-2 space-y-1 text-xs text-stone-600">
              {segnapostiSpiegati.map(({ segnaposto, spiegazione }) => (
                <li key={segnaposto}>
                  <span className="font-mono">{segnaposto}</span> — {spiegazione}
                </li>
              ))}
            </ul>
          )}
        </div>

        <FormModelloEmail
          action={action}
          oggetto={modello?.oggetto ?? ''}
          corpo={modello?.corpo ?? ''}
          testoPromemoria={modello?.testo_promemoria_iscrizione}
          updatedAt={modello?.updated_at}
        />
      </main>
    </NavHeader>
  );
}
