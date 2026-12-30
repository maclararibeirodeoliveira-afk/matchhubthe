import { aPagar, registrar, resumoMes } from "../contas.js";
import { reais } from "../formato.js";
import { campoData, campoReais, campoTexto, formulario } from "../formulario.js";
import { aviso, botao, el, janela } from "../ui.js";
import { botaoPaguei, doMes, linhaDeRegistro, mesEscolhido, seletorDeMes } from "./comum.js";

export function montar(app) {
  const dividas = aPagar(app.estado);
  const gastos = doMes(app, (r) => r.tipo === "gasto"), compras = doMes(app, (r) => r.tipo === "compra");
  const custo = (r) => r.itens.reduce((s, i) => s + i.valor, 0);
  return el("div", { class: "tela" },
    el("h2", {}, "A pagar ao fornecedor"),
    dividas.length
      ? el("ul", { class: "registros" }, dividas.map(({ id, falta }) => {
        const r = app.estado.registros.find((x) => x.id === id);
        return linhaDeRegistro(app, r, { valor: `Falta ${reais(falta)}`, botoes: [botaoPaguei(app, r)] });
      }))
      : el("p", { class: "nota" }, "Você não deve nada ao fornecedor."),
    seletorDeMes(app),
    el("dl", { class: "resumo um" }, el("div", {}, el("dt", {}, "Saiu no mês"), el("dd", {}, reais(resumoMes(app.estado, mesEscolhido()).saiu)))),
    el("p", { class: "nota" }, "Soma o que você pagou ao fornecedor, entregas, taxas de cartão e outros gastos, pela data de cada pagamento."),
    el("div", { class: "contagem" }, el("h3", {}, "Outros gastos"), botao("+ Outro gasto", () => abrirGasto(app), "menor")),
    gastos.length ? el("ul", { class: "registros" }, gastos.map((r) => linhaDeRegistro(app, r, { valor: reais(r.valor) }))) : el("p", { class: "nota" }, "Nenhum outro gasto neste mês."),
    el("h3", {}, "Compras para o estoque"),
    compras.length
      ? el("ul", { class: "registros" }, compras.map((r) => linhaDeRegistro(app, r, { valor: reais(custo(r)), notas: r.frete ? [`com ${reais(r.frete)} de frete`] : [] })))
      : el("p", { class: "nota" }, "Nenhuma compra neste mês. Para registrar, toque em Chegou na camisa."));
}

function abrirGasto(app) {
  const descricao = campoTexto("Com o que foi", { mensagem: "Escreva com o que foi o gasto." });
  const valor = campoReais("Valor"), data = campoData();
  const fechar = janela("Outro gasto",
    el("p", { class: "nota" }, "Para anúncio, sacola, transporte e outros. Não lance aqui a compra de embalagem: ela já é descontada em cada venda."),
    formulario("Guardar gasto", [descricao.no, valor.no, data.no], async () => {
      const registro = { tipo: "gasto", descricao: descricao.ler(), valor: valor.ler(), data: data.ler() };
      if (!(await app.aplicar((e) => registrar(e, registro)))) return;
      fechar();
      aviso("Gasto guardado.");
    }));
}
