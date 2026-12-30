// Partes usadas por Vendas, Gastos e Lucro: o mês escolhido, a linha de um registro, desfazer e pagar.
import { aPagar, desfazer, desfazerPagamento, pagar } from "../contas.js";
import { dataCurta, hoje, nomeMes, reais } from "../formato.js";
import { campoData, campoReais, formulario } from "../formulario.js";
import { aviso, botao, el, janela } from "../ui.js";
import { descrever } from "./descrever.js";

// null = o mês de hoje, calculado na hora: o painel pode ficar aberto na virada do mês.
let mes = null;
const mesAtual = () => hoje().slice(0, 7);
export const mesEscolhido = () => mes ?? mesAtual();

const somarMes = (m, n) => {
  const total = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

export function seletorDeMes(app) {
  const mudar = (n) => () => {
    const novo = somarMes(mesEscolhido(), n);
    mes = novo === mesAtual() ? null : novo;
    app.redesenhar();
  };
  return el("div", { class: "mes" },
    el("button", { type: "button", class: "icone", "aria-label": "Mês anterior", onClick: mudar(-1) }, "‹"),
    el("h2", {}, nomeMes(mesEscolhido())),
    el("button", { type: "button", class: "icone", "aria-label": "Próximo mês", disabled: mesEscolhido() >= mesAtual(), onClick: mudar(1) }, "›"));
}

/** Registros do mês escolhido, do mais novo para o mais antigo. */
export const doMes = (app, serve) => app.estado.registros.map((r, i) => [r, i]).filter(([r]) => r.data.startsWith(mesEscolhido()) && serve(r))
  .sort(([a, i], [b, j]) => b.data.localeCompare(a.data) || j - i).map(([r]) => r);

export const linhaDeRegistro = (app, r, { valor, notas = [], botoes = [] }) => el("li", { class: "registro" },
  el("div", { class: "contagem" }, el("strong", {}, descrever(app, r)), el("b", {}, valor)),
  el("p", { class: "nota" }, [dataCurta(r.data), ...notas].join(" · ")),
  el("div", { class: "botoes" }, botoes, r.pagamentos?.length > 0 && botao("Pagamentos", () => abrirPagamentos(app, r), "menor"), botao("Desfazer", () => confirmarDesfazer(app, r), "menor")));

export function confirmarDesfazer(app, r) {
  const fechar = janela("Desfazer registro", el("p", {}, descrever(app, r)), el("p", { class: "nota" }, "Isso apaga o registro, como se ele nunca tivesse existido. Use quando registrou errado."),
    el("div", { class: "botoes" }, botao("Cancelar", () => fechar()), botao("Desfazer", async () => {
      if (!(await app.aplicar((e) => desfazer(e, r.id)))) return;
      fechar();
      aviso("Registro desfeito.");
    }, "cheio")));
}

function abrirPagamentos(app, r) {
  const fechar = janela("Pagamentos", el("p", {}, descrever(app, r)),
    el("p", { class: "nota" }, "Se registrou um pagamento errado, desfaça. O valor volta para A pagar."),
    el("ul", { class: "linhas" }, r.pagamentos.map((p, i) => el("li", {}, el("span", {}, reais(p.valor), el("small", {}, dataCurta(p.data))), botao("Desfazer", async () => {
      if (!(await app.aplicar((e) => desfazerPagamento(e, r.id, i)))) return;
      fechar();
      aviso("Pagamento desfeito.");
    }, "menor")))));
}

export function botaoPaguei(app, r) {
  const divida = aPagar(app.estado).find((d) => d.id === r.id);
  return divida && botao("Paguei", () => {
    const valor = campoReais("Quanto paguei agora", { inicial: divida.falta });
    const data = campoData();
    const fechar = janela("Paguei ao fornecedor", el("p", {}, descrever(app, r)), el("p", { class: "conta" }, `Falta ${reais(divida.falta)}`),
      formulario("Registrar pagamento", [valor.no, data.no], async () => {
        const pago = valor.ler(), dia = data.ler();
        if (!(await app.aplicar((e) => pagar(e, r.id, pago, dia)))) return;
        fechar();
        aviso("Pagamento registrado.");
      }));
  }, "menor cheio");
}
