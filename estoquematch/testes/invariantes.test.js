import test from "node:test";
import assert from "node:assert/strict";
import { desfazer, ErroConta, estadoVazio, estoque, lucroPorCamisa, registrar, resumoMes } from "../js/contas.js";
import { gerarCopia, lerCopia } from "../js/copia.js";
import { FLA_G, FLA_M, compra, encomenda, venda } from "./ajuda.js";

/** Sorteio repetível, para uma falha poder ser reproduzida pela semente. */
function sorteio(semente) {
  let x = semente;
  return (n) => { x = (x * 48271) % 2147483647; return x % n; };
}

test("a correção para mais continua válida na cópia depois de desfazer a entrada anterior", () => {
  let e = registrar(estadoVazio(), { tipo: "inicial", data: "2026-12-01", itens: [{ combo: FLA_G, qtd: 5, custoUnit: 7000 }] });
  e = registrar(e, { tipo: "correcao", data: "2026-12-02", combo: FLA_G, delta: 1 });
  e = desfazer(e, "r1");
  assert.deepEqual(lerCopia(gerarCopia(e)).estado, e);
});

test("qualquer sequência de registros mantém estoque válido e cópia que volta", () => {
  for (let semente = 1; semente <= 150; semente++) {
    const n = sorteio(semente);
    let e = estadoVazio();
    for (let passo = 0; passo < 25; passo++) {
      const combo = n(2) ? FLA_G : FLA_M;
      const algum = e.registros[n(Math.max(1, e.registros.length))]?.id;
      const acoes = [
        () => registrar(e, compra([{ combo, qtd: 1 + n(4), custoUnit: n(9000) }], { frete: n(500) })),
        () => registrar(e, venda({ combo })),
        () => registrar(e, venda({ combo })),
        () => registrar(e, encomenda({ combo })),
        () => registrar(e, { tipo: "correcao", data: "2026-12-12", combo, delta: n(5) - 2, custoUnit: 5000 }),
        () => registrar(e, { tipo: "correcao", data: "2026-12-12", combo, delta: n(5) - 2 }),
        () => registrar(e, { tipo: "devolucao", data: "2026-12-28", vendaId: algum, voltou: !!n(2), devolveuEntrega: true }),
        () => desfazer(e, algum),
      ];
      try { e = acoes[n(acoes.length)](); } catch (erro) { if (!(erro instanceof ErroConta)) throw erro; }
      for (const s of estoque(e).values()) {
        assert.ok(s.qtd >= 0 && s.valor >= 0 && Number.isInteger(s.valor), `semente ${semente}`);
        if (s.qtd === 0) assert.equal(s.valor, 0, `semente ${semente}`);
      }
    }
    assert.deepEqual(lerCopia(gerarCopia(e)).estado, e, `semente ${semente}`);
    // O lucro do mês é a soma por camisa, menos o que não é de uma venda: perdas de estoque (aqui não há outros gastos).
    const perdasDeEstoque = e.registros.reduce((s, r) => s + (r.tipo === "correcao" && r.delta < 0 ? r.valor : 0), 0);
    const porCamisa = lucroPorCamisa(e, "2026-12").reduce((s, l) => s + l.lucro, 0);
    assert.equal(porCamisa - perdasDeEstoque, resumoMes(e, "2026-12").lucro, `semente ${semente}`);
  }
});
