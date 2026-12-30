import { lucroPorCamisa, resumoMes } from "../contas.js";
import { reais } from "../formato.js";
import { el, foto } from "../ui.js";
import { mesEscolhido, seletorDeMes } from "./comum.js";

export function montar(app) {
  const m = resumoMes(app.estado, mesEscolhido());
  const parado = [...app.estoque.values()].reduce((s, e) => s + e.valor, 0);
  const linhas = [
    ["Vendas e entregas cobradas", m.vendas], ["Custo das camisas vendidas", -m.custo], ["Embalagens", -m.embalagem], ["Entregas pagas", -m.entregas],
    ["Taxas de cartão", -m.taxas], ["Outros gastos", -m.outros], ["Perdas", -m.perdas],
  ];
  return el("div", { class: "tela" }, seletorDeMes(app),
    el("ul", { class: "linhas extrato" },
      linhas.map(([nome, valor]) => el("li", { class: "parcela" }, el("span", {}, nome), el("b", {}, reais(valor)))),
      el("li", { class: `total${m.lucro < 0 ? " negativo" : ""}` }, el("span", {}, "Lucro do mês"), el("b", {}, reais(m.lucro)))),
    el("p", { class: "nota" }, "Comprar camisa para o estoque não diminui o lucro na hora. O custo entra quando ela é vendida."),
    el("h3", {}, "Lucro por camisa"),
    porCamisa(app),
    el("dl", { class: "resumo um" }, el("div", {}, el("dt", {}, "Parado em estoque hoje"), el("dd", {}, reais(parado)))),
    el("p", { class: "nota" }, "É quanto custaram as camisas que você ainda não vendeu."));
}

const contar = (n, um, varias) => `${n} ${n === 1 ? um : varias}`;

function porCamisa(app) {
  const linhas = lucroPorCamisa(app.estado, mesEscolhido());
  if (!linhas.length) return el("p", { class: "nota" }, "Nenhuma venda neste mês.");
  return el("div", { class: "por-camisa" },
    el("ul", { class: "linhas" }, linhas.map((l) => {
      const camisa = app.camisa(l.camisa);
      const quantas = [l.vendidas && contar(l.vendidas, "vendida", "vendidas"), l.devolvidas && contar(l.devolvidas, "devolvida", "devolvidas")].filter(Boolean).join(" · ");
      return el("li", {}, el("div", { class: "mini" }, foto(camisa)), el("span", {}, camisa.nome, el("small", {}, quantas)), el("b", { class: l.lucro < 0 ? "negativo" : null }, reais(l.lucro)));
    })),
    el("p", { class: "nota" }, "Já descontei custo, embalagem, entrega e taxa do cartão. Outros gastos e perdas de estoque ficam de fora, por isso a soma pode ser maior que o lucro do mês."));
}
