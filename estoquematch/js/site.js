// Envia camisas do painel para o catálogo dos clientes, gravando no repositório do site pelo GitHub.
// Só saem daqui: código, nome, preço, categoria e fotos da camisa.
const API = "https://api.github.com/repos/maclararibeirodeoliveira-afk/matchhubthe/";
const RAMO = "heads/main";
const LISTA = "catalogo/novas.js";
const INICIO = "window.CAMISAS_NOVAS = ";
const AUTOR = { name: "EstoqueMatch", email: "370927124+maclararibeirodeoliveira-afk@users.noreply.github.com" };

export class ErroSite extends Error {}

const MENSAGENS = {
  401: "O GitHub não aceitou essa chave. Ela pode ter vencido: crie outra e conecte em Ajustes.",
  403: "Essa chave não tem permissão para mudar os arquivos do site.",
  404: "Essa chave não tem permissão para mudar os arquivos do site.",
};

async function pedir(chave, metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(API + caminho, {
      method: metodo,
      cache: "no-store",
      headers: { Authorization: `Bearer ${chave}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(corpo && { "Content-Type": "application/json" }) },
      body: corpo && JSON.stringify(corpo),
    });
  } catch {
    throw new ErroSite("Não consegui falar com o GitHub. Veja se você está com internet.");
  }
  if (!resposta.ok) {
    const erro = new ErroSite(MENSAGENS[resposta.status] ?? "O GitHub não conseguiu gravar agora. Tente de novo em alguns minutos.");
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.json();
}

/** Confere se a chave grava neste site. Cria só um texto solto, que não aparece em lugar nenhum. */
export async function testarChave(chave) {
  if (!/^github_pat_\w+$/.test(chave)) throw new ErroSite("A chave precisa começar com github_pat_. Ela só vale para o repositório que você escolher.");
  await pedir(chave, "POST", "git/blobs", { content: "teste de conexão do EstoqueMatch", encoding: "utf-8" });
}

function lerLista(base64) {
  try {
    const texto = new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, "")), (c) => c.charCodeAt(0))).trim();
    const lista = JSON.parse(texto.slice(INICIO.length).replace(/;$/, ""));
    if (texto.startsWith(INICIO) && Array.isArray(lista)) return lista;
  } catch { /* recusada abaixo */ }
  throw new ErroSite("A lista de camisas do site está estragada, então não mexi nela. Peça ajuda para consertar.");
}

/** Grava lista e fotos de uma vez, em cima da versão mais nova. Se o site mudar no meio, refaz. */
async function gravar(chave, id, fotosNovas, mudarLista, mensagem) {
  for (let tentativa = 1; ; tentativa++) {
    const { object: { sha: atual } } = await pedir(chave, "GET", `git/ref/${RAMO}`);
    const { tree: { sha: base } } = await pedir(chave, "GET", `git/commits/${atual}`);
    const { tree: arquivos } = await pedir(chave, "GET", `git/trees/${base}?recursive=1`);
    const arquivoLista = arquivos.find((a) => a.path === LISTA);
    const lista = arquivoLista ? lerLista((await pedir(chave, "GET", `git/blobs/${arquivoLista.sha}`)).content) : [];
    const ficam = new Set(fotosNovas.map((f) => f.path));
    const sobram = arquivos.filter((a) => a.path.startsWith(`catalogo/novas/${id}-`) && !ficam.has(a.path));
    const arquivo = (path, resto) => ({ path, mode: "100644", type: "blob", ...resto });
    const { sha: arvore } = await pedir(chave, "POST", "git/trees", { base_tree: base, tree: [
      arquivo(LISTA, { content: `${INICIO}${JSON.stringify(mudarLista(lista), null, 1)};\n` }),
      ...fotosNovas.map((f) => arquivo(f.path, { sha: f.sha })),
      ...sobram.map((a) => arquivo(a.path, { sha: null })),
    ] });
    const { sha: novo } = await pedir(chave, "POST", "git/commits", { message: mensagem, tree: arvore, parents: [atual], author: AUTOR, committer: AUTOR });
    try {
      await pedir(chave, "PATCH", `git/refs/${RAMO}`, { sha: novo, force: false });
      return;
    } catch (e) {
      if (e.status !== 422 || tentativa === 3) throw e;
    }
  }
}

/** Põe a camisa no catálogo, ou atualiza a que já está lá com o mesmo código. */
export async function publicar(chave, { id, nome, preco, categoria = "Outros", foto, costas }) {
  const fotos = [];
  for (const [rotulo, dados] of [["Frente", foto], ["Costas", costas]]) {
    if (!dados) continue;
    const { sha } = await pedir(chave, "POST", "git/blobs", { content: dados.split(",")[1], encoding: "base64" });
    fotos.push({ rotulo, sha, path: `catalogo/novas/${id}-${sha.slice(0, 10)}.jpg` });
  }
  const camisa = { id, nome, preco, categoria, fotos: fotos.map((f) => ({ rotulo: f.rotulo, src: f.path.replace("catalogo/", "") })) };
  await gravar(chave, id, fotos, (lista) => (lista.some((c) => c.id === id) ? lista.map((c) => (c.id === id ? camisa : c)) : [camisa, ...lista]), `Catálogo: ${nome}`);
}

export const retirar = (chave, { id, nome }) => gravar(chave, id, [], (lista) => lista.filter((c) => c.id !== id), `Catálogo: tira ${nome}`);
