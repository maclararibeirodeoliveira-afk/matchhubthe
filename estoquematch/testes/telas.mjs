// Testes das telas no Edge. Uso (com playwright-core instalado em outra pasta):
//   PLAYWRIGHT=C:/caminho/node_modules/playwright-core/index.mjs node --test estoquematch/testes/telas.mjs
import { after, before, describe, test as umTeste } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = new URL("../../", import.meta.url);
const TIPOS = { html: "text/html", js: "text/javascript", css: "text/css", jpg: "image/jpeg", png: "image/png", webmanifest: "application/manifest+json" };
let servidor, navegador, base;

before(async () => {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT));
  servidor = createServer(async (req, res) => {
    let caminho = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1);
    if (caminho.endsWith("/")) caminho += "index.html";
    try {
      const corpo = await readFile(fileURLToPath(new URL(encodeURI(caminho), RAIZ)));
      res.writeHead(200, { "content-type": TIPOS[caminho.split(".").pop()] ?? "text/plain" }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${servidor.address().port}/estoquematch/`;
  navegador = await chromium.launch({ channel: "msedge" });
});
after(async () => { await navegador?.close(); servidor?.close(); });

/** Abre um aparelho novo, sem dados. Falha se a página der erro no console. */
async function aparelho(t, opcoes = {}) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", ...opcoes });
  const erros = [];
  contexto.on("page", (p) => {
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => erros.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g/.test(m.location().url)) erros.push(m.text()); });
  });
  await contexto.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  t.after(async () => { await contexto.close(); assert.deepEqual(erros, []); });
  return contexto;
}

const FLA = { camisa: "flamengo-26-27", tam: "G", manga: "curta", versao: "masculina" };
const inicial = (qtd, combo = FLA, custoUnit = 7500) => ({ tipo: "inicial", data: "2026-12-01", itens: [{ combo, qtd, custoUnit }] });
const encomenda = { tipo: "encomenda", data: "2026-12-20", combo: FLA, preco: 13900, embalagem: 300, entregaPaga: 0, entregaCobrada: 0, taxaCartao: 0, custo: 7500, pagamentos: [{ data: "2026-12-20", valor: 4000 }] };

/** Abre o painel, com registros já guardados se for o caso. */
async function painel(t, { registros = [], mais = {}, opcoes } = {}) {
  const contexto = await aparelho(t, opcoes);
  const p = await contexto.newPage();
  if (registros.length || Object.keys(mais).length) {
    await p.goto(base + "fotos/flamengo-26-27-1.jpg");
    await p.evaluate(async ([registros, mais]) => {
      const { registrar, estadoVazio } = await import("/estoquematch/js/contas.js");
      const { salvar } = await import("/estoquematch/js/guardar.js");
      await salvar({ ...registros.reduce(registrar, estadoVazio()), ...mais });
    }, [registros, mais]);
  }
  await p.goto(base);
  await p.locator("main[data-pronto]").waitFor();
  return p;
}
const guardado = (p) => p.evaluate(async () => (await import("/estoquematch/js/guardar.js")).carregar());
const topo = (p) => p.locator(".resumo").innerText().then((x) => x.replace(/\s+/g, " "));
const cartoes = (p) => p.locator(".camisa:visible");
const semRolagemLateral = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "rolagem lateral");

// Cada teste usa um aparelho separado, então podem rodar juntos.
const fila = [];
const test = (nome, fn) => fila.push([nome, fn]);

test("guardar: recarregar mantém os dados e a aba atrasada não apaga nada", async (t) => {
  const contexto = await aparelho(t);
  const [a, b] = [await contexto.newPage(), await contexto.newPage()];
  const mod = (p, fn) => p.evaluate(fn);
  for (const p of [a, b]) await p.goto(base + "fotos/flamengo-26-27-1.jpg");
  const ler = async () => (await import("/estoquematch/js/guardar.js")).carregar();
  assert.equal((await mod(a, ler)).revisao, 0);
  await mod(a, async () => {
    const g = await import("/estoquematch/js/guardar.js");
    const salvo = await g.salvar({ ...(await g.carregar()), precos: { a: 1 } });
    if (salvo.revisao !== 1) throw new Error("revisão");
  });
  const nome = await mod(b, async () => {
    const g = await import("/estoquematch/js/guardar.js");
    const { estadoVazio } = await import("/estoquematch/js/contas.js");
    try { await g.salvar({ ...estadoVazio(), precos: { b: 2 } }); return "salvou"; } catch (e) { return e instanceof g.ErroConflito ? "conflito" : String(e); }
  });
  assert.equal(nome, "conflito");
  await b.reload();
  const depois = await mod(b, ler);
  assert.deepEqual([depois.revisao, depois.precos], [1, { a: 1 }]);
});

test("estoque: mostra todas as camisas quando não há estoque, sem rolagem lateral", async (t) => {
  const p = await painel(t);
  assert.equal(await cartoes(p).count(), 132);
  assert.match(await topo(p), /Em estoque 0.*Acabando 0.*A pagar R\$ 0,00/i);
  assert.equal(await p.getByRole("button", { name: "Todas", exact: true }).first().getAttribute("aria-pressed"), "true");
  assert.equal(await p.locator('meta[name="robots"]').getAttribute("content"), "noindex");
  await semRolagemLateral(p);
  await p.setViewportSize({ width: 1280, height: 800 });
  await semRolagemLateral(p);
});

test("estoque: busca sem acento, categoria e filtros", async (t) => {
  const fem = { ...FLA, camisa: "sao-paulo", versao: "feminina" };
  const p = await painel(t, { registros: [inicial(5), inicial(1, fem), encomenda] });
  assert.match(await topo(p), /Em estoque 6.*Acabando 1.*A pagar R\$ 35,00/i);
  assert.equal(await cartoes(p).count(), 2);
  await p.getByRole("button", { name: "Acabando", exact: true }).click();
  assert.deepEqual(await p.locator(".camisa:visible h2").allInnerTexts(), ["SÃO PAULO"]);
  await p.getByRole("button", { name: "Todas", exact: true }).first().click();
  await p.getByRole("searchbox").fill("sao paulo preta");
  assert.deepEqual((await p.locator(".camisa:visible h2").allInnerTexts()).sort(), ["SÃO PAULO PRETA", "SÃO PAULO PRETA E CREME"]);
  await p.getByRole("searchbox").fill("");
  await p.getByRole("button", { name: "NFL", exact: true }).click();
  assert.equal(await cartoes(p).count(), 7);
  await p.getByRole("searchbox").fill("zzz");
  await p.getByText("Nenhuma camisa encontrada").waitFor();
});

test("estoque: o cartão soma por tamanho e o detalhe separa manga e versão", async (t) => {
  const p = await painel(t, { registros: [inicial(2), inicial(1, { ...FLA, manga: "longa" })] });
  const cartao = p.locator(".camisa", { hasText: "FLAMENGO 26/27" });
  assert.deepEqual(await cartao.locator(".tamanhos li").allInnerTexts().then((l) => l.map((x) => x.replace(/\s+/g, " "))), ["P 0", "M 0", "G 3", "GG 0"]);
  await cartao.getByRole("button", { name: /Ver FLAMENGO/ }).click();
  const janela = p.getByRole("dialog");
  assert.equal(await janela.locator(".fotos img").count(), 2);
  assert.match(await janela.innerText(), /G · manga curta · masculina[\s\S]*2[\s\S]*G · manga longa · masculina[\s\S]*1/);
  assert.match(await janela.innerText(), /Estoque inicial/);
  await janela.getByRole("button", { name: "Fechar" }).click();
  assert.equal(await p.getByRole("dialog").count(), 0);
});

test("estoque: nome com sinais de HTML aparece como texto", async (t) => {
  const nome = `<b>A&"'</b><img src=x onerror=alert(1)>`;
  const p = await painel(t, { mais: { camisasExtras: [{ id: "nova-1", nome, preco: 100, foto: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==" }] } });
  assert.equal(await p.locator(".camisa h2", { hasText: nome }).count(), 1);
});

test("estoque: camisa que saiu do catálogo não quebra o painel", async (t) => {
  const p = await painel(t, { registros: [inicial(2, { ...FLA, camisa: "camisa-antiga" })] });
  assert.match(await topo(p), /Em estoque 2/i);
  assert.deepEqual(await p.locator(".camisa:visible h2").allInnerTexts(), ["CAMISA ANTIGA"]);
});

test("se não conseguir salvar, avisa e não muda nada", async (t) => {
  const p = await painel(t, { registros: [inicial(2)] });
  const certo = await p.evaluate(async () => {
    const { app } = await import("/estoquematch/js/app.js");
    const { registrar } = await import("/estoquematch/js/contas.js");
    IDBObjectStore.prototype.put = () => { throw new DOMException("cheio", "QuotaExceededError"); };
    return app.aplicar((e) => registrar(e, { ...e.registros[0] }));
  });
  assert.equal(certo, false);
  assert.match(await p.getByRole("alert").innerText(), /Não consegui salvar/);
  assert.match(await topo(p), /Em estoque 2/i);
});

test("com dados mudados em outra aba, atualiza e avisa", async (t) => {
  const p = await painel(t, { registros: [inicial(2)] });
  const outra = await p.context().newPage();
  await outra.goto(base);
  await outra.locator("main[data-pronto]").waitFor();
  const repetir = (pagina) => pagina.evaluate(async () => {
    const { app } = await import("/estoquematch/js/app.js");
    const { registrar } = await import("/estoquematch/js/contas.js");
    return app.aplicar((e) => registrar(e, { ...e.registros[0] }));
  });
  assert.equal(await repetir(p), true);
  assert.equal(await repetir(outra), false);
  assert.match(await outra.getByRole("alert").innerText(), /outra aba/);
  assert.match(await topo(outra), /Em estoque 4/i);
  assert.equal((await guardado(p)).registros.length, 2);
});

test("no iPhone, orienta a criar o ícone antes do primeiro registro", async (t) => {
  const opcoes = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1" };
  const p = await painel(t, { opcoes });
  await p.getByText("Adicionar à Tela de Início").waitFor();
  const comum = await painel(t);
  assert.equal(await comum.getByText("Adicionar à Tela de Início").count(), 0);
});

describe("telas", { concurrency: 4 }, () => { for (const [nome, fn] of fila) umTeste(nome, fn); });
