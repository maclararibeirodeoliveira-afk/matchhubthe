// Navegador e servidor locais, usados pelos testes de telas e do catálogo.
import { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

export const RAIZ = new URL("../../", import.meta.url);
const TIPOS = { html: "text/html", js: "text/javascript", css: "text/css", jpg: "image/jpeg", png: "image/png", webmanifest: "application/manifest+json" };
let servidor, navegador;
export let base;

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
export async function aparelho(t, { errosEsperados, ...opcoes } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", ...opcoes });
  const erros = [];
  contexto.on("page", (p) => {
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => { if (!errosEsperados?.test(String(e))) erros.push(String(e)); });
    p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g/.test(m.location().url) && !errosEsperados?.test(m.text())) erros.push(m.text()); });
  });
  // Relógio parado em 29/12/2026, para os testes não dependerem do dia em que rodam.
  await contexto.clock.setFixedTime(new Date(2026, 11, 29, 12));
  await contexto.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  t.after(async () => { await contexto.close(); assert.deepEqual(erros, []); });
  return contexto;
}
