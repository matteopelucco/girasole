import Link from 'next/link';
import { NavHeader } from '@/components/NavHeader';
import { FormModelloEmail } from '@/components/PaginaModelloEmail';
import { requireAdmin } from '@/lib/auth';
import { SEGNAPOSTI_GIORNALIERO, SEGNAPOSTI_NOTIFICA } from '@/lib/emailPastiRojac';
import {
  aggiornaTemplateEmailRojac,
  aggiornaTemplateGiornalieroRojac,
  aggiornaTemplateNotificaAsilo,
} from './actions';

export const dynamic = 'force-dynamic';

const SEGNAPOSTI_MENSILE = [
  '{{mese}}',
  '{{pasti_bambini}}',
  '{{pasti_insegnanti}}',
  '{{giorni_scuola}}',
  '{{totale_pasti}}',
];

type Modello = { oggetto: string; corpo: string; updated_at: string | null } | null;

function SezioneModello({
  id,
  titolo,
  descrizione,
  segnaposti,
  action,
  modello,
}: {
  id: string;
  titolo: string;
  descrizione: string;
  segnaposti: string[];
  action: React.ComponentProps<typeof FormModelloEmail>['action'];
  modello: Modello;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="text-base font-medium">
          {titolo}
        </h2>
        <p className="mt-1 text-sm text-stone-600">{descrizione}</p>
        <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs text-stone-600">
          {segnaposti.map((segnaposto) => (
            <span key={segnaposto}>{segnaposto}</span>
          ))}
        </p>
      </div>
      <FormModelloEmail
        action={action}
        oggetto={modello?.oggetto ?? ''}
        corpo={modello?.corpo ?? ''}
        updatedAt={modello?.updated_at}
      />
    </section>
  );
}

// specs/61 - email-pasti-rojac.md: i tre modelli (mensile e giornaliera a
// Rojac, notifica all'asilo), raggiungibili da Impostazioni e dal riquadro
// "Mail mensile a Rojac" del Report.
export default async function TemplateEmailRojacPage() {
  const { supabase, user, profilo } = await requireAdmin();

  const [mensile, giornaliero, notifica] = await Promise.all([
    supabase.from('impostazioni_email_rojac').select('oggetto, corpo, updated_at').eq('id', true).maybeSingle(),
    supabase
      .from('impostazioni_email_rojac_giornaliera')
      .select('oggetto, corpo, updated_at')
      .eq('id', true)
      .maybeSingle(),
    supabase.from('impostazioni_email_rojac_notifica').select('oggetto, corpo, updated_at').eq('id', true).maybeSingle(),
  ]);

  return (
    <NavHeader nome={profilo?.nome || user.email || ''} ruolo={profilo?.ruolo ?? null}>
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-8">
        <Link href="/dashboard/report" className="text-sm text-stone-600 hover:text-stone-900">
          ← Torna a Report
        </Link>

        <h1 className="text-lg font-medium">Modelli email Rojac</h1>

        <SezioneModello
          id="modello-mensile"
          titolo="Mail mensile a Rojac"
          descrizione="Segnaposto disponibili (sostituiti con i numeri del mese al momento dell'invio):"
          segnaposti={SEGNAPOSTI_MENSILE}
          action={aggiornaTemplateEmailRojac}
          modello={mensile.data}
        />
        <SezioneModello
          id="modello-giornaliero"
          titolo="Mail giornaliera a Rojac"
          descrizione="Segnaposto disponibili ({{elenco_bambini}} è un elenco puntato con nome ed eventuale nota di ogni bambino):"
          segnaposti={SEGNAPOSTI_GIORNALIERO}
          action={aggiornaTemplateGiornalieroRojac}
          modello={giornaliero.data}
        />
        <SezioneModello
          id="modello-notifica"
          titolo="Notifica all'asilo"
          descrizione="Segnaposto disponibili ({{esito_mail_rojac}} dice se la mail a Rojac è partita davvero):"
          segnaposti={SEGNAPOSTI_NOTIFICA}
          action={aggiornaTemplateNotificaAsilo}
          modello={notifica.data}
        />
      </main>
    </NavHeader>
  );
}
