// Campos e formulários. Cada campo tem: no (o que vai na tela), valor() (null se inválido) e ler() (mostra o erro e lança).
import { hoje, lerReais, reais } from "./formato.js";
import { botao, el } from "./ui.js";

let contador = 0;
export class ErroCampo extends Error {}

function campo(rotulo, entrada, { dica, avaliar, mensagem }) {
  const id = `campo-${++contador}`;
  const erro = el("p", { class: "erro-campo", id: `${id}-erro`, role: "alert" });
  entrada.id = id;
  entrada.setAttribute("aria-describedby", `${id}-erro`);
  const limpar = () => { erro.textContent = ""; entrada.removeAttribute("aria-invalid"); };
  entrada.addEventListener("input", limpar);
  const valor = () => avaliar(entrada);
  return {
    no: el("div", { class: "campo" }, el("label", { class: "rotulo", for: id }, rotulo), entrada, dica && el("p", { class: "nota" }, dica), erro),
    entrada,
    valor,
    ler() {
      limpar();
      const v = valor();
      if (v !== null) return v;
      erro.textContent = typeof mensagem === "function" ? mensagem(entrada) : mensagem;
      entrada.setAttribute("aria-invalid", "true");
      entrada.focus();
      throw new ErroCampo(rotulo);
    },
  };
}

/** inicial em centavos; vazio é o valor de um campo deixado em branco (sem ele, o campo é obrigatório). */
export function campoReais(rotulo, { inicial = null, vazio = null, dica } = {}) {
  const entrada = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "0,00", value: inicial === null ? "" : reais(inicial).slice(3) });
  return campo(rotulo, entrada, { dica, mensagem: "Digite um valor, como 139,90.", avaliar: (e) => (e.value.trim() ? lerReais(e.value) : vazio) });
}

export function campoQuantidade(rotulo, { inicial = "", vazio = null, dica } = {}) {
  const entrada = el("input", { type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "0", value: String(inicial) });
  return campo(rotulo, entrada, { dica, mensagem: "Use só números inteiros.", avaliar: (e) => {
    const t = e.value.trim();
    if (!t) return vazio;
    return /^\d{1,5}$/.test(t) ? Number(t) : null;
  } });
}

export function campoData(rotulo = "Data") {
  const entrada = el("input", { type: "date", value: hoje(), max: hoje() });
  return campo(rotulo, entrada, {
    mensagem: (e) => (e.value > hoje() ? "A data não pode ser no futuro." : "Informe a data."),
    avaliar: (e) => (e.value && e.value <= hoje() ? e.value : null),
  });
}

export function campoTexto(rotulo, { inicial = "", tipo = "text", dica, mensagem = "Preencha este campo.", limite = 80 } = {}) {
  return campo(rotulo, el("input", { type: tipo, value: inicial, maxlength: limite, autocomplete: "off" }), { dica, mensagem, avaliar: (e) => e.value.trim() || null });
}

export function campoLista(rotulo, opcoes, inicial) {
  const entrada = el("select", {}, opcoes.map(([v, texto]) => el("option", { value: v, selected: v === inicial }, texto)));
  return campo(rotulo, entrada, { mensagem: "Escolha uma opção.", avaliar: (e) => e.value || null });
}

/** Sem foto escolhida: erro, ou undefined se for opcional. */
export function campoFoto(rotulo, { opcional = false, dica } = {}) {
  return campo(rotulo, el("input", { type: "file", accept: "image/*" }), { dica, mensagem: "Escolha uma foto.", avaliar: (e) => e.files[0] ?? (opcional ? undefined : null) });
}

/** Mensagem de erro para algo que não é um campo, como um grupo de botões. */
export function erroSolto() {
  const no = el("p", { class: "erro-campo", role: "alert" });
  return { no, limpar: () => { no.textContent = ""; }, mostrar(texto) { no.textContent = texto; no.scrollIntoView({ block: "center" }); throw new ErroCampo(texto); } };
}

/** enviar() lê os campos e registra. O botão fica travado até terminar, para dois toques não registrarem duas vezes. */
export function formulario(textoBotao, conteudo, enviar) {
  let enviando = false;
  const confirmar = botao(textoBotao, () => {}, "cheio", { type: "submit" });
  return el("form", { novalidate: true, class: "formulario", onSubmit: async (evento) => {
    evento.preventDefault();
    if (enviando) return;
    enviando = confirmar.disabled = true;
    try {
      await enviar();
    } catch (e) {
      if (!(e instanceof ErroCampo)) throw e;
    } finally {
      enviando = confirmar.disabled = false;
    }
  } }, conteudo, confirmar);
}
