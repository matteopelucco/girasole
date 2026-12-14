import { createHash } from 'node:crypto';
import { TELEFONO_ROJAC } from '@/lib/pastiRojac';
import type { BambinoPasto, EsitoMailRojac } from '@/lib/emailPastiRojac';

// Anteprima e conferma della mail giornaliera a Rojac (specs/16, issue
// #457): funzioni pure, nessun I/O. Chi chiama ha già letto elenco, modello
// e profilo (lib/mailGiornalieraRojacDati.ts). Nomi e note dei bambini non
// vanno mai nei log né negli errori: qui non se ne scrive nessuno.

export const MESSAGGIO_DATI_CAMBIATI = "I dati sono cambiati: rileggi l'anteprima.";

export type BambinoConPasto = {
  id: string;
  nome: string;
  cognome: string;
  classe: string | null;
  nota: string | null;
};

// Etichetta "nome + iniziale del cognome" di ogni bambino. Nella stessa
// classe, i bambini con lo stesso nome (senza badare alle maiuscole) e
// iniziali uguali ricevono più lettere del cognome, il minimo che li
// distingue ("Mario R." / "Mario Ros." / "Mario Rus."): le lettere sono le
// stesse per tutti gli omonimi del gruppo. Se il cognome è finito si scrive
// intero, senza punto. Due bambini identici (stesso nome e cognome) restano
// indistinguibili: non c'è altro da mostrare. L'ordine in ingresso resta.
export function etichetteBambini(bambini: BambinoConPasto[]): BambinoPasto[] {
  const chiaveGruppo = (b: BambinoConPasto) => `${b.classe ?? ''}\u0000${b.nome.trim().toLowerCase()}`;
  const gruppi = new Map<string, BambinoConPasto[]>();
  for (const b of bambini) gruppi.set(chiaveGruppo(b), [...(gruppi.get(chiaveGruppo(b)) ?? []), b]);

  function lettere(gruppo: BambinoConPasto[]): number {
    const cognomi = gruppo.map((b) => [...b.cognome.trim().toLowerCase()]);
    const unici = new Set(cognomi.map((c) => c.join('')));
    if (unici.size <= 1) return 1;
    const massimo = Math.max(...cognomi.map((c) => c.length));
    for (let n = 1; n <= massimo; n++) {
      const prefissi = new Set(cognomi.map((c) => c.slice(0, n).join('')));
      if (prefissi.size === unici.size) return n;
    }
    return massimo;
  }

  const lettereDelGruppo = new Map([...gruppi].map(([chiave, gruppo]) => [chiave, lettere(gruppo)]));

  return bambini.map((b) => {
    const cognome = [...b.cognome.trim()];
    const n = lettereDelGruppo.get(chiaveGruppo(b)) ?? 1;
    const prefisso = cognome.slice(0, n).join('');
    const intero = n >= cognome.length;
    const sigla = prefisso ? (intero ? ` ${prefisso}` : ` ${prefisso}.`) : '';
    return { nome: `${b.nome.trim()}${sigla}`, nota: b.nota, classe: b.classe };
  });
}

// Oggetto della mail senza a capo: il modello lo può scrivere l'admin, e
// {{comunicato_da}} è testo libero; un \r o \n finirebbe in un header della
// mail permettendo di iniettarne altri (header injection). Anche i
// separatori di riga Unicode, per prudenza. Spazi multipli ridotti a uno.
export function oggettoSenzaAcapo(oggetto: string): string {
  return oggetto
    .replace(/[\r\n\u0085\u2028\u2029]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

export type DatiImpronta = {
  data: string;
  numeroPasti: number;
  bambini: BambinoPasto[];
  modello: { oggetto: string; corpo: string };
  comunicatoDa: string;
};

// Impronta SHA-256 (esadecimale) di ciò che finisce nella mail: data,
// numero di pasti, elenco con classe e nota, modello e chi comunica. Serve
// a confrontare ciò che la persona ha visto nell'anteprima con ciò che il
// server ricalcola alla conferma. La serializzazione è JSON di soli array,
// quindi senza ambiguità tra i campi.
export function improntaMailGiornaliera(d: DatiImpronta): string {
  const canonico = JSON.stringify([
    d.data,
    d.numeroPasti,
    d.bambini.map((b) => [b.classe ?? null, b.nome, b.nota?.trim() || null]),
    [d.modello.oggetto, d.modello.corpo],
    d.comunicatoDa,
  ]);
  return createHash('sha256').update(canonico, 'utf8').digest('hex');
}

// Nome di chi comunica, come lo registra il database (migration 0057):
// "nome cognome", altrimenti l'email, altrimenti "Sconosciuto".
export function nomeComunicante(profilo: { nome?: string | null; cognome?: string | null } | null, email: string | null | undefined): string {
  const nome = `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim();
  return nome || email?.trim() || 'Sconosciuto';
}

export type PrevisioneMailRojac = 'si_invia' | 'data_passata' | 'non_configurata';

// Cosa succederà alla mail a Rojac, prima dell'invio: parte solo se la data
// è oggi (Europe/Rome) e l'indirizzo di Rojac è configurato.
export function previsioneMailRojac(data: string, oggiData: string, destinatario: string | null): PrevisioneMailRojac {
  if (data !== oggiData) return 'data_passata';
  if (!destinatario) return 'non_configurata';
  return 'si_invia';
}

// Esito da registrare DOPO l'invio: `riuscito` conta solo se la mail era
// prevista ('si_invia').
export function esitoDopoInvioMail(previsione: PrevisioneMailRojac, riuscito: boolean): EsitoMailRojac {
  if (previsione === 'data_passata') return 'data_passata';
  if (previsione === 'non_configurata') return 'non_configurata';
  return riuscito ? 'inviata' : 'fallita';
}

export const ESITI_MAIL_ROJAC: EsitoMailRojac[] = ['inviata', 'fallita', 'data_passata', 'non_configurata'];

export function esitoMailRojacValido(valore: unknown): valore is EsitoMailRojac {
  return typeof valore === 'string' && (ESITI_MAIL_ROJAC as string[]).includes(valore);
}

// Avviso evidente quando la mail a Rojac non è partita ma doveva partire.
export const AVVISO_MAIL_ROJAC_FALLITA = `La mail a Rojac non è partita: comunica i pasti a Rojac per telefono, ${TELEFONO_ROJAC}.`;
export const AVVISO_MAIL_ROJAC_NON_CONFIGURATA = `L'indirizzo email di Rojac non è configurato: la mail non partirà. Comunica i pasti a Rojac per telefono, ${TELEFONO_ROJAC}.`;
export const AVVISO_MAIL_ROJAC_DATA_PASSATA = 'La data è passata: la mail a Rojac non parte, viene registrata solo la comunicazione.';

// Avviso mostrato nell'anteprima in base a ciò che accadrà (null se la mail
// partirà normalmente).
export function avvisoAnteprimaMailRojac(previsione: PrevisioneMailRojac): string | null {
  if (previsione === 'data_passata') return AVVISO_MAIL_ROJAC_DATA_PASSATA;
  if (previsione === 'non_configurata') return AVVISO_MAIL_ROJAC_NON_CONFIGURATA;
  return null;
}
