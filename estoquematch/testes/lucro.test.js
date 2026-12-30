import test from "node:test";
import assert from "node:assert/strict";
import { desfazer, ErroConta, estadoVazio, lucroPorCamisa, registrar, resumoMes } from "../js/contas.js";
import { FLA_G, comEstoque, compra, devolucao, encomenda, venda } from "./ajuda.js";

const com = (estado, ...registros) => registros.reduce(registrar, estado);
const zero = { vendas: 0, custo: 0, embalagem: 0, entregas: 0, taxas: 0, outros: 0, perdas: 0, lucro: 0, saiu: 0 };
const gasto = (valor, data = "2026-12-15") => ({ tipo: "gasto", data, descricao: "Anúncio", valor });

test("mês sem registros é zero", () => {
  assert.deepEqual(resumoMes(estadoVazio(), "2026-12"), zero);
});

test("comprar para o estoque não muda o lucro, só o dinheiro que saiu", () => {
  const e = com(estadoVazio(), compra([{ combo: FLA_G, qtd: 10, custoUnit: 7000 }], { frete: 5000, pagamentos: [{ data: "2026-12-10", valor: 40000 }, { data: "2027-01-02", valor: 35000 }] }));
  assert.deepEqual(resumoMes(e, "2026-12"), { ...zero, saiu: 40000 });
  assert.deepEqual(resumoMes(e, "2027-01"), { ...zero, saiu: 35000 });
});

test("estoque inicial não é gasto", () => {
  assert.deepEqual(resumoMes(comEstoque(5), "2026-12"), zero);
});

test("soma venda, encomenda e gastos do mês, linha por linha", () => {
  const e = com(comEstoque(5), venda({ entregaPaga: 1000, entregaCobrada: 1500, taxaCartao: 500 }), encomenda(), gasto(2000), gasto(9999, "2026-11-30"));
  assert.deepEqual(resumoMes(e, "2026-12"), {
    vendas: 13900 + 1500 + 13900, custo: 15000, embalagem: 600, entregas: 1000, taxas: 500, outros: 2000, perdas: 0,
    lucro: 10200, saiu: 4000 + 1000 + 500 + 2000,
  });
});

test("perda no estoque reduz o lucro; aumento não", () => {
  const correcao = (delta) => ({ tipo: "correcao", data: "2026-12-11", combo: FLA_G, delta });
  assert.deepEqual(resumoMes(com(comEstoque(5), correcao(-2)), "2026-12"), { ...zero, perdas: 15000, lucro: -15000 });
  assert.deepEqual(resumoMes(com(comEstoque(5), correcao(2)), "2026-12"), zero);
});

test("a devolução conta no mês dela e não mexe no mês da venda", () => {
  const base = com(comEstoque(1), venda({ entregaPaga: 1000, entregaCobrada: 1000 }));
  const dezembro = resumoMes(base, "2026-12");
  const voltou = com(base, devolucao("r2"));
  assert.deepEqual(resumoMes(voltou, "2026-12"), dezembro);
  assert.deepEqual(resumoMes(voltou, "2027-01"), { ...zero, vendas: -14900, custo: -7500, lucro: -7400 });
  const ficouEntrega = com(base, devolucao("r2", { devolveuEntrega: false }));
  assert.equal(resumoMes(ficouEntrega, "2027-01").vendas, -13900);
});

test("a camisa que não voltou vira perda, sem descontar o custo duas vezes", () => {
  const e = com(comEstoque(1), venda(), devolucao("r2", { voltou: false }));
  const janeiro = resumoMes(e, "2027-01");
  assert.deepEqual(janeiro, { ...zero, vendas: -13900, custo: -7500, perdas: 7500, lucro: -13900 });
  assert.equal(resumoMes(e, "2026-12").lucro + janeiro.lucro, -7500 - 300);
});

test("gasto pede descrição e valor, e pode ser desfeito", () => {
  assert.throws(() => com(estadoVazio(), { ...gasto(100), descricao: "  " }), ErroConta);
  assert.throws(() => com(estadoVazio(), gasto(0)), ErroConta);
  assert.deepEqual(desfazer(com(estadoVazio(), gasto(100)), "r1"), estadoVazio());
});

test("lucro por camisa: soma vendas e encomendas, da que mais deu lucro para a que menos deu", () => {
  const LYON = { ...FLA_G, camisa: "lyon" };
  const e = com(comEstoque(5), venda(), venda({ combo: { ...FLA_G }, preco: 12900 }), encomenda({ combo: LYON }), venda({ data: "2026-11-30" }), gasto(2000),
    { tipo: "correcao", data: "2026-12-11", combo: FLA_G, delta: -1 });
  assert.deepEqual(lucroPorCamisa(e, "2026-12"), [
    { camisa: "flamengo-26-27", vendidas: 2, devolvidas: 0, lucro: 11200 },
    { camisa: "lyon", vendidas: 1, devolvidas: 0, lucro: 6100 },
  ]);
  assert.deepEqual(lucroPorCamisa(e, "2026-10"), []);
});

test("lucro por camisa: desconta a devolução no mês dela", () => {
  const base = com(comEstoque(1), venda({ entregaPaga: 1000, entregaCobrada: 1000 }));
  const linha = (mais) => lucroPorCamisa(com(base, devolucao("r2", mais)), "2027-01")[0];
  assert.deepEqual(linha({}), { camisa: "flamengo-26-27", vendidas: 0, devolvidas: 1, lucro: -7400 });
  assert.equal(linha({ devolveuEntrega: false }).lucro, -6400);
  assert.equal(linha({ voltou: false }).lucro, -14900);
});
