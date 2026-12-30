import test from "node:test";
import assert from "node:assert/strict";
import { registrar } from "../js/contas.js";
import { gerarCopia, lerCopia, marcarCopia, precisaCopia } from "../js/copia.js";
import { FLA_G, comEstoque, compra, devolucao, encomenda, venda } from "./ajuda.js";

const com = (estado, ...registros) => registros.reduce(registrar, estado);
const cheio = () => ({
  ...com(comEstoque(3), venda(), compra([{ combo: FLA_G, qtd: 2, custoUnit: 8000 }]), encomenda(), devolucao("r2"), { tipo: "gasto", data: "2026-12-15", descricao: "Anúncio", valor: 100 }),
  revisao: 7,
  ajustes: { embalagem: 300, limiteAcabando: 2, ultimaCopia: null },
  camisasExtras: [{ id: "x1", nome: 'Nova <b>"&', preco: 12000, foto: "data:image/jpeg;base64,AAAA" }, { id: "nova-ab12", nome: "Ceará", preco: 14990, categoria: "Brasileiros", foto: "data:image/jpeg;base64,AAAA", costas: "data:image/jpeg;base64,BBBB", noSite: true }],
  precos: { "flamengo-26-27": 14900 },
});
const mexer = (fn) => { const c = JSON.parse(gerarCopia(cheio())); fn(c, c.estado); return JSON.stringify(c); };

test("a cópia volta idêntica, com fotos adicionadas", () => {
  const e = cheio();
  const { estado, resumo } = lerCopia(gerarCopia(e, new Date(2026, 11, 29, 22)));
  assert.deepEqual(estado, e);
  assert.deepEqual(resumo, { data: "2026-12-29", registros: 6, camisasExtras: 2 });
});

test("recusa arquivo que não é cópia ou é de outra versão", () => {
  for (const texto of ["", "{", "null", "[]", "{}", '{"app":"outro"}']) assert.throws(() => lerCopia(texto), /cópia/i, texto);
  assert.throws(() => lerCopia(mexer((c, e) => { e.versao = 2; })), /versão/i);
});

test("recusa cópia com dados estragados", () => {
  const estragos = {
    "registro sem data": (c, e) => { delete e.registros[1].data; },
    "tipo desconhecido": (c, e) => { e.registros[0].tipo = "x"; },
    "custo faltando": (c, e) => { delete e.registros[1].custo; },
    "valor de item faltando": (c, e) => { delete e.registros[0].itens[0].valor; },
    "id repetido": (c, e) => { e.registros[1].id = "r1"; },
    "id inválido": (c, e) => { e.registros[1].id = 5; },
    "estoque negativo": (c, e) => { e.registros.shift(); },
    "ajuste inválido": (c, e) => { e.ajustes.embalagem = "3"; },
    "sem ajustes": (c, e) => { delete e.ajustes; },
    "preço inválido": (c, e) => { e.precos["flamengo-26-27"] = -1; },
    "foto que não é foto": (c, e) => { e.camisasExtras[0].foto = "https://exemplo.com/a.jpg"; },
    "costas que não são foto": (c, e) => { e.camisasExtras[1].costas = "javascript:1"; },
    "categoria inválida": (c, e) => { e.camisasExtras[1].categoria = 3; },
    "id com separador": (c, e) => { e.camisasExtras[1].id = "a|b"; },
    "camisa extra sem nome": (c, e) => { e.camisasExtras[0].nome = " "; },
    "registros não é lista": (c, e) => { e.registros = {}; },
    "registro nulo": (c, e) => { e.registros[0] = null; },
  };
  for (const [nome, fn] of Object.entries(estragos)) assert.throws(() => lerCopia(mexer(fn)), /cópia/i, nome);
});

test("aceita a cópia feita depois de desfazer uma venda antiga", () => {
  let e = com(comEstoque(2), venda(), compra([{ combo: FLA_G, qtd: 1, custoUnit: 9001 }]), venda());
  e = { ...e, registros: e.registros.filter((r) => r.id !== "r2") };
  assert.deepEqual(lerCopia(gerarCopia(e)).estado, e);
});

test("lembra da cópia só depois de 7 dias e se algo mudou", () => {
  const dia = (d) => new Date(2026, 11, d, 12);
  const e = { ...comEstoque(1), revisao: 1 };
  assert.equal(precisaCopia({ ...e, registros: [] }, dia(30)), false);
  assert.equal(precisaCopia(e, dia(5)), false);
  assert.equal(precisaCopia(e, dia(9)), true);
  const copiado = { ...marcarCopia(e, dia(9)), revisao: 2 };
  assert.equal(precisaCopia(copiado, dia(30)), false);
  assert.equal(precisaCopia({ ...copiado, revisao: 3 }, dia(15)), false);
  assert.equal(precisaCopia({ ...copiado, revisao: 3 }, dia(17)), true);
});
