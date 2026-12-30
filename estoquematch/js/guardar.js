// Guarda o estado no navegador deste aparelho (IndexedDB). Nada sai daqui para a internet.
import { estadoVazio } from "./contas.js";

/** Outra aba salvou depois que esta carregou os dados. */
export class ErroConflito extends Error {
  constructor() { super("O painel foi alterado em outra aba."); }
}

const pedido = (req) => new Promise((ok, erro) => {
  req.onsuccess = () => ok(req.result);
  req.onerror = () => erro(req.error);
});

let banco;
function abrir() {
  banco ??= new Promise((ok, erro) => {
    const req = indexedDB.open("estoquematch", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("dados");
    req.onerror = () => erro(req.error);
    req.onsuccess = () => {
      req.result.onclose = req.result.onversionchange = () => { req.result.close(); banco = undefined; };
      ok(req.result);
    };
  }).catch((e) => { banco = undefined; throw e; });
  return banco;
}

export async function carregar() {
  const db = await abrir();
  return (await pedido(db.transaction("dados").objectStore("dados").get("estado"))) ?? estadoVazio();
}

/** Confere a revisão e grava na mesma transação, para uma aba atrasada nunca apagar o que a outra salvou. */
export async function salvar(estado) {
  const db = await abrir();
  const novo = { ...estado, revisao: estado.revisao + 1 };
  await new Promise((ok, erro) => {
    const tx = db.transaction("dados", "readwrite", { durability: "strict" });
    let motivo;
    tx.oncomplete = ok;
    tx.onabort = () => erro(motivo ?? tx.error);
    const dados = tx.objectStore("dados");
    const leitura = dados.get("estado");
    leitura.onsuccess = () => {
      if ((leitura.result?.revisao ?? 0) !== estado.revisao) {
        motivo = new ErroConflito();
        tx.abort();
      } else {
        try { dados.put(novo, "estado"); } catch (e) { motivo = e; tx.abort(); }
      }
    };
  });
  return novo;
}

// A chave do GitHub fica fora do estado: assim nunca entra na cópia de segurança.
export const lerChaveDoSite = async () => pedido((await abrir()).transaction("dados").objectStore("dados").get("chave-site"));

export async function guardarChaveDoSite(chave) {
  const tx = (await abrir()).transaction("dados", "readwrite", { durability: "strict" });
  if (chave) tx.objectStore("dados").put(chave, "chave-site");
  else tx.objectStore("dados").delete("chave-site");
  await new Promise((ok, erro) => { tx.oncomplete = ok; tx.onabort = () => erro(tx.error); });
}

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export const pedirPermanencia = async () => { try { await navigator.storage?.persist?.(); } catch { /* o navegador decide */ } };
