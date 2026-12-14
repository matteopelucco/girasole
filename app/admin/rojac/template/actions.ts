'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { salvaModelloEmail } from '@/lib/modelloEmail';
import type { EsitoAzione } from '@/components/FormConEsito';

type TabellaModelloRojac =
  | 'impostazioni_email_rojac'
  | 'impostazioni_email_rojac_giornaliera'
  | 'impostazioni_email_rojac_notifica';

// specs/61 - email-pasti-rojac.md, scenari "modificare il modello ...":
// righe singole già esistenti (seed nelle migration 0060 e 0079), quindi
// sempre un update, mai un insert (vedi lib/modelloEmail.ts).
async function salva(tabella: TabellaModelloRojac, formData: FormData): Promise<EsitoAzione> {
  const { supabase } = await requireAdmin();
  const esito = await salvaModelloEmail(supabase, tabella, formData);
  if (esito.ok) revalidatePath('/admin/rojac/template');
  return esito;
}

export async function aggiornaTemplateEmailRojac(_stato: EsitoAzione, formData: FormData): Promise<EsitoAzione> {
  return salva('impostazioni_email_rojac', formData);
}

export async function aggiornaTemplateGiornalieroRojac(
  _stato: EsitoAzione,
  formData: FormData
): Promise<EsitoAzione> {
  return salva('impostazioni_email_rojac_giornaliera', formData);
}

export async function aggiornaTemplateNotificaAsilo(_stato: EsitoAzione, formData: FormData): Promise<EsitoAzione> {
  return salva('impostazioni_email_rojac_notifica', formData);
}
