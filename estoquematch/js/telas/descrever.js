// Frases curtas para os registros, usadas nas listas e no histórico.
import { nomeCombo } from "../formato.js";

export const envolve = (r, idCamisa) => (r.itens ?? [r]).some((x) => x.combo?.camisa === idCamisa);

const unidades = (n) => `${n} ${n === 1 ? "unidade" : "unidades"}`;

/** Com idCamisa, fala só dessa camisa e omite o nome dela. */
export function descrever(app, r, idCamisa) {
  const peca = (combo) => (idCamisa ? nomeCombo(combo) : `${app.camisa(combo.camisa).nome} · ${nomeCombo(combo)}`);
  const itens = () => r.itens.filter((i) => !idCamisa || i.combo.camisa === idCamisa).map((i) => `${i.qtd}× ${peca(i.combo)}`).join(", ");
  switch (r.tipo) {
    case "inicial": return `Estoque inicial: ${itens()}`;
    case "compra": return `Chegou: ${itens()}`;
    case "venda": return `Vendi: ${peca(r.combo)}`;
    case "encomenda": return `Encomenda: ${peca(r.combo)}`;
    case "devolucao": return `Devolução${r.voltou ? "" : ", a camisa não voltou"}: ${peca(r.combo)}`;
    case "correcao": return `Correção, ${r.delta > 0 ? "mais" : "menos"} ${unidades(Math.abs(r.delta))}: ${peca(r.combo)}`;
    case "gasto": return r.descricao;
  }
}
