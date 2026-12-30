import test from "node:test";
import assert from "node:assert/strict";
import { aPagar, desfazer, desfazerPagamento, ErroConta, estadoVazio, estoque, lucroDe, pagar, registrar } from "../js/contas.js";
import { FLA_G, FLA_M, comEstoque, compra, devolucao, encomenda, no, ultimo, venda } from "./ajuda.js";

const com = (estado, ...registros) => registros.reduce(registrar, estado);

test("a venda baixa 1 e guarda o custo do momento", () => {
  const e = com(comEstoque(10), venda());
  assert.equal(ultimo(e).custo, 7500);
  assert.deepEqual(no(estoque(e), FLA_G), { qtd: 9, valor: 67500, jaTeve: true });
});

test("o lucro da venda desconta custo, embalagem, entrega e taxa", () => {
  const lucro = (mais) => lucroDe(ultimo(com(comEstoque(1), venda(mais))));
  assert.equal(lucro({}), 6100);
  assert.equal(lucro({ entregaPaga: 1000, entregaCobrada: 1000 }), 6100);
  assert.equal(lucro({ entregaPaga: 1000 }), 5100);
  assert.equal(lucro({ taxaCartao: 500 }), 5600);
});

test("não vende sem estoque dessa combinação", () => {
  assert.throws(() => com(estadoVazio(), venda()), ErroConta);
  assert.throws(() => com(comEstoque(1), venda({ combo: FLA_M })), ErroConta);
  assert.throws(() => com(comEstoque(1), venda(), venda()), ErroConta);
});

test("recusa venda com valor faltando ou negativo", () => {
  for (const campo of ["preco", "embalagem", "entregaPaga", "entregaCobrada", "taxaCartao"])
    for (const v of [null, -1]) assert.throws(() => com(comEstoque(1), venda({ [campo]: v })), ErroConta, campo);
});

test("compra nova e mudança de ajustes não alteram venda antiga", () => {
  let e = com(comEstoque(2), venda());
  e = { ...e, ajustes: { ...e.ajustes, embalagem: 900 }, precos: { "flamengo-26-27": 100 } };
  e = com(e, compra([{ combo: FLA_G, qtd: 5, custoUnit: 9900 }]));
  assert.equal(lucroDe(e.registros[1]), 6100);
});

test("a encomenda lucra pelo custo total e não mexe no estoque", () => {
  const e = com(comEstoque(3), encomenda());
  assert.equal(lucroDe(ultimo(e)), 6100);
  assert.deepEqual(aPagar(e), [{ id: ultimo(e).id, falta: 3500 }]);
  assert.equal(no(estoque(e), FLA_G).qtd, 3);
});

test("pagar diminui a dívida, em partes, sem mudar o lucro", () => {
  let e = com(estadoVazio(), encomenda());
  const id = ultimo(e).id;
  e = pagar(e, id, 1500, "2026-12-22");
  assert.deepEqual(aPagar(e), [{ id, falta: 2000 }]);
  e = pagar(e, id, 2000, "2026-12-23");
  assert.deepEqual(aPagar(e), []);
  assert.equal(lucroDe(ultimo(e)), 6100);
  assert.throws(() => pagar(e, id, 1, "2026-12-24"), ErroConta);
});

test("pagar recusa valor acima da dívida, zero e registro que não tem dívida", () => {
  const e = com(comEstoque(1), encomenda());
  assert.throws(() => pagar(e, ultimo(e).id, 3501, "2026-12-22"), ErroConta);
  assert.throws(() => pagar(e, ultimo(e).id, 0, "2026-12-22"), ErroConta);
  assert.throws(() => pagar(e, e.registros[0].id, 100, "2026-12-22"), ErroConta);
});

test("a compra com pagamento parcial também fica a pagar, com o frete", () => {
  const e = com(estadoVazio(), compra([{ combo: FLA_G, qtd: 10, custoUnit: 7000 }], { frete: 5000, pagamentos: [{ data: "2026-12-10", valor: 40000 }] }));
  assert.deepEqual(aPagar(e), [{ id: ultimo(e).id, falta: 35000 }]);
});

test("a devolução que voltou entra no estoque pelo custo que tinha, até na encomenda", () => {
  let e = com(comEstoque(1), venda());
  e = com(e, devolucao(ultimo(e).id));
  assert.deepEqual(no(estoque(e), FLA_G), { qtd: 1, valor: 7500, jaTeve: true });
  let f = com(estadoVazio(), encomenda({ custo: 8000 }));
  f = com(f, devolucao(ultimo(f).id));
  assert.deepEqual(no(estoque(f), FLA_G), { qtd: 1, valor: 8000, jaTeve: true });
});

test("a devolução que não voltou não mexe no estoque", () => {
  let e = com(comEstoque(1), venda());
  e = com(e, devolucao(ultimo(e).id, { voltou: false }));
  assert.equal(no(estoque(e), FLA_G).qtd, 0);
});

test("não devolve duas vezes nem o que não é venda", () => {
  let e = com(comEstoque(1), venda());
  const id = ultimo(e).id;
  e = com(e, devolucao(id));
  assert.throws(() => com(e, devolucao(id)), ErroConta);
  assert.throws(() => com(e, devolucao(e.registros[0].id)), ErroConta);
  assert.throws(() => com(e, devolucao("r99")), ErroConta);
});

test("desfazer a venda devolve quantidade e valor", () => {
  const antes = comEstoque(3, 3333);
  const e = com(antes, venda());
  assert.deepEqual(desfazer(e, ultimo(e).id), antes);
});

test("desfazer uma venda devolvida exige desfazer a devolução antes", () => {
  let e = com(comEstoque(1), venda());
  const idVenda = ultimo(e).id;
  e = com(e, devolucao(idVenda));
  assert.throws(() => desfazer(e, idVenda), ErroConta);
  e = desfazer(e, ultimo(e).id);
  assert.equal(desfazer(e, idVenda).registros.length, 1);
});

test("não desfaz entrada cuja combinação já teve saída depois", () => {
  const c = compra([{ combo: FLA_G, qtd: 5, custoUnit: 7000 }, { combo: FLA_M, qtd: 1, custoUnit: 7000 }]);
  let e = com(estadoVazio(), c);
  assert.equal(desfazer(e, "r1").registros.length, 0);
  assert.throws(() => desfazer(com(e, venda()), "r1"), ErroConta);
  assert.throws(() => desfazer(com(comEstoque(1), { tipo: "correcao", data: "2026-12-11", combo: FLA_G, delta: 1 }, venda()), "r2"), ErroConta);
  e = com(comEstoque(1), venda());
  e = com(e, devolucao("r2"), venda());
  assert.throws(() => desfazer(e, "r3"), ErroConta);
  assert.throws(() => desfazer(e, "r99"), ErroConta);
});

test("desfazer um pagamento traz a dívida de volta, mesmo com a camisa já vendida", () => {
  let e = com(estadoVazio(), compra([{ combo: FLA_G, qtd: 5, custoUnit: 7000 }]), venda());
  e = pagar(e, "r1", 10000, "2026-12-21");
  e = pagar(e, "r1", 25000, "2026-12-22");
  const antes = estoque(e);
  e = desfazerPagamento(e, "r1", 1);
  assert.deepEqual(aPagar(e), [{ id: "r1", falta: 25000 }]);
  assert.deepEqual(e.registros[0].pagamentos, [{ data: "2026-12-21", valor: 10000 }]);
  assert.deepEqual(estoque(e), antes);
  assert.throws(() => desfazerPagamento(e, "r1", 1), ErroConta);
  assert.throws(() => desfazerPagamento(e, "r2", 0), ErroConta);
});
