'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Finestra } from './ui/finestra';
import { Pulsante } from './ui/pulsante';

// "Gestisci" di un mese comunicato in "Pagamenti bambino" (specs/60, PAG-26;
// issue #435): un pulsante sulla riga che apre una finestra con tutte le
// azioni del mese. Il contenuto (riepilogo e sezioni) lo costruisce la pagina,
// che è un Server Component, e arriva come `children`: qui c'è solo il
// guscio. La finestra è montata solo quando è aperta, così ogni apertura
// riparte dai dati registrati; dopo un'azione la pagina si aggiorna e la
// finestra, che resta aperta, mostra i dati nuovi.
//
// Se l'indirizzo punta alla riga di questo mese (`#mese-AAAA-MM`, il link
// "Verifica" di "Rette", PAG-18), la finestra si apre da sola al caricamento,
// con il focus prima portato su "Gestisci", dove torna alla chiusura.
//
// Serve anche alla riga della quota di iscrizione (specs/60, ISC-10): cambiano
// solo l'ancora (`quota-iscrizione-AAAA`), il titolo della finestra e il nome
// del pulsante, passati da chi la usa.
export function GestionePagamento({
  ancora,
  titolo,
  nomePulsante,
  children,
}: {
  // Ancora dell'indirizzo che apre la finestra, senza "#": "mese-AAAA-MM".
  ancora: string;
  // Titolo (e nome accessibile) della finestra.
  titolo: string;
  // Nome accessibile di "Gestisci", es. "Gestisci settembre 2026".
  nomePulsante: string;
  children: ReactNode;
}) {
  const [aperta, setAperta] = useState(false);
  const pulsanteRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // L'indirizzo si legge solo nel browser, dopo l'idratazione: aprire nel
    // primo render darebbe un HTML diverso da quello del server.
    if (window.location.hash !== `#${ancora}`) return;
    pulsanteRef.current?.focus();
    setAperta(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, [ancora]);

  return (
    <>
      <Pulsante
        ref={pulsanteRef}
        variante="secondario"
        misura="piccolo"
        aria-label={nomePulsante}
        aria-haspopup="dialog"
        onClick={() => setAperta(true)}
      >
        Gestisci
      </Pulsante>
      {aperta && (
        <Finestra titolo={titolo} larghezza="lg" onChiudi={() => setAperta(false)}>
          <div className="mt-3 space-y-4 text-sm">{children}</div>
          <div className="mt-5 flex justify-end">
            <Pulsante variante="secondario" misura="normale" onClick={() => setAperta(false)}>
              Chiudi
            </Pulsante>
          </div>
        </Finestra>
      )}
    </>
  );
}
