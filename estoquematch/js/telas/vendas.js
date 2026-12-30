import { aPagar, devolucaoDe, ehVenda, lucroDe, registrar } from "../contas.js";
import { reais } from "../formato.js";
import { campoData, erroSolto, formulario } from "../formulario.js";
import { aviso, botao, el, escolha, janela } from "../ui.js";
import { botaoPaguei, doMes, linhaDeRegistro, seletorDeMes } from "./comum.js";
import { descrever } from "./descrever.js";

export function montar(app) {
  const registros = doMes(app, (r) => ehVenda(r) || r.tipo === "devolucao");
  const vendidas = registros.filter(ehVenda);
  return el("div", { class: "tela" }, seletorDeMes(app),
    el("dl", { class: "resumo dois" },
      el("div", {}, el("dt", {}, "Camisas vendidas"), el("dd", {}, String(vendidas.length))),
      el("div", {}, el("dt", {}, "Valor das camisas"), el("dd", {}, reais(vendidas.reduce((s, r) => s + r.preco, 0))))),
    registros.length ? el("ul", { class: "registros" }, registros.map((r) => linha(app, r))) : el("p", { class: "vazio" }, "Nenhuma venda neste mês."));
}

function linha(app, r) {
  if (r.tipo === "devolucao") return linhaDeRegistro(app, r, { valor: reais(-r.preco) });
  const devolvida = devolucaoDe(app.estado, r.id);
  const divida = aPagar(app.estado).find((d) => d.id === r.id);
  return linhaDeRegistro(app, r, {
    valor: reais(r.preco),
    notas: [`lucro ${reais(lucroDe(r))}`, divida && `falta pagar ${reais(divida.falta)}`, devolvida && "devolvida"].filter(Boolean),
    botoes: [botaoPaguei(app, r), !devolvida && botao("Devolução", () => abrirDevolucao(app, r), "menor")],
  });
}

function abrirDevolucao(app, venda) {
  let voltou = null, devolveuEntrega = true;
  const erro = erroSolto(), data = campoData();
  const simNao = [[true, "Sim"], [false, "Não"]];
  const fechar = janela("Devolução", el("p", {}, descrever(app, venda)), formulario("Registrar devolução", [
    escolha("A camisa voltou para você?", simNao, voltou, (v) => { voltou = v; erro.limpar(); }), erro.no,
    el("p", { class: "nota" }, "Se voltou, ela entra no estoque. Se não voltou, o custo dela conta como perda."),
    venda.entregaCobrada > 0 && escolha("Você devolveu a entrega cobrada?", simNao, devolveuEntrega, (v) => { devolveuEntrega = v; }),
    data.no,
  ].filter(Boolean), async () => {
    if (voltou === null) erro.mostrar("Diga se a camisa voltou.");
    const dia = data.ler();
    if (!(await app.aplicar((e) => registrar(e, { tipo: "devolucao", data: dia, vendaId: venda.id, voltou, devolveuEntrega })))) return;
    fechar();
    aviso("Devolução registrada.");
  }));
}
