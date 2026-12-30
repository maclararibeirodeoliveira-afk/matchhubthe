// Testes das telas no Edge. Uso (com playwright-core instalado em outra pasta):
//   PLAYWRIGHT=C:/caminho/node_modules/playwright-core/index.mjs node --test estoquematch/testes/telas.mjs
import { describe, test as umTeste } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { aparelho, base, RAIZ } from "./navegador.mjs";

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

const cartaoDe = (p, nome) => p.locator(".camisa").filter({ has: p.getByRole("button", { name: `Ver ${nome}`, exact: true }) });
const ajustes = { embalagem: 300, limiteAcabando: 1, ultimaCopia: null };
const campo = (onde, nome) => onde.getByLabel(nome, { exact: true });
const registros = async (p) => (await guardado(p)).registros;

test("chegou: duas camisas, frete e pagamento parcial", async (t) => {
  const p = await painel(t);
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Chegou" }).click();
  const j = p.getByRole("dialog");
  const primeira = j.getByRole("group", { name: "Camisa 1" });
  await campo(primeira, "G").fill("6");
  await campo(primeira, "GG").fill("2");
  await campo(primeira, "Custo de cada camisa").fill("70");
  await j.getByRole("button", { name: "+ Outra camisa" }).click();
  const segunda = j.getByRole("group", { name: "Camisa 2" });
  assert.equal(await campo(segunda, "Qual camisa").inputValue(), "");
  await campo(segunda, "Qual camisa").selectOption({ label: "BARCELONA ROXO" });
  await segunda.getByRole("button", { name: "Longa" }).click();
  await campo(segunda, "M").fill("2");
  assert.equal(await campo(segunda, "Custo de cada camisa").inputValue(), "70,00");
  await campo(j, "Frete do fornecedor").fill("50");
  assert.match(await j.innerText(), /R\$ 750,00/);
  await j.getByRole("button", { name: "Falta pagar" }).click();
  await campo(j, "Quanto já paguei").fill("400");
  await j.getByRole("button", { name: "Registrar chegada" }).click();
  await p.getByRole("status").filter({ hasText: "10 camisas" }).waitFor();
  assert.match(await topo(p), /Em estoque 10.*A pagar R\$ 350,00/i);
  const [r] = await registros(p);
  assert.deepEqual(r.itens.map((i) => [i.combo.camisa, i.combo.tam, i.combo.manga, i.qtd, i.valor]), [["flamengo-26-27", "G", "curta", 6, 45000], ["flamengo-26-27", "GG", "curta", 2, 15000], ["barcelona-roxo", "M", "longa", 2, 15000]]);
});

test("chegou: valor inválido mostra o erro no campo e não registra", async (t) => {
  const p = await painel(t);
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Chegou" }).click();
  const j = p.getByRole("dialog"), enviar = j.getByRole("button", { name: "Registrar chegada" });
  await enviar.click();
  await j.getByText("Coloque a quantidade de pelo menos um tamanho.").waitFor();
  await campo(j, "G").fill("2");
  await campo(j, "Custo de cada camisa").fill("setenta");
  await enviar.click();
  await j.getByText("Digite um valor, como 139,90.").waitFor();
  await campo(j, "Custo de cada camisa").fill("70");
  await campo(j, "G").fill("1,5");
  await enviar.click();
  await j.getByText("Use só números inteiros.").waitFor();
  assert.equal((await registros(p)).length, 0);
});

test("vendi: traz preço e embalagem, mostra o lucro antes e baixa 1", async (t) => {
  const p = await painel(t, { registros: [inicial(3)], mais: { ajustes } });
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  const j = p.getByRole("dialog");
  assert.equal(await campo(j, "Preço").inputValue(), "139,00");
  assert.equal(await campo(j, "Embalagem").inputValue(), "3,00");
  await j.getByText("Lucro: R$ 61,00").waitFor();
  await campo(j, "Preço").fill("129,9");
  await campo(j, "Paguei de entrega").fill("10");
  await campo(j, "Cobrei de entrega").fill("8");
  await j.getByText("Lucro: R$ 49,90").waitFor();
  await j.getByRole("button", { name: "Confirmar venda" }).click();
  await p.getByRole("status").filter({ hasText: "Lucro de R$ 49,90" }).waitFor();
  assert.match(await topo(p), /Em estoque 2/i);
  const r = (await registros(p))[1];
  assert.deepEqual([r.preco, r.custo, r.embalagem, r.entregaPaga, r.entregaCobrada, r.taxaCartao], [12990, 7500, 300, 1000, 800, 0]);
});

test("vendi: dois toques seguidos registram uma venda só", async (t) => {
  const p = await painel(t, { registros: [inicial(3)], mais: { ajustes } });
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  await p.getByRole("button", { name: "Confirmar venda" }).evaluate((b) => { b.click(); b.click(); setTimeout(() => b.click(), 0); });
  await p.getByRole("status").filter({ hasText: "Lucro de" }).waitFor();
  await p.waitForTimeout(300);
  assert.equal((await registros(p)).length, 2);
});

test("vendi: com mais de uma combinação, exige escolher", async (t) => {
  const p = await painel(t, { registros: [inicial(1), inicial(2, { ...FLA, versao: "feminina" }, 8000)], mais: { ajustes } });
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  const j = p.getByRole("dialog");
  await j.getByRole("button", { name: "Confirmar venda" }).click();
  await j.getByText("Escolha qual camisa você vendeu.").waitFor();
  await j.getByRole("button", { name: /feminina/ }).click();
  await j.getByText("Lucro: R$ 56,00").waitFor();
  await j.getByRole("button", { name: "Confirmar venda" }).click();
  await p.getByRole("status").filter({ hasText: "Lucro de" }).waitFor();
  assert.equal((await registros(p))[2].combo.versao, "feminina");
});

test("vendi: pede a embalagem na primeira venda e lembra dela", async (t) => {
  const p = await painel(t, { registros: [inicial(3)] });
  const vendi = cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" });
  await vendi.click();
  const j = p.getByRole("dialog");
  await j.getByRole("button", { name: "Confirmar venda" }).click();
  await j.getByText("Digite um valor, como 139,90.").waitFor();
  await campo(j, "Embalagem").fill("2,5");
  await j.getByRole("button", { name: "Confirmar venda" }).click();
  await p.getByRole("status").filter({ hasText: "Lucro de" }).waitFor();
  await vendi.click();
  assert.equal(await campo(j, "Embalagem").inputValue(), "2,50");
});

test("sem estoque, oferece a encomenda com o que paguei e o que falta", async (t) => {
  const p = await painel(t, { mais: { ajustes } });
  await cartaoDe(p, "BARCELONA ROXO").getByRole("button", { name: "Vendi" }).click();
  const j = p.getByRole("dialog");
  await j.getByText("não está no estoque").waitFor();
  await j.getByRole("button", { name: "Registrar encomenda" }).click();
  await j.getByRole("button", { name: "Confirmar encomenda" }).click();
  await j.getByText("Escolha o tamanho.").waitFor();
  await j.getByRole("button", { name: "M", exact: true }).click();
  await campo(j, "Já paguei ao fornecedor").fill("40");
  await campo(j, "Falta pagar ao fornecedor").fill("35");
  await j.getByText("Custo total: R$ 75,00").waitFor();
  await j.getByText("Lucro: R$ 61,00").waitFor();
  await j.getByRole("button", { name: "Confirmar encomenda" }).click();
  await p.getByRole("status").filter({ hasText: "Lucro de R$ 61,00" }).waitFor();
  assert.match(await topo(p), /Em estoque 0.*A pagar R\$ 35,00/i);
});

test("estoque inicial e correção pela tela da camisa", async (t) => {
  const p = await painel(t);
  const ver = () => cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: /^Ver/ }).click();
  const j = p.getByRole("dialog");
  await ver();
  await j.getByRole("button", { name: "Já tenho no estoque" }).click();
  await campo(j, "G").fill("3");
  await campo(j, "Custo de cada camisa").fill("75");
  await j.getByRole("button", { name: "Guardar estoque" }).click();
  await p.getByRole("status").filter({ hasText: "3 camisas" }).waitFor();
  assert.match(await topo(p), /Em estoque 3.*A pagar R\$ 0,00/i);
  await ver();
  await j.getByRole("button", { name: "Corrigir" }).click();
  await campo(j, "Quantas você tem de verdade").fill("2");
  await j.getByText("1 a menos, no valor de R$ 75,00, vai contar como perda.").waitFor();
  await j.getByRole("button", { name: "Corrigir quantidade" }).click();
  await p.getByRole("status").filter({ hasText: "corrigida" }).waitFor();
  assert.match(await topo(p), /Em estoque 2/i);
});

test("camisa nova com foto aparece depois de recarregar; o preço pode mudar", async (t) => {
  const p = await painel(t);
  await p.getByRole("button", { name: "+ Camisa nova" }).click();
  const j = p.getByRole("dialog");
  await campo(j, "Nome").fill("  Ceará retrô ");
  await campo(j, "Preço").fill("149,90");
  await j.getByRole("button", { name: "Adicionar camisa" }).click();
  await j.getByText("Escolha uma foto.").waitFor();
  await campo(j, "Foto da frente").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("isso não é foto") });
  await j.getByRole("button", { name: "Adicionar camisa" }).click();
  await j.getByText("Não consegui abrir essa foto.").waitFor();
  await campo(j, "Foto da frente").setInputFiles(fileURLToPath(new URL("estoquematch/fotos/flamengo-26-27-1.jpg", RAIZ)));
  await j.getByRole("button", { name: "Adicionar camisa" }).click();
  await p.getByRole("status").filter({ hasText: "adicionada" }).waitFor();
  await p.reload();
  const nova = cartaoDe(p, "CEARÁ RETRÔ");
  assert.match(await nova.innerText(), /R\$ 149,90/);
  const tamanho = await nova.locator("img").evaluate(async (i) => { i.loading = "eager"; await i.decode(); return [i.naturalWidth, i.naturalHeight, i.src.slice(0, 22)]; });
  assert.ok(Math.max(tamanho[0], tamanho[1]) <= 800 && tamanho[2] === "data:image/jpeg;base64");
  await nova.getByRole("button", { name: /^Ver/ }).click();
  assert.equal(await j.getByRole("button", { name: "Mudar preço" }).count(), 0);
  await j.getByRole("button", { name: "Editar" }).click();
  await campo(j, "Nome").fill("Ceará 2026");
  await campo(j, "Preço").fill("99");
  await campo(j, "Categoria").selectOption("Brasileiros");
  await j.getByRole("button", { name: "Guardar" }).click();
  await p.getByRole("status").filter({ hasText: "guardada" }).waitFor();
  assert.match(await cartaoDe(p, "CEARÁ 2026").innerText(), /R\$ 99,00/);
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: /^Ver/ }).click();
  await j.getByRole("button", { name: "Mudar preço" }).click();
  await campo(j, "Preço").fill("120");
  await j.getByRole("button", { name: "Guardar preço" }).click();
  await p.getByRole("status").filter({ hasText: "Preço" }).waitFor();
  assert.match(await cartaoDe(p, "FLAMENGO 26/27").innerText(), /R\$ 120,00/);
});

const vendaDe = (data, mais = {}) => ({ tipo: "venda", data, combo: FLA, preco: 13900, embalagem: 300, entregaPaga: 0, entregaCobrada: 0, taxaCartao: 0, ...mais });
const aba = (p, nome) => p.getByRole("navigation", { name: "Telas" }).getByRole("button", { name: nome }).click();
const status = (p, texto) => p.getByRole("status").filter({ hasText: texto }).waitFor();
const reais = (texto) => Math.round(Number(texto.replace(/[^\d,-]/g, "").replace(",", ".")) * 100);

test("vendas: lista por mês, e desfazer pede confirmação e devolve ao estoque", async (t) => {
  const p = await painel(t, { registros: [inicial(5), vendaDe("2026-11-20"), vendaDe("2026-12-20"), encomenda] });
  await aba(p, "Vendas");
  await p.getByRole("heading", { name: "dezembro de 2026" }).waitFor();
  assert.equal(await p.locator(".registro").count(), 2);
  assert.ok(await p.getByRole("button", { name: "Próximo mês" }).isDisabled());
  await p.getByRole("button", { name: "Mês anterior" }).click();
  await p.getByRole("heading", { name: "novembro de 2026" }).waitFor();
  assert.equal(await p.locator(".registro").count(), 1);
  await p.getByRole("button", { name: "Desfazer" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  assert.equal((await registros(p)).length, 4);
  await p.getByRole("button", { name: "Desfazer" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Desfazer" }).click();
  await status(p, "desfeito");
  await p.getByText("Nenhuma venda neste mês.").waitFor();
  await aba(p, "Estoque");
  assert.match(await topo(p), /Em estoque 4/i);
  await semRolagemLateral(p);
});

test("vendas: devolução pergunta se a camisa voltou e se devolveu a entrega", async (t) => {
  const p = await painel(t, { registros: [inicial(1), vendaDe("2026-12-20", { entregaCobrada: 1000 })] });
  await aba(p, "Vendas");
  await p.getByRole("button", { name: "Devolução" }).click();
  const j = p.getByRole("dialog");
  await j.getByRole("button", { name: "Registrar devolução" }).click();
  await j.getByText("Diga se a camisa voltou.").waitFor();
  await j.getByRole("group", { name: "A camisa voltou para você?" }).getByRole("button", { name: "Sim" }).click();
  await j.getByRole("group", { name: "Você devolveu a entrega cobrada?" }).getByRole("button", { name: "Não" }).click();
  await j.getByRole("button", { name: "Registrar devolução" }).click();
  await status(p, "Devolução registrada");
  const r = (await registros(p))[2];
  assert.deepEqual([r.voltou, r.devolveuEntrega, r.data], [true, false, "2026-12-29"]);
  assert.equal(await p.getByRole("button", { name: "Devolução" }).count(), 0);
  await aba(p, "Estoque");
  assert.match(await topo(p), /Em estoque 1/i);
});

test("camisa: o histórico desfaz uma entrada, e explica quando não dá", async (t) => {
  const p = await painel(t, { registros: [inicial(1), vendaDe("2026-12-20"), inicial(2, { ...FLA, camisa: "barcelona-roxo" })] });
  await p.getByRole("button", { name: "Todas", exact: true }).first().click();
  const j = p.getByRole("dialog");
  await p.getByRole("button", { name: "Ver BARCELONA ROXO" }).click();
  await j.getByRole("button", { name: "Desfazer" }).click();
  await j.getByRole("button", { name: "Desfazer" }).click();
  await status(p, "desfeito");
  await p.getByRole("button", { name: "Ver FLAMENGO 26/27", exact: true }).click();
  await j.getByRole("listitem").filter({ hasText: "Estoque inicial" }).getByRole("button", { name: "Desfazer" }).click();
  await j.getByRole("button", { name: "Desfazer" }).click();
  assert.match(await p.getByRole("alert").filter({ hasText: "já saíram" }).innerText(), /já saíram do estoque/);
  assert.equal((await registros(p)).length, 2);
});

test("gastos: paga em partes, e o que falta some ao quitar", async (t) => {
  const p = await painel(t, { registros: [encomenda] });
  await aba(p, "Gastos");
  await p.getByText("Falta R$ 35,00").waitFor();
  const pagar = p.getByRole("button", { name: "Paguei" }), j = p.getByRole("dialog");
  await pagar.click();
  assert.equal(await campo(j, "Quanto paguei agora").inputValue(), "35,00");
  await campo(j, "Quanto paguei agora").fill("15");
  await j.getByRole("button", { name: "Registrar pagamento" }).click();
  await p.getByText("Falta R$ 20,00").waitFor();
  await pagar.click();
  await j.getByRole("button", { name: "Registrar pagamento" }).click();
  await p.getByText("Você não deve nada ao fornecedor.").waitFor();
  assert.match(await p.locator(".resumo").innerText(), /R\$ 75,00/);
});

test("gastos: outro gasto avisa sobre a embalagem e pode ser desfeito", async (t) => {
  const p = await painel(t);
  await aba(p, "Gastos");
  await p.getByRole("button", { name: "+ Outro gasto" }).click();
  const j = p.getByRole("dialog");
  await j.getByText("Não lance aqui a compra de embalagem").waitFor();
  await campo(j, "Com o que foi").fill("Anúncio <b>");
  await campo(j, "Valor").fill("20");
  await j.getByRole("button", { name: "Guardar gasto" }).click();
  await p.locator(".registro", { hasText: "Anúncio <b>" }).getByRole("button", { name: "Desfazer" }).click();
  await j.getByRole("button", { name: "Desfazer" }).click();
  await status(p, "desfeito");
  assert.equal(await p.locator(".registro").count(), 0);
});

test("lucro: as linhas somam o total e mostra o valor parado", async (t) => {
  const p = await painel(t, { registros: [inicial(5), vendaDe("2026-12-20", { entregaPaga: 1000, entregaCobrada: 1500, taxaCartao: 500 }), encomenda,
    { tipo: "gasto", data: "2026-12-15", descricao: "Anúncio", valor: 2000 }, { tipo: "correcao", data: "2026-12-16", combo: FLA, delta: -1 }] });
  await aba(p, "Lucro");
  const linhas = (await p.locator(".extrato .parcela b").allInnerTexts()).map(reais);
  assert.equal(linhas.length, 7);
  const total = reais(await p.locator(".extrato .total b").innerText());
  assert.equal(linhas.reduce((a, b) => a + b, 0), total);
  assert.equal(total, 2700);
  assert.match(await p.locator("main").innerText(), /Parado em estoque[\s\S]*R\$ 225,00/i);
  await semRolagemLateral(p);
});

test("ajustes: mudam a embalagem e o limite de acabando", async (t) => {
  const p = await painel(t, { registros: [inicial(3)] });
  assert.match(await topo(p), /Acabando 0/i);
  await p.getByRole("button", { name: "Ajustes" }).click();
  const j = p.getByRole("dialog");
  await campo(j, "Embalagem de cada venda").fill("3,5");
  await campo(j, "Avisar quando restar").fill("3");
  await j.getByRole("button", { name: "Guardar ajustes" }).click();
  await status(p, "Ajustes guardados");
  assert.match(await topo(p), /Acabando 1/i);
  assert.equal((await guardado(p)).ajustes.embalagem, 350);
});

test("cópia: salvar, perder tudo e restaurar traz os dados de volta", async (t) => {
  const p = await painel(t, { registros: [inicial(3), encomenda], mais: { ajustes } });
  await p.getByText("Faz mais de 7 dias").waitFor();
  const [baixado] = await Promise.all([p.waitForEvent("download"), p.locator("#lembretes").getByRole("button", { name: "Salvar cópia" }).click()]);
  assert.equal(baixado.suggestedFilename(), "estoquematch-2026-12-29.json");
  await status(p, "Cópia");
  assert.equal(await p.getByText("Faz mais de 7 dias").count(), 0);
  const antes = await guardado(p), arquivo = await baixado.path();

  const novo = await painel(t, { registros: [inicial(1, { ...FLA, camisa: "lyon" })] });
  await novo.getByRole("button", { name: "Ajustes" }).click();
  const j = novo.getByRole("dialog");
  await campo(j, "Restaurar cópia").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await novo.getByRole("alert").filter({ hasText: "não é uma cópia" }).waitFor();
  await campo(j, "Restaurar cópia").setInputFiles({ name: "c.json", mimeType: "application/json", buffer: await readFile(arquivo) });
  await j.getByText("Cópia de 29/12/2026, com 2 registros").waitFor();
  assert.equal((await registros(novo))[0].itens[0].combo.camisa, "lyon");
  await j.getByRole("button", { name: "Substituir tudo" }).click();
  await status(novo, "restaurada");
  const depois = await guardado(novo);
  assert.deepEqual(depois.registros, antes.registros);
  assert.equal(depois.ajustes.embalagem, 300);
  assert.match(await topo(novo), /Em estoque 3.*A pagar R\$ 35,00/i);
});

test("mês: com o painel aberto na virada, mostra o mês novo", async (t) => {
  const p = await painel(t, { registros: [inicial(3)], mais: { ajustes } });
  await aba(p, "Vendas");
  await p.getByRole("heading", { name: "dezembro de 2026" }).waitFor();
  await p.context().clock.setFixedTime(new Date(2027, 0, 1, 9));
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await p.getByRole("heading", { name: "janeiro de 2027" }).waitFor();
  await aba(p, "Estoque");
  await cartaoDe(p, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  await p.getByRole("button", { name: "Confirmar venda" }).click();
  await status(p, "Lucro de");
  await aba(p, "Vendas");
  assert.equal(await p.locator(".registro").count(), 1);
});

test("gastos: um pagamento errado pode ser desfeito", async (t) => {
  const p = await painel(t, { registros: [encomenda] });
  await aba(p, "Gastos");
  await p.getByRole("button", { name: "Pagamentos" }).click();
  const j = p.getByRole("dialog");
  await j.getByRole("listitem").filter({ hasText: "R$ 40,00" }).getByRole("button", { name: "Desfazer" }).click();
  await status(p, "Pagamento desfeito");
  await p.getByText("Falta R$ 75,00").waitFor();
  assert.equal(await p.getByRole("button", { name: "Pagamentos" }).count(), 0);
});

test("corrigir: usa a quantidade contada mesmo se outra aba vendeu no meio", async (t) => {
  const p = await painel(t, { registros: [inicial(5)], mais: { ajustes } });
  await p.getByRole("button", { name: "Ver FLAMENGO 26/27", exact: true }).click();
  const j = p.getByRole("dialog");
  await j.getByRole("button", { name: "Corrigir" }).click();
  await campo(j, "Quantas você tem de verdade").fill("3");
  const outra = await p.context().newPage();
  await outra.goto(base);
  await cartaoDe(outra, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  await outra.getByRole("button", { name: "Confirmar venda" }).click();
  await status(outra, "Lucro de");
  const corrigir = j.getByRole("button", { name: "Corrigir quantidade" });
  await corrigir.click();
  await p.getByRole("alert").filter({ hasText: "outra aba" }).waitFor();
  await corrigir.click();
  await status(p, "corrigida");
  assert.match(await topo(p), /Em estoque 3/i);
});

test("aba parada mostra os dados novos ao voltar para ela", async (t) => {
  const p = await painel(t, { registros: [inicial(5)], mais: { ajustes } });
  const outra = await p.context().newPage();
  await outra.goto(base);
  await cartaoDe(outra, "FLAMENGO 26/27").getByRole("button", { name: "Vendi" }).click();
  await outra.getByRole("button", { name: "Confirmar venda" }).click();
  await status(outra, "Lucro de");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await p.locator(".resumo", { hasText: "4" }).waitFor();
});

test("começo: explica o primeiro passo, e o nome da camisa abre os detalhes", async (t) => {
  const p = await painel(t);
  await p.getByRole("heading", { name: "Comece por aqui" }).waitFor();
  await p.getByRole("button", { name: "FLAMENGO 26/27", exact: true }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Já tenho no estoque" }).waitFor();
  const usado = await painel(t, { registros: [inicial(1)] });
  assert.equal(await usado.getByRole("heading", { name: "Comece por aqui" }).count(), 0);
});

test("cópia: diz onde o arquivo ficou e deixa escolher qualquer arquivo ao restaurar", async (t) => {
  const p = await painel(t, { registros: [inicial(1)] });
  await p.getByRole("button", { name: "Ajustes" }).click();
  const j = p.getByRole("dialog");
  assert.equal(await campo(j, "Restaurar cópia").getAttribute("accept"), null);
  await j.getByRole("button", { name: "Salvar cópia" }).click();
  await status(p, "Downloads");
});

const CHAVE = "github_pat_teste123";
const FOTO = fileURLToPath(new URL("estoquematch/fotos/flamengo-26-27-1.jpg", RAIZ));

/** GitHub de mentira: guarda os arquivos em memória e responde como a API de verdade. */
async function githubFalso(p, { lista = "window.CAMISAS_NOVAS = [];\n" } = {}) {
  const g = { arquivos: { "index.html": "x", "catalogo/novas.js": lista }, blobs: {}, arvores: {}, commits: 0, cabeca: "c0", pedidos: [], falhar: null, mudarAntesDeGravar: null };
  const sha = (x) => createHash("sha1").update(x).digest("hex");
  await p.route("https://api.github.com/**", async (rota) => {
    const req = rota.request(), url = new URL(req.url()), metodo = req.method();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const responder = (status, corpo) => rota.fulfill({ status, headers: cors, contentType: "application/json", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) });
    if (metodo === "OPTIONS") return responder(204, "");
    const caminho = url.pathname.replace("/repos/maclararibeirodeoliveira-afk/matchhubthe/", "");
    g.pedidos.push(`${metodo} ${caminho}`);
    if (g.falhar === "rede") return rota.abort();
    if (g.falhar) return responder(g.falhar, { message: "erro" });
    if (req.headers().authorization !== `Bearer ${CHAVE}`) return responder(401, { message: "Bad credentials" });
    const corpo = req.postDataJSON?.() ?? null;
    if (metodo === "GET" && caminho === "git/ref/heads/main") return responder(200, { object: { sha: g.cabeca } });
    if (metodo === "GET" && caminho.startsWith("git/commits/")) return responder(200, { tree: { sha: `t-${g.cabeca}` } });
    if (metodo === "GET" && caminho.startsWith("git/trees/")) return responder(200, { truncated: false, tree: Object.keys(g.arquivos).map((path) => ({ path, type: "blob", sha: sha(g.arquivos[path]) })) });
    if (metodo === "GET" && caminho.startsWith("git/blobs/")) return responder(200, { encoding: "base64", content: Buffer.from(Object.values(g.arquivos).find((a) => sha(a) === caminho.slice(10))).toString("base64") });
    if (metodo === "POST" && caminho === "git/blobs") { const s = sha(corpo.content); g.blobs[s] = corpo.content; return responder(201, { sha: s }); }
    if (metodo === "POST" && caminho === "git/trees") { g.arvores.nova = corpo; return responder(201, { sha: "nova" }); }
    if (metodo === "POST" && caminho === "git/commits") { g.pai = corpo.parents[0]; return responder(201, { sha: `c${g.commits + 1}x` }); }
    if (metodo === "PATCH" && caminho === "git/refs/heads/main") {
      if (g.mudarAntesDeGravar) { g.mudarAntesDeGravar(g); g.mudarAntesDeGravar = null; }
      if (g.pai !== g.cabeca || corpo.force) return responder(422, { message: "Update is not a fast forward" });
      for (const a of g.arvores.nova.tree) {
        if (a.sha === null) { if (!(a.path in g.arquivos)) return responder(422, {}); delete g.arquivos[a.path]; } else g.arquivos[a.path] = a.content ?? g.blobs[a.sha];
      }
      g.commits += 1; g.cabeca = corpo.sha;
      return responder(200, {});
    }
    return responder(404, { message: "Not Found" });
  });
  g.lista = () => JSON.parse(g.arquivos["catalogo/novas.js"].replace("window.CAMISAS_NOVAS = ", "").replace(/;\s*$/, ""));
  g.fotos = () => Object.keys(g.arquivos).filter((a) => a.startsWith("catalogo/novas/"));
  return g;
}

async function conectar(p) {
  await p.getByRole("button", { name: "Ajustes" }).click();
  const j = p.getByRole("dialog");
  await campo(j, "Chave do GitHub").fill(CHAVE);
  await j.getByRole("button", { name: "Conectar site" }).click();
  await status(p, "Site conectado");
}

async function preencherNova(p, nome, mostrar) {
  await p.getByRole("button", { name: "+ Camisa nova" }).click();
  const j = p.getByRole("dialog");
  await campo(j, "Nome").fill(nome);
  await campo(j, "Preço").fill("149,90");
  await campo(j, "Categoria").selectOption("Brasileiros");
  await campo(j, "Foto da frente").setInputFiles(FOTO);
  if (mostrar) await j.getByRole("group", { name: "Mostrar no site?" }).getByRole("button", { name: mostrar }).click();
  return j;
}
const adicionar = (j) => j.getByRole("button", { name: "Adicionar camisa" }).click();

test("site: conectar confere a chave, não mostra nem copia, e desconectar apaga", async (t) => {
  const p = await painel(t, { opcoes: { errosEsperados: /401/ } });
  const g = await githubFalso(p);
  await p.getByRole("button", { name: "Ajustes" }).click();
  const j = p.getByRole("dialog"), chaveCampo = campo(j, "Chave do GitHub"), botaoConectar = j.getByRole("button", { name: "Conectar site" });
  assert.equal(await chaveCampo.getAttribute("type"), "password");
  await chaveCampo.fill("ghp_chaveampla");
  await botaoConectar.click();
  await j.getByText("precisa começar com github_pat_").waitFor();
  assert.equal(g.pedidos.length, 0);
  await chaveCampo.fill("github_pat_errada");
  await botaoConectar.click();
  await j.getByText("não aceitou essa chave").waitFor();
  await chaveCampo.fill(CHAVE);
  await botaoConectar.click();
  await status(p, "Site conectado");
  assert.equal(g.commits, 0);
  assert.ok(!JSON.stringify(await guardado(p)).includes(CHAVE));
  await p.reload();
  await p.getByRole("button", { name: "Ajustes" }).click();
  assert.ok(!(await p.content()).includes(CHAVE));
  await j.getByRole("button", { name: "Desconectar" }).click();
  await status(p, "Site desconectado");
  assert.equal(await p.evaluate(async () => (await import("/estoquematch/js/guardar.js")).lerChaveDoSite()), undefined);
});

test("site: sem conexão, a camisa fica só no painel e nada é enviado", async (t) => {
  const p = await painel(t);
  const g = await githubFalso(p);
  const j = await preencherNova(p, "Ceará", "Sim");
  await adicionar(j);
  await j.getByText("Primeiro conecte o site em Ajustes.").waitFor();
  await j.getByRole("button", { name: "Não", exact: true }).click();
  await adicionar(j);
  await status(p, "adicionada");
  assert.equal(g.pedidos.length, 0);
});

test("site: adicionar envia só o necessário; editar troca; tirar remove do site e mantém no painel", async (t) => {
  const p = await painel(t);
  const antiga = { id: "nova-antiga", nome: "ANTIGA", preco: 100, categoria: "Outros", fotos: [{ rotulo: "Frente", src: "novas/nova-antiga-1.jpg" }] };
  const g = await githubFalso(p, { lista: `window.CAMISAS_NOVAS = ${JSON.stringify([antiga])};\n` });
  g.arquivos["catalogo/novas/nova-antiga-1.jpg"] = "foto";
  await conectar(p);
  let j = await preencherNova(p, "Ceará <b>");
  await adicionar(j);
  await j.getByText("Escolha se ela aparece no site.").waitFor();
  await campo(j, "Foto das costas").setInputFiles(fileURLToPath(new URL("estoquematch/fotos/flamengo-26-27-2.jpg", RAIZ)));
  await j.getByRole("button", { name: "Sim", exact: true }).click();
  await adicionar(j);
  await status(p, "aparece no site");
  assert.equal(g.commits, 1);
  const [nova, segunda] = g.lista();
  assert.deepEqual(segunda, antiga);
  assert.deepEqual(Object.keys(nova).sort(), ["categoria", "fotos", "id", "nome", "preco"]);
  assert.deepEqual([nova.nome, nova.preco, nova.categoria, nova.fotos.map((f) => f.rotulo)], ["CEARÁ <B>", 14990, "Brasileiros", ["Frente", "Costas"]]);
  assert.ok(nova.fotos.every((f) => `catalogo/${f.src}` in g.arquivos));
  assert.equal(g.fotos().length, 3);
  assert.equal((await guardado(p)).camisasExtras[0].noSite, true);

  const ver = (nome) => p.getByRole("button", { name: `Ver ${nome}`, exact: true }).click();
  j = p.getByRole("dialog");
  await ver("CEARÁ <B>");
  await j.getByText("Aparece no site").waitFor();
  await j.getByRole("button", { name: "Editar" }).click();
  await campo(j, "Nome").fill("Ceará");
  await campo(j, "Foto da frente").setInputFiles(fileURLToPath(new URL("estoquematch/fotos/barcelona-roxo-1.jpg", RAIZ)));
  await j.getByRole("button", { name: "Guardar" }).click();
  await status(p, "guardada");
  assert.equal(g.lista()[0].nome, "CEARÁ");
  assert.equal(g.lista().length, 2);
  assert.equal(g.fotos().length, 3);
  assert.ok(g.lista()[0].fotos.every((f) => `catalogo/${f.src}` in g.arquivos));

  await ver("CEARÁ");
  await j.getByRole("button", { name: "Tirar do site" }).click();
  await j.getByRole("button", { name: "Tirar do site" }).click();
  await status(p, "saiu do site");
  assert.deepEqual(g.lista(), [antiga]);
  assert.deepEqual(g.fotos(), ["catalogo/novas/nova-antiga-1.jpg"]);
  assert.equal(await p.getByRole("button", { name: "Ver CEARÁ", exact: true }).count(), 1);
});

test("site: se o envio falhar, guarda no painel, explica e deixa tentar de novo", async (t) => {
  const p = await painel(t, { opcoes: { errosEsperados: /api\.github\.com|Failed to load resource/ } });
  const g = await githubFalso(p);
  await conectar(p);
  g.falhar = "rede";
  await adicionar(await preencherNova(p, "Ceará", "Sim"));
  await p.getByRole("alert").filter({ hasText: "ficou só no painel" }).waitFor();
  assert.match(await p.getByRole("alert").innerText(), /internet/);
  assert.equal((await guardado(p)).camisasExtras.length, 1);
  assert.equal((await guardado(p)).camisasExtras[0].noSite, false);
  g.falhar = null;
  const j = p.getByRole("dialog");
  await p.getByRole("button", { name: "Ver CEARÁ", exact: true }).click();
  await j.getByRole("button", { name: "Mostrar no site" }).click();
  await j.getByRole("button", { name: "Mostrar no site" }).click();
  await status(p, "aparece no site");
  assert.equal(g.lista().length, 1);
});

test("site: se o site mudou no meio, refaz sem perder a mudança; lista ilegível não é tocada", async (t) => {
  const p = await painel(t, { opcoes: { errosEsperados: /Failed to load resource/ } });
  const g = await githubFalso(p);
  await conectar(p);
  const outra = { id: "nova-x", nome: "X", preco: 100, categoria: "Outros", fotos: [] };
  g.mudarAntesDeGravar = () => { g.cabeca = "c-outra"; g.arquivos["catalogo/novas.js"] = `window.CAMISAS_NOVAS = ${JSON.stringify([outra])};\n`; };
  await adicionar(await preencherNova(p, "Ceará", "Sim"));
  await status(p, "aparece no site");
  assert.deepEqual(g.lista().map((c) => c.nome), ["CEARÁ", "X"]);
  g.arquivos["catalogo/novas.js"] = "estragado";
  await adicionar(await preencherNova(p, "Fortaleza", "Sim"));
  await p.getByRole("alert").filter({ hasText: "ficou só no painel" }).waitFor();
  assert.equal(g.arquivos["catalogo/novas.js"], "estragado");
});

test("segurança: a página só pode falar com o próprio site e o GitHub", async (t) => {
  const p = await painel(t, { opcoes: { errosEsperados: /Content Security Policy|violates/ } });
  await p.route("https://exemplo.com/**", (r) => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, body: "vazou" }));
  assert.equal(await p.evaluate(() => fetch("https://exemplo.com/").then(() => "saiu", () => "bloqueado")), "bloqueado");
});

test("custo por camisa: mostra a média no topo e o custo de cada uma ao tocar", async (t) => {
  const p = await painel(t, { registros: [inicial(3), inicial(1, { ...FLA, manga: "longa" }, 8500), inicial(1, { ...FLA, camisa: "barcelona-roxo" }, 7000), inicial(1, { ...FLA, camisa: "lyon" }, 9900), { tipo: "correcao", data: "2026-12-10", combo: { ...FLA, camisa: "lyon" }, delta: -1 }] });
  assert.match(await topo(p), /Custo por camisa R\$ 76,00/i);
  await semRolagemLateral(p);
  await p.getByRole("button", { name: "Ver o custo de cada camisa" }).click();
  const linhas = (await p.getByRole("dialog").getByRole("listitem").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
  assert.deepEqual(linhas, ["BARCELONA ROXO 1 no estoque R$ 70,00", "FLAMENGO 26/27 4 no estoque · de R$ 75,00 a R$ 85,00 R$ 77,50"]);
});

test("custo por camisa: sem estoque, não há o que abrir", async (t) => {
  const p = await painel(t);
  assert.match(await topo(p), /Custo por camisa R\$ 0,00/i);
  assert.equal(await p.getByRole("button", { name: "Ver o custo de cada camisa" }).count(), 0);
});

test("lucro por camisa: lista do mês com vendidas, devolvidas e lucro", async (t) => {
  const lyon = { ...encomenda, combo: { ...FLA, camisa: "lyon" } };
  const p = await painel(t, { registros: [inicial(5), vendaDe("2026-12-20"), vendaDe("2026-12-21"), lyon, vendaDe("2026-11-20"),
    { tipo: "devolucao", data: "2026-12-28", vendaId: "r3", voltou: true, devolveuEntrega: true }, { ...lyon, preco: 20000 }] });
  await aba(p, "Lucro");
  const linhas = async () => (await p.locator(".por-camisa li").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
  assert.deepEqual(await linhas(), ["LYON 2 vendidas R$ 183,00", "FLAMENGO 26/27 2 vendidas · 1 devolvida R$ 58,00"]);
  assert.equal(await p.locator(".por-camisa img").count(), 2);
  await semRolagemLateral(p);
  await p.getByRole("button", { name: "Mês anterior" }).click();
  assert.deepEqual(await linhas(), ["FLAMENGO 26/27 1 vendida R$ 61,00"]);
  await p.getByRole("button", { name: "Mês anterior" }).click();
  await p.getByText("Nenhuma venda neste mês.").waitFor();
});

describe("telas", { concurrency: 4 }, () => { for (const [nome, fn] of fila) umTeste(nome, fn); });
