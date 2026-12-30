import { acabando, aPagar, chave, lerChave, TAMANHOS } from "../contas.js";
import { dataCurta, nomeCombo, reais, semAcento } from "../formato.js";
import { botao, el, escolha, foto, janela } from "../ui.js";
import { confirmarDesfazer } from "./comum.js";
import { descrever, envolve } from "./descrever.js";
import { abrirChegou, abrirCorrigir, abrirEncomenda, abrirInicial, abrirMostrarNoSite, abrirNovaCamisa, abrirPreco, abrirVendi, CATEGORIAS } from "./registrar.js";

// O que está escolhido continua ao trocar de aba ou registrar algo. O filtro começa conforme haja estoque.
const vista = { filtro: null, categoria: "Todas", busca: "" };

const doIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const comoApp = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

const combosDe = (app, camisa) => [...app.estoque].filter(([k]) => lerChave(k).camisa === camisa.id).map(([k, e]) => ({ ...lerChave(k), ...e }));

export function montar(app) {
  const baixas = new Set(acabando(app.estado).map((k) => lerChave(k).camisa));
  const total = [...app.estoque.values()].reduce((s, e) => s + e.qtd, 0);
  const divida = aPagar(app.estado).reduce((s, d) => s + d.falta, 0);
  const temEstoque = new Set([...app.estoque].filter(([, e]) => e.qtd > 0).map(([k]) => lerChave(k).camisa));
  vista.filtro ??= total > 0 ? "Tenho" : "Todas";

  const lista = el("div", { class: "camisas" });
  const quantas = el("p", { class: "nota", role: "status" });
  function listar() {
    const termos = semAcento(vista.busca).split(/\s+/).filter(Boolean);
    const visiveis = app.camisas.filter((c) =>
      (vista.filtro === "Todas" || (vista.filtro === "Tenho" ? temEstoque : baixas).has(c.id))
      && (vista.categoria === "Todas" || c.categoria === vista.categoria)
      && termos.every((t) => semAcento(`${c.nome} ${c.categoria}`).includes(t)));
    quantas.textContent = visiveis.length === 1 ? "1 camisa" : `${visiveis.length} camisas`;
    lista.replaceChildren(...(visiveis.length ? visiveis.map((c) => cartao(app, c)) : [el("p", { class: "vazio" }, "Nenhuma camisa encontrada. Mude a busca ou o filtro.")]));
  }
  const filtrar = (campo) => (valor) => { vista[campo] = valor; listar(); };
  listar();

  return el("div", { class: "tela" },
    !app.estado.registros.length && doIphone() && !comoApp() && orientarIphone(),
    !app.estado.registros.length && el("section", { class: "destaque" }, el("h2", {}, "Comece por aqui"),
      el("p", {}, "Procure uma camisa que você já tem, toque na foto e depois em ", el("strong", {}, "Já tenho no estoque"), "."),
      el("p", { class: "nota" }, "Use Chegou só para as compras novas, porque elas contam como dinheiro que saiu.")),
    el("dl", { class: "resumo quatro" },
      el("div", {}, el("dt", {}, "Em estoque"), el("dd", {}, String(total))),
      el("div", {}, el("dt", {}, "Acabando"), el("dd", {}, String(acabando(app.estado).length))),
      el("div", {}, el("dt", {}, "A pagar"), el("dd", {}, reais(divida))),
      el("div", {}, el("dt", {}, "Custo por camisa"), el("dd", {}, total
        ? el("button", { type: "button", "aria-label": "Ver o custo de cada camisa", onClick: () => custos(app) }, reais(custoMedio([...app.estoque.values()])), el("span", { "aria-hidden": "true" }, " ›"))
        : reais(0)))),
    el("input", { type: "search", class: "busca", placeholder: "Buscar time...", "aria-label": "Buscar camisa", autocomplete: "off", value: vista.busca, onInput: (e) => filtrar("busca")(e.target.value) }),
    escolha("Mostrar", ["Tenho", "Acabando", "Todas"].map((f) => [f, f]), vista.filtro, filtrar("filtro")),
    escolha("Categoria", ["Todas", ...CATEGORIAS].map((c) => [c, c]), vista.categoria, filtrar("categoria")),
    el("div", { class: "contagem" }, quantas, botao("+ Camisa nova", () => abrirNovaCamisa(app), "menor")),
    lista);
}

const custoMedio = (partes) => Math.round(partes.reduce((s, p) => s + p.valor, 0) / partes.reduce((s, p) => s + p.qtd, 0));

function custos(app) {
  const linhas = app.camisas.map((camisa) => ({ camisa, combos: combosDe(app, camisa).filter((c) => c.qtd > 0) })).filter((l) => l.combos.length)
    .sort((a, b) => a.camisa.nome.localeCompare(b.camisa.nome, "pt-BR"));
  janela("Custo por camisa",
    el("p", { class: "nota" }, "Média do que você pagou pelas camisas que estão no estoque, com o frete do fornecedor. Não inclui a embalagem."),
    el("ul", { class: "linhas" }, linhas.map(({ camisa, combos }) => {
      const cada = combos.map((c) => custoMedio([c])), menor = Math.min(...cada), maior = Math.max(...cada);
      return el("li", {},
        el("span", {}, camisa.nome, el("small", {}, `${combos.reduce((s, c) => s + c.qtd, 0)} no estoque${menor < maior ? ` · de ${reais(menor)} a ${reais(maior)}` : ""}`)),
        el("b", {}, reais(custoMedio(combos))));
    })));
}

function orientarIphone() {
  return el("section", { class: "destaque" }, el("h2", {}, "Antes de começar no iPhone"),
    el("p", {}, "Toque em Compartilhar e em ", el("strong", {}, "Adicionar à Tela de Início"), ". Depois use sempre o painel por esse ícone."),
    el("p", { class: "nota" }, "O Safari pode apagar os dados de sites que ficam 7 dias sem uso. O ícone evita isso, mas guarda os dados separado do Safari, por isso crie antes do primeiro registro."));
}

function cartao(app, camisa) {
  const combos = combosDe(app, camisa);
  const doTamanho = (tam) => combos.filter((c) => c.tam === tam).reduce((s, c) => s + c.qtd, 0);
  return el("article", { class: "camisa" },
    el("button", { type: "button", class: "ver", "aria-label": `Ver ${camisa.nome}`, onClick: () => detalhe(app, camisa) }, foto(camisa)),
    el("div", { class: "dados" },
      el("h2", {}, el("button", { type: "button", onClick: () => detalhe(app, camisa) }, camisa.nome)),
      el("p", { class: "preco" }, reais(camisa.preco)),
      el("ul", { class: "tamanhos", "aria-label": "Quantidade por tamanho" }, TAMANHOS.map((t) => el("li", { class: doTamanho(t) ? "" : "zero" }, el("span", {}, t), " ", el("b", {}, String(doTamanho(t)))))),
      el("div", { class: "botoes" }, botao("Vendi", () => abrirVendi(app, camisa), "cheio menor"), botao("Chegou", () => abrirChegou(app, camisa), "menor"))));
}

function detalhe(app, camisa) {
  const combos = combosDe(app, camisa).sort((a, b) => TAMANHOS.indexOf(a.tam) - TAMANHOS.indexOf(b.tam) || chave(a).localeCompare(chave(b)));
  const historico = app.estado.registros.filter((r) => envolve(r, camisa.id)).reverse();
  const depois = (abrir, alvo = camisa) => () => { fechar(); abrir(app, alvo); };
  const fechar = janela(camisa.nome,
    el("div", { class: "fotos" }, camisa.fotos.map((f, i) => el("figure", {}, foto(camisa, i), el("figcaption", {}, f.rotulo)))),
    el("p", { class: "contagem" }, el("span", { class: "preco" }, reais(camisa.preco)), camisa.doPainel ? botao("Editar", depois(abrirNovaCamisa), "menor") : botao("Mudar preço", depois(abrirPreco), "menor")),
    camisa.doPainel && el("p", { class: "contagem" }, el("span", { class: "nota" }, camisa.noSite ? "Aparece no site" : "Só no painel"), botao(camisa.noSite ? "Tirar do site" : "Mostrar no site", depois(abrirMostrarNoSite), "menor")),
    el("div", { class: "botoes" }, botao("Vendi", depois(abrirVendi), "cheio"), botao("Chegou", depois(abrirChegou)), botao("Encomenda", depois(abrirEncomenda)), botao("Já tenho no estoque", depois(abrirInicial))),
    el("h3", {}, "No estoque"),
    combos.length
      ? el("ul", { class: "linhas" }, combos.map((c) => el("li", {},
        el("span", {}, nomeCombo(c), c.qtd > 0 && el("small", {}, `custo médio ${reais(Math.round(c.valor / c.qtd))}`)),
        el("b", {}, String(c.qtd)),
        botao("Corrigir", depois(abrirCorrigir, { camisa: c.camisa, tam: c.tam, manga: c.manga, versao: c.versao }), "menor"))))
      : el("p", { class: "nota" }, "Você ainda não registrou essa camisa."),
    historico.length > 0 && [el("h3", {}, "Histórico"), el("ul", { class: "linhas" }, historico.map((r) =>
      el("li", {}, el("span", {}, descrever(app, r, camisa.id), el("small", {}, dataCurta(r.data))), botao("Desfazer", depois(confirmarDesfazer, r), "menor"))))]);
}
