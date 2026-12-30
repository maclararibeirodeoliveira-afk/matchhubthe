// Cópia de segurança: um arquivo de texto com tudo o que o painel guarda.
import { conferir } from "./contas.js";
import { hoje } from "./formato.js";

const SEMANA = 7 * 24 * 60 * 60 * 1000;
const ehObjeto = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const ehFoto = (f) => typeof f === "string" && f.startsWith("data:image/jpeg;base64,");
const ehInteiro = (v) => Number.isSafeInteger(v) && v >= 0;

export const gerarCopia = (estado, agora = new Date()) => JSON.stringify({ app: "estoquematch", data: hoje(agora), estado });

function conferirResto(e) {
  const a = e.ajustes;
  const u = a?.ultimaCopia;
  return ehInteiro(e.revisao) && ehObjeto(a) && (a.embalagem === null || ehInteiro(a.embalagem)) && ehInteiro(a.limiteAcabando)
    && (u === null || (ehObjeto(u) && ehInteiro(u.revisao) && !Number.isNaN(Date.parse(u.quando))))
    && ehObjeto(e.precos) && Object.values(e.precos).every(ehInteiro)
    && Array.isArray(e.camisasExtras) && e.camisasExtras.every((c) => ehObjeto(c) && /^[\w-]+$/.test(c.id)
      && typeof c.nome === "string" && c.nome.trim() && ehInteiro(c.preco) && ehFoto(c.foto) && (c.costas === undefined || ehFoto(c.costas))
      && ["string", "undefined"].includes(typeof c.categoria) && ["boolean", "undefined"].includes(typeof c.noSite));
}

export function lerCopia(texto) {
  let copia;
  try { copia = JSON.parse(texto); } catch { /* recusado abaixo */ }
  if (!ehObjeto(copia) || copia.app !== "estoquematch" || !ehObjeto(copia.estado)) throw new Error("Esse arquivo não é uma cópia do EstoqueMatch.");
  const { estado } = copia;
  if (estado.versao !== 1) throw new Error("Essa cópia é de outra versão do EstoqueMatch.");
  let certo = false;
  try { conferir(estado.registros); certo = conferirResto(estado); } catch { /* recusado abaixo */ }
  if (!certo) throw new Error("Essa cópia está incompleta ou estragada. Nada foi alterado.");
  return { estado, resumo: { data: String(copia.data), registros: estado.registros.length, camisasExtras: estado.camisasExtras.length } };
}

/** Anota que a cópia foi feita. Salvar essa anotação soma 1 à revisão, por isso o +1. */
export const marcarCopia = (estado, agora = new Date()) =>
  ({ ...estado, ajustes: { ...estado.ajustes, ultimaCopia: { quando: agora.toISOString(), revisao: estado.revisao + 1 } } });

export function precisaCopia(estado, agora = new Date()) {
  if (!estado.registros.length) return false;
  const ultima = estado.ajustes.ultimaCopia;
  if (ultima) return estado.revisao > ultima.revisao && agora - new Date(ultima.quando) > SEMANA;
  const primeiro = estado.registros.map((r) => r.data).sort()[0];
  return agora - new Date(`${primeiro}T00:00`) > SEMANA;
}
