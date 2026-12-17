import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { montarRelatorio } from "@/lib/treino/relatorio";
import { BarraRelatorio } from "@/components/relatorio/BarraRelatorio";
import { RelatorioTreino } from "@/components/relatorio/RelatorioTreino";

export const metadata: Metadata = { title: "Relatório de treino" };

// Relatório de um plano para exportar em PDF. Fica fora de /atleta e
// /treinador (sem o menu do site) e serve aos dois: o RLS garante que o
// atleta só abre os próprios planos e o treinador, os dos atletas vinculados.
//
// O PDF sai da impressão do navegador ("Salvar como PDF"): os gráficos são os
// mesmos do site (SVG do Recharts, nítidos no papel), sem nenhuma biblioteca de PDF a mais no projeto.
export default async function RelatorioPage({
  params,
  searchParams,
}: {
  params: Promise<{ planoId: string }>;
  searchParams: Promise<{ escopo?: string; data?: string }>;
}) {
  const { planoId } = await params;
  const busca = await searchParams;
  const supabase = await createClient();

  const [relatorio, { data: auth }] = await Promise.all([
    montarRelatorio(supabase, planoId, busca),
    supabase.auth.getUser(),
  ]);
  if (!relatorio) notFound();

  const voltar =
    relatorio.atletaUserId && relatorio.atletaUserId === auth.user?.id
      ? `/atleta/treinos/${relatorio.planoId}`
      : `/treinador/atletas/${relatorio.atletaId}/treinos/${relatorio.planoId}`;
  const nomeArquivo = `Treino ${relatorio.atleta} - ${relatorio.periodo.rotulo}`.replace(/[\\/:*?"<>|·]+/g, "-");

  return (
    <div className="flex flex-1 flex-col bg-ash/60 print:bg-white">
      <BarraRelatorio
        voltar={voltar}
        escopo={relatorio.periodo.escopo}
        data={relatorio.periodo.data}
        rotulo={relatorio.periodo.rotulo}
        escolhePeriodo={relatorio.tipo === "semana"}
        nomeArquivo={nomeArquivo}
      />
      <div className="overflow-x-auto print:overflow-visible">
        <div className="folha-a4 mx-auto my-6 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.12)] print:my-0 print:shadow-none">
          <RelatorioTreino r={relatorio} />
        </div>
      </div>
    </div>
  );
}
