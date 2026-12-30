// Testes das telas no Edge. Uso (com playwright-core instalado em outra pasta):
//   PLAYWRIGHT=C:/caminho/node_modules/playwright-core/index.mjs node --test estoquematch/testes/telas.mjs
import test, { after, before } from "node:test";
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
