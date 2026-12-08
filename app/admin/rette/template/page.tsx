import { PaginaModelloEmail } from '@/components/PaginaModelloEmail';
import { requireAdmin } from '@/lib/auth';
import { aggiornaTemplateEmailRetta } from './actions';

export const dynamic = 'force-dynamic';

const PLACEHOLDER_DISPONIBILI = [
  '{{nome}}',
  '{{cognome}}',
  '{{mese}}',
  '{{retta_mensile}}',
  '{{costo_pasti}}',
  '{{conguaglio_pasti}}',
  '{{marca_da_bollo}}',
  '{{costo_pre_asilo}}',
  '{{costo_post_asilo}}',
  '{{gettoni_pre_asilo}}',
  '{{numero_gettoni_pre_asilo}}',
  '{{gettoni_post_asilo}}',
  '{{numero_gettoni_post_asilo}}',
  '{{costi_extra}}',
  '{{note_costi_extra}}',
  '{{credito_debito}}',
  '{{nota_credito_debito}}',
  '{{totale}}',
];

// Segnaposto della quota di iscrizione (specs/56 ISC-23), con la spiegazione.
const PLACEHOLDER_ISCRIZIONE = [
  {
    segnaposto: '{{promemoria_iscrizione}}',
    spiegazione:
      'da mettere nel corpo: diventa il testo del promemoria se la quota di iscrizione non è pagata, altrimenti sparisce (con la sua riga). Non entra nel totale.',
  },
  {
    segnaposto: '{{importo_iscrizione}}',
    spiegazione: 'da usare nel testo del promemoria: importo della quota (es. 112,00).',
  },
  {
    segnaposto: '{{anno_scolastico}}',
    spiegazione: 'da usare nel testo del promemoria: anno scolastico (es. 2026/2027).',
  },
];

export default async function TemplateEmailRettaPage() {
  const { supabase, user, profilo } = await requireAdmin();

  const { data: template } = await supabase
    .from('impostazioni_email_retta')
    .select('oggetto, corpo, testo_promemoria_iscrizione, updated_at')
    .eq('id', true)
    .maybeSingle();

  return (
    <PaginaModelloEmail
      nome={profilo?.nome || user.email || ''}
      ruolo={profilo?.ruolo ?? null}
      hrefIndietro="/admin/rette"
      etichettaIndietro="Torna a Rette"
      titolo="Modello email retta"
      descrizione="Placeholder disponibili (sostituiti con i dati del bambino e del mese al momento dell'invio, importi già formattati in euro):"
      placeholder={PLACEHOLDER_DISPONIBILI}
      segnapostiSpiegati={PLACEHOLDER_ISCRIZIONE}
      action={aggiornaTemplateEmailRetta}
      modello={template}
    />
  );
}
