// Regras de estoque e dinheiro. Tudo é calculado a partir da lista de registros, na ordem em que entraram.
// Nenhuma função altera o estado recebido.

export const TAMANHOS = ["P", "M", "G", "GG"];
export const MANGAS = ["curta", "longa"];
export const VERSOES = ["masculina", "feminina"];

export class ErroConta extends Error {}

const exigir = (condicao, mensagem) => { if (!condicao) throw new ErroConta(mensagem); };
const soma = (lista, valor) => lista.reduce((total, x) => total + valor(x), 0);
const ehDinheiro = (v) => Number.isSafeInteger(v) && v >= 0;
const ehData = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export function estadoVazio() {
  return {
    versao: 1,
    revisao: 0,
    ajustes: { embalagem: null, limiteAcabando: 1, ultimaCopia: null },
    camisasExtras: [],
    precos: {},
    registros: [],
  };
}

export const chave = ({ camisa, tam, manga, versao }) => [camisa, tam, manga, versao].join("|");

export function lerChave(texto) {
  const [camisa, tam, manga, versao] = texto.split("|");
  return { camisa, tam, manga, versao };
}

function exigirCombo(c) {
  exigir(c && typeof c.camisa === "string" && c.camisa && TAMANHOS.includes(c.tam) && MANGAS.includes(c.manga) && VERSOES.includes(c.versao),
    "Escolha a camisa, o tamanho, a manga e a versão.");
}

function exigirItens(itens) {
  exigir(Array.isArray(itens) && itens.length, "Coloque pelo menos uma camisa.");
  for (const i of itens) {
    exigirCombo(i.combo);
    exigir(Number.isSafeInteger(i.qtd) && i.qtd > 0, "A quantidade precisa ser 1 ou mais.");
    exigir(ehDinheiro(i.custoUnit), "Informe quanto custou cada camisa.");
  }
}

function exigirPagamentos(pagamentos, total) {
  exigir(Array.isArray(pagamentos) && pagamentos.every((p) => ehData(p.data) && Number.isSafeInteger(p.valor) && p.valor > 0), "Confira o valor pago.");
  exigir(soma(pagamentos, (p) => p.valor) <= total, "O valor pago é maior que o custo total.");
}

/** Divide o frete igualmente entre as unidades; os centavos que sobram vão um a um para as primeiras. */
function comFrete(itens, frete) {
  const unidades = soma(itens, (i) => i.qtd);
  const base = Math.floor(frete / unidades);
  let resto = frete % unidades;
  return itens.map((i) => {
    const extra = Math.min(resto, i.qtd);
    resto -= extra;
    return { ...i, valor: i.qtd * (i.custoUnit + base) + extra };
  });
}

const custoDaSaida = ({ qtd, valor }, saem) => (saem === qtd ? valor : Math.round((valor * saem) / qtd));

// Cada tipo confere os dados e devolve o registro com os custos do momento já gravados.
const PREPARAR = {
  inicial(estado, r) {
    exigirItens(r.itens);
    return { ...r, itens: comFrete(r.itens, 0) };
  },
  compra(estado, r) {
    exigirItens(r.itens);
    exigir(ehDinheiro(r.frete), "Confira o valor do frete.");
    const itens = comFrete(r.itens, r.frete);
    exigirPagamentos(r.pagamentos, soma(itens, (i) => i.valor));
    return { ...r, itens };
  },
  correcao(estado, r) {
    exigirCombo(r.combo);
    exigir(Number.isSafeInteger(r.delta) && r.delta !== 0, "A quantidade não mudou.");
    const atual = emEstoque(estado, r.combo);
    if (r.delta < 0) {
      exigir(-r.delta <= atual.qtd, "Não há tantas camisas assim no estoque.");
      return { ...r, valor: custoDaSaida(atual, -r.delta) };
    }
    if (atual.qtd > 0) return { ...r, valor: Math.round((atual.valor * r.delta) / atual.qtd) };
    exigir(ehDinheiro(r.custoUnit), "Informe quanto custou cada camisa.");
    return { ...r, valor: r.custoUnit * r.delta };
  },
};

export function registrar(estado, registro) {
  exigir(Object.hasOwn(PREPARAR, registro.tipo), "Tipo de registro desconhecido.");
  exigir(ehData(registro.data), "Informe a data.");
  const ultimo = Math.max(0, ...estado.registros.map((r) => Number(r.id.slice(1))));
  const pronto = { ...PREPARAR[registro.tipo](estado, registro), id: `r${ultimo + 1}` };
  return { ...estado, registros: [...estado.registros, pronto] };
}

/** O que um registro muda no estoque: quantidade e valor, negativos quando sai. */
function movimentos(r) {
  switch (r.tipo) {
    case "inicial":
    case "compra":
      return r.itens.map((i) => ({ chave: chave(i.combo), qtd: i.qtd, valor: i.valor }));
    case "correcao":
      return [{ chave: chave(r.combo), qtd: r.delta, valor: Math.sign(r.delta) * r.valor }];
    default:
      return [];
  }
}

export function estoque(estado) {
  const mapa = new Map();
  for (const r of estado.registros) {
    for (const m of movimentos(r)) {
      const atual = mapa.get(m.chave) ?? { qtd: 0, valor: 0, jaTeve: true };
      mapa.set(m.chave, { ...atual, qtd: atual.qtd + m.qtd, valor: atual.valor + m.valor });
    }
  }
  return mapa;
}

export const emEstoque = (estado, combo) => estoque(estado).get(chave(combo)) ?? { qtd: 0, valor: 0, jaTeve: false };

export function acabando(estado) {
  return [...estoque(estado)].filter(([, e]) => e.qtd <= estado.ajustes.limiteAcabando).map(([k]) => k);
}
