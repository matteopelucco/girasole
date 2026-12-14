import { EtichettaAssente } from "@/components/EtichettaAssente";
import { EtichettaMalattia } from "@/components/EtichettaMalattia";
import { IconaPosate } from "@/components/icone";
import { tonoPulsanteStato } from "@/lib/classiStato";
import { BottoneSalvaNota } from "@/components/BottoneSalvaNota";
import { TestoLungo } from "@/components/ui/testo-lungo";
import { NOTA_PASTO_MAX } from "@/lib/notaPasto";
import { salvaNotaPasto, segnaPasto } from "../pasti/actions";
import { ETICHETTE_PASTO, IntestazioneSezione, PulsanteStato } from "./comune";

export type PastoGiorno = { mangiato: "si" | "no"; note?: string | null };

// Sezione "Pasto" della card bambino (specs/10, regole in specs/14):
// pulsanti grandi Sì/No affiancati e, con pasto "sì", la nota pasto
// (issue #455, distinta dalla nota della presenza); renderizzata solo per maestra e admin: la pagina non la crea (e non
// legge i pasti) per l'assistente. Per un bambino assente o malato
// mostra l'etichetta al posto dei pulsanti; `modificabile` è falso nei
// giorni non scrivibili e, per la maestra, dopo la comunicazione a Rojac
// (specs/16). Non ha un proprio <form>: sta nel form unico della card
// (CardBambino, issue #110).
export function ColonnaPasto({
  bambinoId,
  data,
  pasto,
  statoPresenza,
  modificabile,
}: {
  bambinoId: string;
  data: string;
  pasto: PastoGiorno | undefined;
  statoPresenza: string | undefined;
  modificabile: boolean;
}) {
  const idTitolo = `pasto-${bambinoId}`;
  const assente = statoPresenza === "assente";
  const malato = statoPresenza === "malattia";

  let contenuto;
  if (assente || malato) {
    contenuto = (
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-600">
        {assente ? <EtichettaAssente /> : <EtichettaMalattia />}
        <span>pasto non applicabile</span>
      </div>
    );
  } else if (modificabile) {
    contenuto = (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(["si", "no"] as const).map((mangiato) => (
            <PulsanteStato
              key={mangiato}
              formAction={segnaPasto.bind(null, bambinoId, mangiato, data)}
              selezionato={pasto?.mangiato === mangiato}
              tono={tonoPulsanteStato(mangiato, pasto?.mangiato === mangiato)}
            >
              {ETICHETTE_PASTO[mangiato]}
            </PulsanteStato>
          ))}
        </div>
        {pasto?.mangiato === "si" && (
          <div className="space-y-3">
            <label
              htmlFor={`nota-pasto-${bambinoId}`}
              className="block text-sm font-semibold text-slate-800"
            >
              Nota pasto{" "}
              <span className="font-normal text-stone-600">(opzionale)</span>
            </label>
            <TestoLungo
              id={`nota-pasto-${bambinoId}`}
              name="nota_pasto"
              rows={2}
              maxLength={NOTA_PASTO_MAX}
              defaultValue={pasto.note ?? ""}
              placeholder="Es. pasto in bianco, vegetariano…"
            />
            <BottoneSalvaNota
              formAction={salvaNotaPasto.bind(null, bambinoId, data)}
              etichetta="Salva nota pasto"
            />
          </div>
        )}
      </div>
    );
  } else {
    contenuto = (
      <div className="space-y-1">
        <p className="text-sm text-stone-600">
          {pasto ? ETICHETTE_PASTO[pasto.mangiato] : "Non ancora segnato"}
        </p>
        {pasto?.mangiato === "si" && pasto.note && (
          <p className="whitespace-pre-line text-sm text-stone-700 wrap-anywhere">
            {pasto.note}
          </p>
        )}
      </div>
    );
  }

  return (
    <div role="group" aria-labelledby={idTitolo} className="min-w-0">
      <IntestazioneSezione
        id={idTitolo}
        icona={<IconaPosate className="h-5 w-5" />}
      >
        Pasto
      </IntestazioneSezione>
      {contenuto}
    </div>
  );
}
