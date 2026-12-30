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

function exigirVenda(r) {
  exigirCombo(r.combo);
  exigir(ehDinheiro(r.preco), "Confira o preço.");
  exigir(ehDinheiro(r.embalagem), "Confira o valor da embalagem.");
  exigir(ehDinheiro(r.entregaPaga) && ehDinheiro(r.entregaCobrada), "Confira os valores da entrega.");
  exigir(ehDinheiro(r.taxaCartao), "Confira a taxa do cartão.");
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
    if (atual.qtd > 0) return { ...r, custoUnit: Math.round(atual.valor / atual.qtd), valor: Math.round((atual.valor * r.delta) / atual.qtd) };
    exigir(ehDinheiro(r.custoUnit), "Informe quanto custou cada camisa.");
    return { ...r, valor: r.custoUnit * r.delta };
  },
  venda(estado, r) {
    exigirVenda(r);
    const atual = emEstoque(estado, r.combo);
    exigir(atual.qtd > 0, "Essa camisa não está no estoque.");
    return { ...r, custo: custoDaSaida(atual, 1) };
  },
  encomenda(estado, r) {
    exigirVenda(r);
    exigir(ehDinheiro(r.custo), "Informe quanto a encomenda custa.");
    exigirPagamentos(r.pagamentos, r.custo);
    return r;
  },
  devolucao(estado, r) {
    const venda = estado.registros.find((v) => v.id === r.vendaId);
    exigir(venda && ehVenda(venda), "Venda não encontrada.");
    exigir(!devolucaoDe(estado, r.vendaId), "Essa venda já foi devolvida.");
    exigir(typeof r.voltou === "boolean" && typeof r.devolveuEntrega === "boolean", "Diga se a camisa voltou.");
    // Copia da venda o que a devolução precisa, para cada registro se explicar sozinho.
    const { combo, preco, custo, entregaCobrada } = venda;
    return { ...r, combo, preco, custo, entregaCobrada };
  },
  gasto(estado, r) {
    exigir(typeof r.descricao === "string" && r.descricao.trim(), "Escreva com o que foi o gasto.");
    exigir(ehDinheiro(r.valor) && r.valor > 0, "Informe o valor do gasto.");
    return { ...r, descricao: r.descricao.trim() };
  },
};

export const ehVenda = (r) => r.tipo === "venda" || r.tipo === "encomenda";
export const devolucaoDe = (estado, vendaId) => estado.registros.find((r) => r.tipo === "devolucao" && r.vendaId === vendaId);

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
    case "venda":
      return [{ chave: chave(r.combo), qtd: -1, valor: -r.custo }];
    case "devolucao":
      return r.voltou ? [{ chave: chave(r.combo), qtd: 1, valor: r.custo }] : [];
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

export const lucroDe = (r) => r.preco + r.entregaCobrada - r.custo - r.embalagem - r.entregaPaga - r.taxaCartao;

/** Quanto falta pagar ao fornecedor por uma compra ou encomenda. */
function falta(r) {
  if (r.tipo !== "compra" && r.tipo !== "encomenda") return 0;
  const total = r.tipo === "compra" ? soma(r.itens, (i) => i.valor) : r.custo;
  return total - soma(r.pagamentos, (p) => p.valor);
}

export const aPagar = (estado) => estado.registros.map((r) => ({ id: r.id, falta: falta(r) })).filter((d) => d.falta > 0);

export function pagar(estado, id, valor, data) {
  const registro = estado.registros.find((r) => r.id === id);
  exigir(registro && falta(registro) > 0, "Não há nada a pagar aqui.");
  exigir(Number.isSafeInteger(valor) && valor > 0, "Informe quanto você pagou.");
  exigir(valor <= falta(registro), "Esse valor é maior que o que falta pagar.");
  exigir(ehData(data), "Informe a data.");
  const pago = { ...registro, pagamentos: [...registro.pagamentos, { data, valor }] };
  return { ...estado, registros: estado.registros.map((r) => (r === registro ? pago : r)) };
}

/** Apaga um pagamento registrado errado. Só muda a dívida, por isso nunca é bloqueado. */
export function desfazerPagamento(estado, id, indice) {
  const registro = estado.registros.find((r) => r.id === id);
  exigir(registro?.pagamentos?.[indice], "Pagamento não encontrado.");
  const corrigido = { ...registro, pagamentos: registro.pagamentos.filter((_, i) => i !== indice) };
  return { ...estado, registros: estado.registros.map((r) => (r === registro ? corrigido : r)) };
}

export function desfazer(estado, id) {
  const posicao = estado.registros.findIndex((r) => r.id === id);
  exigir(posicao >= 0, "Registro não encontrado.");
  exigir(!devolucaoDe(estado, id), "Essa venda tem uma devolução. Desfaça a devolução primeiro.");
  const entrou = new Set(movimentos(estado.registros[posicao]).filter((m) => m.qtd > 0).map((m) => m.chave));
  const saiuDepois = estado.registros.slice(posicao + 1).flatMap(movimentos).some((m) => m.qtd < 0 && entrou.has(m.chave));
  exigir(!saiuDepois, "Camisas dessa entrada já saíram do estoque. Desfaça primeiro as saídas mais novas.");
  return { ...estado, registros: estado.registros.filter((r) => r.id !== id) };
}

/** Conta do mês ("AAAA-MM"). Em "saiu" vai o dinheiro que saiu de verdade, pela data de cada pagamento. */
export function resumoMes(estado, mes) {
  const m = { vendas: 0, custo: 0, embalagem: 0, entregas: 0, taxas: 0, outros: 0, perdas: 0, lucro: 0, saiu: 0 };
  const noMes = (x) => x.data.startsWith(mes);
  for (const r of estado.registros) {
    m.saiu += soma((r.pagamentos ?? []).filter(noMes), (p) => p.valor);
    if (!noMes(r)) continue;
    if (ehVenda(r)) {
      m.vendas += r.preco + r.entregaCobrada;
      m.custo += r.custo;
      m.embalagem += r.embalagem;
      m.entregas += r.entregaPaga;
      m.taxas += r.taxaCartao;
    } else if (r.tipo === "devolucao") {
      m.vendas -= r.preco + (r.devolveuEntrega ? r.entregaCobrada : 0);
      m.custo -= r.custo;
      if (!r.voltou) m.perdas += r.custo;
    } else if (r.tipo === "gasto") {
      m.outros += r.valor;
    } else if (r.tipo === "correcao" && r.delta < 0) {
      m.perdas += r.valor;
    }
  }
  m.lucro = m.vendas - m.custo - m.embalagem - m.entregas - m.taxas - m.outros - m.perdas;
  m.saiu += m.entregas + m.taxas + m.outros;
  return m;
}

/** Lucro de cada camisa no mês, do maior para o menor. Outros gastos e perdas de estoque não são de uma venda, então ficam fora. */
export function lucroPorCamisa(estado, mes) {
  const linhas = new Map();
  for (const r of estado.registros) {
    if (!r.data.startsWith(mes) || !(ehVenda(r) || r.tipo === "devolucao")) continue;
    const { camisa } = r.combo;
    const linha = linhas.get(camisa) ?? { camisa, vendidas: 0, devolvidas: 0, lucro: 0 };
    if (ehVenda(r)) {
      linha.vendidas += 1;
      linha.lucro += lucroDe(r);
    } else {
      linha.devolvidas += 1;
      // Sai o que o cliente recebeu de volta; o custo só é recuperado se a camisa voltou.
      linha.lucro += (r.voltou ? r.custo : 0) - r.preco - (r.devolveuEntrega ? r.entregaCobrada : 0);
    }
    linhas.set(camisa, linha);
  }
  return [...linhas.values()].sort((a, b) => b.lucro - a.lucro || a.camisa.localeCompare(b.camisa));
}

/** Confere uma lista de registros vinda de fora (cópia de segurança). Lança ErroConta se algo não fechar. */
export function conferir(registros) {
  exigir(Array.isArray(registros), "Registros inválidos.");
  const ids = new Set();
  let parcial = estadoVazio();
  for (const r of registros) {
    exigir(r && /^r\d+$/.test(r.id) && !ids.has(r.id), "Registro sem identificação.");
    ids.add(r.id);
    registrar(parcial, r);
    if (r.tipo === "devolucao" || ehVenda(r)) exigir(ehDinheiro(r.custo) && ehDinheiro(r.preco) && ehDinheiro(r.entregaCobrada), "Registro incompleto.");
    if (r.tipo === "devolucao") exigirCombo(r.combo);
    if (r.tipo === "correcao") exigir(ehDinheiro(r.valor), "Registro incompleto.");
    exigir((r.itens ?? []).every((i) => ehDinheiro(i.valor)), "Registro incompleto.");
    parcial = { ...parcial, registros: [...parcial.registros, r] };
  }
  exigir([...estoque(parcial).values()].every((e) => e.qtd >= 0 && e.valor >= 0), "O estoque não fecha.");
}
