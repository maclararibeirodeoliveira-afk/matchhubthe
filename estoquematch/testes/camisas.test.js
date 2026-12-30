import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { CAMISAS } from "../js/camisas.js";

const raiz = new URL("../", import.meta.url);
const porId = (id) => CAMISAS.find((c) => c.id === id);

test("traz as 131 camisas do catálogo, com o Chelsea 26/27 separado em preta e azul", () => {
  assert.equal(CAMISAS.length, 132);
  assert.equal(new Set(CAMISAS.map((c) => c.id)).size, 132);
  assert.equal(porId("chelsea-26-27-preta").nome, "CHELSEA 26/27 PRETA");
  assert.equal(porId("chelsea-26-27-azul").nome, "CHELSEA 26/27 AZUL");
  assert.equal(porId("chelsea-26-27"), undefined);
});

test("mantém os preços do catálogo", () => {
  assert.equal(CAMISAS.filter((c) => c.preco === 13900).length, 109);
  assert.equal(CAMISAS.filter((c) => c.preco === 15990).length, 23);
});

test("usa só as categorias do catálogo", () => {
  const validas = ["Brasileiros", "Europeus", "Seleções", "NBA", "NFL", "F1", "Outros"];
  for (const c of CAMISAS) assert.ok(validas.includes(c.categoria), `${c.nome}: ${c.categoria}`);
  assert.equal(porId("flamengo-26-27").categoria, "Brasileiros");
  assert.equal(porId("brasil-wc26").categoria, "Seleções");
  assert.equal(porId("nba-bulls").categoria, "NBA");
});

test("toda camisa tem foto e toda foto é um JPEG que existe", () => {
  for (const c of CAMISAS) {
    assert.ok(c.fotos.length >= 1, c.nome);
    for (const f of c.fotos) {
      assert.ok(!f.src.startsWith("data:"), c.nome);
      const arquivo = new URL(f.src, raiz);
      assert.ok(existsSync(arquivo), `${c.nome}: ${f.src}`);
      assert.deepEqual([...readFileSync(arquivo).subarray(0, 2)], [0xff, 0xd8], f.src);
    }
  }
});

test("guarda costas, manga longa e feminina", () => {
  const rotulos = (id) => porId(id).fotos.map((f) => f.rotulo);
  assert.deepEqual(rotulos("flamengo-26-27"), ["Frente", "Costas"]);
  assert.ok(rotulos("arsenal-26-27").includes("Manga longa"));
  assert.ok(rotulos("chelsea-26-27-preta").includes("Feminina"));
  assert.ok(!rotulos("chelsea-26-27-azul").includes("Feminina"));
});

test("não sobra foto extraída sem uso", () => {
  const usadas = new Set(CAMISAS.flatMap((c) => c.fotos.map((f) => f.src)));
  for (const n of readdirSync(new URL("fotos/", raiz))) assert.ok(usadas.has(`fotos/${n}`), n);
});
