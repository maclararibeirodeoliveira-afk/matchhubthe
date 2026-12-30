// O catálogo dos clientes com as camisas enviadas pelo painel. Uso igual ao de telas.mjs.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { aparelho, base } from "./navegador.mjs";

const nome = `CEARÁ <b>RETRÔ</b> "26"`;
const NOVAS = [
  { id: "nova-1", nome, preco: 14990, categoria: "Brasileiros", fotos: [{ rotulo: "Frente", src: "nv/vasco-retro.jpg" }, { rotulo: "Costas", src: "nv/vasco-kappa.jpg" }] },
  { id: "nova-2", nome: "AL NASSR", preco: 13900, categoria: "Outros", fotos: [{ rotulo: "Frente", src: "nv/vasco-dourada.jpg" }] },
];

async function catalogo(t, novas) {
  const contexto = await aparelho(t, { errosEsperados: /404|SyntaxError/ });
  const p = await contexto.newPage();
  await p.route("**/catalogo/novas.js", (r) => (novas === null ? r.fulfill({ status: 404 }) : r.fulfill({ contentType: "text/javascript", body: novas })));
  await p.goto(new URL("../catalogo/", base).href, { waitUntil: "domcontentloaded" });
  return p;
}
const lista = (camisas) => `window.CAMISAS_NOVAS = ${JSON.stringify(camisas)};\n`;
const visiveis = (p) => p.locator("main .product:visible");

describe("catálogo", { concurrency: 3 }, () => {
  test("sem camisas novas, com a lista faltando ou estragada, mostra as 131 de sempre", async (t) => {
    for (const novas of [lista([]), null, "window.CAMISAS_NOVAS = {", "window.CAMISAS_NOVAS = [null, {}];"]) {
      const p = await catalogo(t, novas);
      assert.equal(await p.locator("main .product").count(), 131);
    }
  });

  test("a camisa nova vem no topo e funciona como as outras", async (t) => {
    const p = await catalogo(t, lista(NOVAS));
    assert.equal(await p.locator("main .product").count(), 133);
    const c = p.locator("main .product").first();
    assert.equal(await c.locator("h3").textContent(), nome);
    assert.equal(await c.locator(".price strong").textContent(), "149,90");
    assert.equal(await c.locator(".price").isVisible(), false);
    assert.match(await p.locator(".count").textContent(), /^133 /);
    await c.getByRole("button", { name: "Ver costas" }).click();
    assert.match(await c.locator(".foto").getAttribute("src"), /vasco-kappa/);
    await c.getByRole("button", { name: "Tamanho GG" }).click();
    await c.getByRole("switch", { name: "Manga longa" }).click();
    const texto = new URL(await c.locator(".cta").getAttribute("href")).searchParams.get("text");
    assert.equal(texto, `Olá! Vim pelo site e quero a camisa ${nome}, tamanho GG, manga longa`);
    await c.locator(".fav-btn").click();
    assert.match(await p.locator("#fav-ver").textContent(), /1/);
  });

  test("a camisa nova aparece na busca e na categoria escolhida", async (t) => {
    const p = await catalogo(t, lista(NOVAS));
    await p.getByRole("button", { name: "Brasileiros", exact: true }).click();
    assert.ok((await visiveis(p).locator("h3").allTextContents()).includes(nome));
    assert.ok(!(await visiveis(p).locator("h3").allTextContents()).includes("AL NASSR"));
    await p.getByRole("button", { name: "Todas", exact: true }).click();
    await p.locator("#busca").fill("ceara");
    assert.equal(await visiveis(p).count(), 1);
  });
});
