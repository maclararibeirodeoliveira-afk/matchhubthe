import test from "node:test";
import assert from "node:assert/strict";
import { lerReais, reais, hoje } from "../js/formato.js";

test("entende os jeitos comuns de digitar um valor", () => {
  const casos = { "139": 13900, "139,9": 13990, "139,90": 13990, "139.90": 13990, "1.390": 139000, "1.390,50": 139050, " R$ 139,00 ": 13900, "0": 0, "0,05": 5 };
  for (const [texto, centavos] of Object.entries(casos)) assert.equal(lerReais(texto), centavos, texto);
});

test("recusa o que não é um valor, sem virar zero", () => {
  for (const texto of ["", " ", "abc", "-5", "1,2,3", "139,999", "12.34.56", "1e3", "13 9"]) assert.equal(lerReais(texto), null, texto);
});

test("mostra centavos em reais", () => {
  assert.equal(reais(13900), "R$ 139,00");
  assert.equal(reais(139050), "R$ 1.390,50");
  assert.equal(reais(-505), "-R$ 5,05");
  assert.equal(reais(0), "R$ 0,00");
});

test("hoje usa a data do aparelho, mesmo tarde da noite", () => {
  assert.equal(hoje(new Date(2026, 11, 29, 22, 0)), "2026-12-29");
  assert.equal(hoje(new Date(2027, 0, 5, 0, 1)), "2027-01-05");
});
