import { chave, estadoVazio, registrar } from "../js/contas.js";

export const FLA_G = { camisa: "flamengo-26-27", tam: "G", manga: "curta", versao: "masculina" };
export const FLA_M = { ...FLA_G, tam: "M" };
export const no = (mapa, combo) => mapa.get(chave(combo));
export const compra = (itens, mais = {}) => ({ tipo: "compra", data: "2026-12-10", itens, frete: 0, pagamentos: [], ...mais });
export const comEstoque = (qtd = 10, custoUnit = 7500, combo = FLA_G) =>
  registrar(estadoVazio(), { tipo: "inicial", data: "2026-12-01", itens: [{ combo, qtd, custoUnit }] });
export const venda = (mais = {}) => ({
  tipo: "venda", data: "2026-12-20", combo: FLA_G, preco: 13900, embalagem: 300,
  entregaPaga: 0, entregaCobrada: 0, taxaCartao: 0, ...mais,
});
export const encomenda = (mais = {}) => ({ ...venda(), tipo: "encomenda", custo: 7500, pagamentos: [{ data: "2026-12-20", valor: 4000 }], ...mais });
export const devolucao = (vendaId, mais = {}) => ({ tipo: "devolucao", data: "2027-01-04", vendaId, voltou: true, devolveuEntrega: true, ...mais });
export const ultimo = (e) => e.registros.at(-1);
