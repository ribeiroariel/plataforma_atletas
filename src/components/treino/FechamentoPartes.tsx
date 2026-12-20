"use client";

import { useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const nadaMuda = () => () => {};

// Aviso que sobe do rodapé com uma pergunta e duas respostas. Vai direto no
// <body>: dentro da sessão, a animação de entrada prenderia o "fixed" nela.
export function Folha({
  titulo,
  texto,
  principal,
  outra,
}: {
  titulo: string;
  texto: string;
  principal: { rotulo: string; aoTocar: () => void };
  outra: { rotulo: string; aoTocar: () => void };
}) {
  const id = useId();
  const noNavegador = useSyncExternalStore(nadaMuda, () => true, () => false);
  if (!noNavegador) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="animate-subir flex w-full max-w-md flex-col gap-4 rounded-2xl bg-white p-5 text-ink shadow-2xl"
      >
        <div>
          <p id={id} className="font-display text-3xl leading-tight font-extrabold">
            {titulo}
          </p>
          <p className="mt-1 text-sm text-cinza">{texto}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            autoFocus
            onClick={principal.aoTocar}
            className="min-h-[52px] flex-1 rounded-xl bg-tartan px-5 text-sm font-bold text-white transition-colors hover:bg-tartan-escuro"
          >
            {principal.rotulo}
          </button>
          <button
            type="button"
            onClick={outra.aoTocar}
            className="min-h-[52px] flex-1 rounded-xl bg-bone px-5 text-sm font-semibold text-ink ring-1 ring-ash transition-colors hover:bg-ash/60"
          >
            {outra.rotulo}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const LOCAIS = ["Pé", "Tornozelo", "Canela", "Panturrilha", "Joelho", "Coxa (frente)", "Coxa (atrás)", "Virilha", "Quadril", "Lombar", "Ombro", "Cotovelo", "Punho", "Lado direito", "Lado esquerdo"];
const MOMENTOS = ["No aquecimento", "Durante o exercício", "Depois do treino", "Ao acordar", "No dia a dia"];

// O campo é um texto só, separado por vírgulas: as opções põem e tiram
// palavras dele, e dá pra escrever o que faltar.
function Opcoes({ rotulo, opcoes, valor, exemplo, onMudar }: {
  rotulo: string;
  opcoes: string[];
  valor: string;
  exemplo: string;
  onMudar: (v: string) => void;
}) {
  const id = useId();
  const partes = valor.split(",").map((p) => p.trim()).filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {rotulo}
      </label>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => {
          const on = partes.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onMudar((on ? partes.filter((p) => p !== o) : [...partes, o]).join(", "))}
              className={`min-h-[44px] rounded-full px-4 text-sm font-medium transition-colors ${
                on ? "bg-pista text-white" : "bg-bone text-ink ring-1 ring-ash hover:bg-ash/60"
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
      <input
        id={id}
        value={valor}
        maxLength={300}
        onChange={(e) => onMudar(e.target.value)}
        placeholder={exemplo}
        className="min-h-[48px] rounded-xl bg-bone px-3 text-base text-ink ring-1 ring-ash outline-none placeholder:text-ink/40 focus:ring-2 focus:ring-tartan"
      />
    </div>
  );
}

export function EscolhaDor({ local, momento, onLocal, onMomento }: {
  local: string;
  momento: string;
  onLocal: (v: string) => void;
  onMomento: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border-l-4 border-tartan pl-4">
      <Opcoes rotulo="Onde dói?" opcoes={LOCAIS} valor={local} exemplo="Toque acima ou escreva" onMudar={onLocal} />
      <Opcoes rotulo="Quando dói?" opcoes={MOMENTOS} valor={momento} exemplo="Ex.: só nos dois últimos tiros" onMudar={onMomento} />
    </div>
  );
}
