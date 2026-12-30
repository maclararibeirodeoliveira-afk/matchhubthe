import { chave, estadoVazio, registrar } from "../js/contas.js";

export const FLA_G = { camisa: "flamengo-26-27", tam: "G", manga: "curta", versao: "masculina" };
export const FLA_M = { ...FLA_G, tam: "M" };
export const no = (mapa, combo) => mapa.get(chave(combo));
export const compra = (itens, mais = {}) => ({ tipo: "compra", data: "2026-12-10", itens, frete: 0, pagamentos: [], ...mais });
export const comEstoque = (qtd = 10, custoUnit = 7500, combo = FLA_G) =>
  registrar(estadoVazio(), { tipo: "inicial", data: "2026-12-01", itens: [{ combo, qtd, custoUnit }] });
