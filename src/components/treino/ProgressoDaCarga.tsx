import { dataCurta } from "@/lib/datas";
import { formatarNumero, type RegistroExercicio } from "@/lib/treino/registros";
import type { EntradaRecente } from "@/lib/treino/sugestao";

function Diferenca({ kg }: { kg: number }) {
  const v = Math.round(kg * 100) / 100;
  if (v === 0) return <strong className="text-ink">igual</strong>;
  return (
    <strong className={v > 0 ? "text-ok" : "text-erro"}>
      {v > 0 ? "+" : "−"}
      {formatarNumero(Math.abs(v), 2)} kg
    </strong>
  );
}

// Aparece assim que a carga é gravada: como ela ficou perto do previsto e das
// últimas vezes que o exercício foi feito.
export function ProgressoDaCarga({
  serie,
  registro,
  previsto,
  recentes,
  maiorHoje,
}: {
  serie: number;
  registro: RegistroExercicio;
  previsto: number | null;
  recentes: EntradaRecente[]; // da mais antiga pra mais recente
  maiorHoje: number;
}) {
  const comCarga = recentes.filter((e) => e.series.some((s) => s.kg > 0)).slice(-3);
  const ultima = comCarga[comCarga.length - 1];
  const mesmaSerie = ultima ? (ultima.series[serie - 1] ?? ultima.series[ultima.series.length - 1]) : null;
  if (!previsto && !mesmaSerie) return null;

  return (
    <div aria-live="polite" className="flex flex-col gap-1 rounded-xl bg-white px-3 py-2.5 text-sm text-cinza ring-1 ring-ash tabular-nums">
      <p className="text-ink">
        <strong>
          S{serie}: {formatarNumero(registro.valor, 2)} kg{registro.reps ? ` × ${registro.reps}` : ""}
        </strong>
      </p>
      {previsto ? (
        <p>
          Previsto {formatarNumero(previsto, 2)} kg: <Diferenca kg={registro.valor - previsto} />
        </p>
      ) : null}
      {ultima && mesmaSerie ? (
        <p>
          Última vez ({dataCurta(ultima.data)}) {formatarNumero(mesmaSerie.kg, 2)} kg
          {mesmaSerie.reps ? ` × ${mesmaSerie.reps}` : ""}: <Diferenca kg={registro.valor - mesmaSerie.kg} />
        </p>
      ) : null}
      {comCarga.length > 1 && (
        <p>
          Maior carga de cada treino: {comCarga.map((e) => formatarNumero(Math.max(...e.series.map((s) => s.kg)), 2)).join(", ")} e hoje{" "}
          <strong className="text-ink">{formatarNumero(maiorHoje, 2)} kg</strong>
        </p>
      )}
    </div>
  );
}
