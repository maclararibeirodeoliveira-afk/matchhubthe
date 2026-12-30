import test from "node:test";
import assert from "node:assert/strict";
import { acabando, chave, ErroConta, estadoVazio, estoque, registrar } from "../js/contas.js";
import { FLA_G, FLA_M, comEstoque, compra, no } from "./ajuda.js";

const item = (combo, qtd, custoUnit) => ({ combo, qtd, custoUnit });
const corrigir = (delta, mais = {}) => ({ tipo: "correcao", data: "2026-12-11", combo: FLA_G, delta, ...mais });

test("a compra soma o frete ao custo", () => {
  const e = registrar(estadoVazio(), compra([item(FLA_G, 10, 7000)], { frete: 5000 }));
  assert.deepEqual(no(estoque(e), FLA_G), { qtd: 10, valor: 75000, jaTeve: true });
});

test("o frete que não divide certo não perde centavo", () => {
  const e = registrar(estadoVazio(), compra([item(FLA_G, 1, 7000), item(FLA_M, 2, 7000)], { frete: 100 }));
  const g = no(estoque(e), FLA_G).valor, m = no(estoque(e), FLA_M).valor;
  assert.equal(g + m, 21100);
  assert.ok(Math.abs(g - m / 2) <= 1);
});

test("registrar não altera o estado recebido e dá ids diferentes", () => {
  const vazio = estadoVazio();
  const um = registrar(vazio, compra([item(FLA_G, 1, 7000)]));
  const dois = registrar(um, compra([item(FLA_G, 1, 8000)]));
  assert.equal(vazio.registros.length, 0);
  assert.notEqual(dois.registros[0].id, dois.registros[1].id);
  assert.equal(no(estoque(dois), FLA_G).valor, 15000);
});

test("manga e versão contam separado", () => {
  const longa = { ...FLA_G, manga: "longa" }, fem = { ...FLA_G, versao: "feminina" };
  const e = registrar(estadoVazio(), compra([item(FLA_G, 1, 100), item(longa, 2, 100), item(fem, 3, 100)]));
  assert.deepEqual([FLA_G, longa, fem].map((c) => no(estoque(e), c).qtd), [1, 2, 3]);
});

test("a correção para menos sai pelo custo médio e a última unidade leva o resto", () => {
  let e = registrar(estadoVazio(), compra([item(FLA_G, 3, 3333)], { frete: 1 }));
  e = registrar(e, corrigir(-1));
  assert.deepEqual(no(estoque(e), FLA_G), { qtd: 2, valor: 6667, jaTeve: true });
  e = registrar(e, corrigir(-2));
  assert.deepEqual(no(estoque(e), FLA_G), { qtd: 0, valor: 0, jaTeve: true });
});

test("a correção para mais entra pelo custo médio, ou pede o custo", () => {
  assert.equal(no(estoque(registrar(comEstoque(2, 7000), corrigir(1))), FLA_G).valor, 21000);
  assert.throws(() => registrar(estadoVazio(), corrigir(1)), ErroConta);
  assert.equal(no(estoque(registrar(estadoVazio(), corrigir(1, { custoUnit: 6000 }))), FLA_G).valor, 6000);
});

test("recusa tirar mais do que há", () => {
  assert.throws(() => registrar(comEstoque(2), corrigir(-3)), ErroConta);
});

test("recusa quantidades, valores, datas e combinações inválidas", () => {
  for (const qtd of [0, -1, 1.5, NaN, "2"]) assert.throws(() => registrar(estadoVazio(), compra([item(FLA_G, qtd, 7000)])), ErroConta, String(qtd));
  for (const custo of [-1, 0.5, null]) assert.throws(() => registrar(estadoVazio(), compra([item(FLA_G, 1, custo)])), ErroConta, String(custo));
  assert.throws(() => registrar(estadoVazio(), compra([])), ErroConta);
  assert.throws(() => registrar(estadoVazio(), compra([item({ ...FLA_G, tam: "XG" }, 1, 7000)])), ErroConta);
  assert.throws(() => registrar(estadoVazio(), compra([item(FLA_G, 1, 7000)], { data: "" })), ErroConta);
  assert.throws(() => registrar(estadoVazio(), { ...corrigir(0) }), ErroConta);
  assert.throws(() => registrar(estadoVazio(), { tipo: "outro", data: "2026-12-10" }), ErroConta);
});

test("recusa pagar mais do que a compra custou", () => {
  assert.throws(() => registrar(estadoVazio(), compra([item(FLA_G, 1, 7000)], { frete: 500, pagamentos: [{ data: "2026-12-10", valor: 7501 }] })), ErroConta);
});

test("acabando mostra quem já teve e está no limite", () => {
  let e = comEstoque(1);
  e = registrar(e, compra([item(FLA_M, 2, 7000)]));
  assert.deepEqual(acabando(e), [chave(FLA_G)]);
  e = registrar(e, corrigir(-1));
  assert.deepEqual(acabando(e), [chave(FLA_G)]);
  assert.deepEqual(acabando({ ...e, ajustes: { ...e.ajustes, limiteAcabando: 2 } }).sort(), [chave(FLA_G), chave(FLA_M)].sort());
  assert.deepEqual(acabando(estadoVazio()), []);
});
