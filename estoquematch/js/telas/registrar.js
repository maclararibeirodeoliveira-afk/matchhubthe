// Janelas que registram algo: venda, encomenda, chegada, estoque inicial, correção, camisa nova e preço.
import { emEstoque, lerChave, lucroDe, MANGAS, registrar, TAMANHOS, VERSOES } from "../contas.js";
import { nomeCombo, reais } from "../formato.js";
import { campoData, campoFoto, campoLista, campoQuantidade, campoReais, campoTexto, erroSolto, formulario } from "../formulario.js";
import { aviso, botao, el, escolha, janela } from "../ui.js";

const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
const camisas = (n) => (n === 1 ? "1 camisa" : `${n} camisas`);
const opcoesDe = (lista) => lista.map((v) => [v, maiuscula(v)]);

/** Campos de dinheiro iguais na venda e na encomenda. */
function camposDaVenda(app, camisa) {
  const lembrada = app.estado.ajustes.embalagem;
  const c = {
    preco: campoReais("Preço", { inicial: camisa.preco, dica: "Mude se deu desconto ou cobrou pela personalização." }),
    embalagem: campoReais("Embalagem", { inicial: lembrada, dica: lembrada === null ? "Quanto custa a embalagem de uma camisa. Vou lembrar nas próximas vendas." : null }),
    entregaPaga: campoReais("Paguei de entrega", { vazio: 0 }),
    entregaCobrada: campoReais("Cobrei de entrega", { vazio: 0 }),
    taxaCartao: campoReais("Taxa do cartão", { vazio: 0, dica: "Só se o cliente pagou no cartão." }),
  };
  const data = campoData();
  return {
    nos: [c.preco.no, c.embalagem.no, el("div", { class: "lado-a-lado" }, c.entregaPaga.no, c.entregaCobrada.no), c.taxaCartao.no, data.no],
    valores: () => Object.fromEntries(Object.entries(c).map(([nome, campo]) => [nome, campo.valor()])),
    ler: () => ({ ...Object.fromEntries(Object.entries(c).map(([nome, campo]) => [nome, campo.ler()])), data: data.ler() }),
  };
}

const lembrarEmbalagem = (estado, embalagem) =>
  (estado.ajustes.embalagem === null ? { ...estado, ajustes: { ...estado.ajustes, embalagem } } : estado);

const mostrarLucro = (valores) => (Object.values(valores).includes(null) ? "Lucro: preencha os valores" : `Lucro: ${reais(lucroDe(valores))}`);

async function gravarVenda(app, fechar, registro, texto) {
  if (!(await app.aplicar((e) => registrar(lembrarEmbalagem(e, registro.embalagem), registro)))) return;
  fechar();
  aviso(`${texto} Lucro de ${reais(lucroDe(app.estado.registros.at(-1)))}.`);
}

export function abrirVendi(app, camisa) {
  const combos = [...app.estoque].filter(([k, e]) => e.qtd > 0 && lerChave(k).camisa === camisa.id).map(([k]) => lerChave(k))
    .sort((a, b) => TAMANHOS.indexOf(a.tam) - TAMANHOS.indexOf(b.tam));
  if (!combos.length) {
    const fechar = janela("Sem estoque", el("p", {}, `${camisa.nome} não está no estoque. Se o cliente encomendou, registre como encomenda.`),
      el("div", { class: "botoes" }, botao("Registrar encomenda", () => { fechar(); abrirEncomenda(app, camisa); }, "cheio"), botao("Chegou camisa", () => { fechar(); abrirChegou(app, camisa); })));
    return;
  }
  let combo = combos.length === 1 ? combos[0] : null;
  const campos = camposDaVenda(app, camisa);
  const erro = erroSolto();
  const lucro = el("p", { class: "conta", role: "status" });
  const custo = () => { const { qtd, valor } = emEstoque(app.estado, combo); return Math.round(valor / qtd); };
  const recalcular = () => { lucro.textContent = combo ? mostrarLucro({ ...campos.valores(), custo: custo() }) : "Lucro: escolha a camisa"; };
  const form = formulario("Confirmar venda", [
    escolha("Qual você vendeu", combos.map((c) => [c, `${nomeCombo(c)} (${emEstoque(app.estado, c).qtd})`]), combo, (c) => { combo = c; erro.limpar(); recalcular(); }),
    erro.no, campos.nos, lucro,
  ], async () => {
    if (!combo) erro.mostrar("Escolha qual camisa você vendeu.");
    await gravarVenda(app, fechar, { tipo: "venda", combo, ...campos.ler() }, "Venda registrada.");
  });
  form.addEventListener("input", recalcular);
  recalcular();
  const fechar = janela(`Vendi: ${camisa.nome}`, form, botao("Foi por encomenda", () => { fechar(); abrirEncomenda(app, camisa); }, "menor"));
}

export function abrirEncomenda(app, camisa) {
  const combo = { camisa: camisa.id, tam: null, manga: "curta", versao: "masculina" };
  const campos = camposDaVenda(app, camisa);
  const pago = campoReais("Já paguei ao fornecedor", { vazio: 0 });
  const falta = campoReais("Falta pagar ao fornecedor", { vazio: 0, dica: "Se teve frete do fornecedor, some nesses valores." });
  const erro = erroSolto(), erroCusto = erroSolto();
  const total = el("p", { class: "conta" }), lucro = el("p", { class: "conta", role: "status" });
  const recalcular = () => {
    const custo = pago.valor() === null || falta.valor() === null ? null : pago.valor() + falta.valor();
    total.textContent = `Custo total: ${custo === null ? "confira os valores" : reais(custo)}`;
    lucro.textContent = mostrarLucro({ ...campos.valores(), custo });
  };
  const form = formulario("Confirmar encomenda", [
    escolha("Tamanho", TAMANHOS.map((t) => [t, t]), null, (t) => { combo.tam = t; erro.limpar(); }), erro.no,
    escolha("Manga", opcoesDe(MANGAS), combo.manga, (m) => { combo.manga = m; }),
    escolha("Versão", opcoesDe(VERSOES), combo.versao, (v) => { combo.versao = v; }),
    el("div", { class: "lado-a-lado" }, pago.no, falta.no), erroCusto.no, total, campos.nos, lucro,
  ], async () => {
    erroCusto.limpar();
    if (!combo.tam) erro.mostrar("Escolha o tamanho.");
    const jaPago = pago.ler(), custo = jaPago + falta.ler();
    if (!custo) erroCusto.mostrar("Informe quanto a camisa custa no fornecedor.");
    const resto = campos.ler();
    const pagamentos = jaPago ? [{ data: resto.data, valor: jaPago }] : [];
    await gravarVenda(app, fechar, { tipo: "encomenda", combo: { ...combo }, custo, pagamentos, ...resto }, "Encomenda registrada.");
  });
  form.addEventListener("input", recalcular);
  recalcular();
  const fechar = janela(`Encomenda: ${camisa.nome}`, form);
}

/** Lista de camisas com quantidade por tamanho, usada na chegada e no estoque inicial. */
function blocosDeCamisas(app, camisa, aoMudar) {
  const blocos = [];
  const area = el("div", { class: "blocos" });
  function novo(id) {
    const b = { manga: "curta", versao: "masculina", erro: erroSolto() };
    const anterior = blocos.at(-1)?.custo.valor() ?? null;
    b.qual = campoLista("Qual camisa", [["", "Escolha a camisa"], ...app.camisas.map((c) => [c.id, c.nome]).sort((x, y) => x[1].localeCompare(y[1], "pt-BR"))], id);
    b.qtds = TAMANHOS.map((t) => [t, campoQuantidade(t, { vazio: 0 })]);
    b.custo = campoReais("Custo de cada camisa", { inicial: anterior, dica: "Sem o frete." });
    b.no = el("fieldset", { class: "bloco", "aria-label": `Camisa ${blocos.length + 1}` }, b.qual.no, el("div", { class: "quantidades" }, b.qtds.map(([, c]) => c.no)), b.erro.no,
      escolha("Manga", opcoesDe(MANGAS), b.manga, (v) => { b.manga = v; }), escolha("Versão", opcoesDe(VERSOES), b.versao, (v) => { b.versao = v; }), b.custo.no,
      blocos.length > 0 && botao("Tirar esta camisa", () => {
        blocos.splice(blocos.indexOf(b), 1);
        b.no.remove();
        blocos.forEach((x, i) => x.no.setAttribute("aria-label", `Camisa ${i + 1}`));
        aoMudar();
      }, "menor"));
    b.no.addEventListener("input", () => b.erro.limpar());
    blocos.push(b);
    area.append(b.no);
  }
  novo(camisa.id);
  const itens = (b, ler) => b.qtds.map(([tam, c]) => ({ combo: { camisa: b.qual[ler](), tam, manga: b.manga, versao: b.versao }, qtd: c[ler](), custoUnit: null })).filter((i) => i.qtd !== 0);
  return {
    no: el("div", { class: "blocos" }, area, botao("+ Outra camisa", () => { novo(""); aoMudar(); }, "menor")),
    ler: () => blocos.flatMap((b) => {
      const lista = itens(b, "ler");
      if (!lista.length) b.erro.mostrar("Coloque a quantidade de pelo menos um tamanho.");
      const custoUnit = b.custo.ler();
      return lista.map((i) => ({ ...i, custoUnit }));
    }),
    /** {unidades, valor} do que já foi digitado, ou null se algo está inválido. */
    parcial() {
      const partes = blocos.map((b) => { const qtds = b.qtds.map(([, c]) => c.valor()); return { invalido: qtds.includes(null) || b.custo.valor() === null, n: qtds.reduce((s, q) => s + q, 0), custo: b.custo.valor() }; });
      return partes.some((p) => p.invalido) ? null : { unidades: partes.reduce((s, p) => s + p.n, 0), valor: partes.reduce((s, p) => s + p.n * p.custo, 0) };
    },
  };
}

const quantas = (itens) => camisas(itens.reduce((s, i) => s + i.qtd, 0));

export function abrirChegou(app, camisa) {
  let pagouTudo = true;
  const recalcular = () => {
    const p = blocos.parcial(), f = frete.valor();
    total.textContent = p && p.unidades && f !== null ? `Total: ${reais(p.valor + f)} · ${reais(Math.round((p.valor + f) / p.unidades))} por camisa` : "Total: preencha quantidade e custo";
  };
  const total = el("p", { class: "conta", role: "status" });
  const blocos = blocosDeCamisas(app, camisa, () => recalcular());
  const frete = campoReais("Frete do fornecedor", { vazio: 0, dica: "Um valor só para a compra toda. Eu divido entre as camisas." });
  const pago = campoReais("Quanto já paguei", { vazio: 0 });
  const data = campoData();
  pago.no.hidden = true;
  const form = formulario("Registrar chegada", [
    blocos.no, frete.no, total,
    escolha("Pagamento", [[true, "Paguei tudo"], [false, "Falta pagar"]], true, (v) => { pagouTudo = v; pago.no.hidden = v; }), pago.no, data.no,
  ], async () => {
    const itens = blocos.ler(), valorFrete = frete.ler();
    const custoTotal = itens.reduce((s, i) => s + i.qtd * i.custoUnit, valorFrete);
    const valor = pagouTudo ? custoTotal : pago.ler(), dia = data.ler();
    const registro = { tipo: "compra", data: dia, itens, frete: valorFrete, pagamentos: valor ? [{ data: dia, valor }] : [] };
    if (!(await app.aplicar((e) => registrar(e, registro)))) return;
    fechar();
    aviso(`Chegada registrada: ${quantas(itens)}.`);
  });
  form.addEventListener("input", recalcular);
  recalcular();
  const fechar = janela("Chegou camisa", form);
}

export function abrirInicial(app, camisa) {
  const blocos = blocosDeCamisas(app, camisa, () => {});
  const data = campoData();
  const fechar = janela("Já tenho no estoque",
    el("p", { class: "nota" }, "Para as camisas que você já tinha antes de usar o painel. Não conta como gasto nem dívida."),
    formulario("Guardar estoque", [blocos.no, data.no], async () => {
      const itens = blocos.ler(), dia = data.ler();
      if (!(await app.aplicar((e) => registrar(e, { tipo: "inicial", data: dia, itens })))) return;
      fechar();
      aviso(`Estoque guardado: ${quantas(itens)}.`);
    }));
}

export function abrirCorrigir(app, combo) {
  const { qtd, valor } = emEstoque(app.estado, combo);
  const nova = campoQuantidade("Quantas você tem de verdade", { inicial: qtd });
  const custo = campoReais("Custo de cada camisa");
  const data = campoData();
  const efeito = el("p", { class: "nota", role: "status" });
  const recalcular = () => {
    const n = nova.valor();
    custo.no.hidden = !(qtd === 0 && n > 0);
    if (n === null || n === qtd) efeito.textContent = `Hoje o painel mostra ${qtd}.`;
    else if (n > qtd) efeito.textContent = `${n - qtd} a mais. Não muda o lucro.`;
    else efeito.textContent = `${qtd - n} a menos, no valor de ${reais(n === 0 ? valor : Math.round((valor * (qtd - n)) / qtd))}, vai contar como perda.`;
  };
  const form = formulario("Corrigir quantidade", [nova.no, custo.no, efeito, data.no], async () => {
    const contadas = nova.ler();
    const registro = { tipo: "correcao", combo, data: data.ler(), ...(custo.no.hidden ? {} : { custoUnit: custo.ler() }) };
    // A diferença é calculada na hora de gravar: outra aba pode ter mudado o estoque com esta janela aberta.
    if (!(await app.aplicar((e) => registrar(e, { ...registro, delta: contadas - emEstoque(e, combo).qtd })))) return;
    fechar();
    aviso("Quantidade corrigida.");
  });
  form.addEventListener("input", recalcular);
  recalcular();
  const fechar = janela("Corrigir quantidade", el("p", {}, `${app.camisa(combo.camisa).nome} · ${nomeCombo(combo)}`), form);
}

/** Reduz a foto para caber no aparelho e na cópia: no máximo 800 px, em JPEG. */
async function reduzir(arquivo) {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, 800 / Math.max(imagem.width, imagem.height));
  const tela = el("canvas", { width: Math.max(1, Math.round(imagem.width * escala)), height: Math.max(1, Math.round(imagem.height * escala)) });
  const pincel = tela.getContext("2d");
  pincel.fillStyle = "#fff";
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
  return tela.toDataURL("image/jpeg", 0.82);
}

export function abrirNovaCamisa(app) {
  const nome = campoTexto("Nome", { mensagem: "Escreva o nome da camisa." });
  const preco = campoReais("Preço");
  const foto = campoFoto("Foto");
  const erro = erroSolto();
  const fechar = janela("Camisa nova", formulario("Adicionar camisa", [nome.no, preco.no, foto.no, erro.no], async () => {
    erro.limpar();
    const camisa = { nome: nome.ler().toUpperCase(), preco: preco.ler() };
    const arquivo = foto.ler();
    try { camisa.foto = await reduzir(arquivo); } catch { erro.mostrar("Não consegui abrir essa foto. Tente uma foto em JPG ou PNG."); }
    const numero = (e) => Math.max(0, ...e.camisasExtras.map((c) => Number(c.id.split("-")[1]))) + 1;
    if (!(await app.aplicar((e) => ({ ...e, camisasExtras: [...e.camisasExtras, { id: `nova-${numero(e)}`, ...camisa }] })))) return;
    fechar();
    aviso(`${camisa.nome} adicionada. Ela aparece em "Todas".`);
  }));
}

export function abrirPreco(app, camisa) {
  const preco = campoReais("Preço", { inicial: camisa.preco, dica: "Muda só no painel. O site dos clientes continua igual." });
  const fechar = janela(`Preço: ${camisa.nome}`, formulario("Guardar preço", [preco.no], async () => {
    const valor = preco.ler();
    if (!(await app.aplicar((e) => ({ ...e, precos: { ...e.precos, [camisa.id]: valor } })))) return;
    fechar();
    aviso("Preço guardado.");
  }));
}
