// Peças comuns das telas. Todo texto entra como texto, nunca como HTML.

export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos ?? {})) {
    if (nome.startsWith("on")) no.addEventListener(nome.slice(2).toLowerCase(), valor);
    else if (valor === true) no.setAttribute(nome, "");
    else if (valor !== false && valor != null) no.setAttribute(nome, valor);
  }
  no.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return no;
}

export const botao = (texto, aoTocar, classe = "", extras = {}) => el("button", { type: "button", class: `botao ${classe}`.trim(), onClick: aoTocar, ...extras }, texto);

export const foto = (camisa, i = 0) => {
  const f = camisa.fotos[i];
  return f ? el("img", { src: f.src, alt: `${camisa.nome}, ${f.rotulo.toLowerCase()}`, loading: "lazy", decoding: "async" }) : el("span", { class: "sem-foto" }, "Sem foto");
};

/** Abre uma janela por cima da tela. Devolve a função que fecha. */
export function janela(titulo, ...conteudo) {
  const fechar = () => dialogo.close();
  const dialogo = el("dialog", { "aria-label": titulo },
    el("div", { class: "janela-topo" }, el("h2", {}, titulo), el("button", { type: "button", class: "icone", "aria-label": "Fechar", onClick: fechar }, "×")),
    el("div", { class: "janela-corpo" }, conteudo.filter(Boolean)));
  dialogo.addEventListener("close", () => dialogo.remove());
  document.body.append(dialogo);
  dialogo.showModal();
  return fechar;
}

/** Mensagem curta. O erro fica até a pessoa fechar ou outra mensagem aparecer. */
export function aviso(texto, { erro = false } = {}) {
  document.querySelectorAll(".aviso").forEach((a) => a.remove());
  const no = el("div", { class: `aviso${erro ? " erro" : ""}`, role: erro ? "alert" : "status" }, el("span", {}, texto),
    el("button", { type: "button", class: "icone", "aria-label": "Fechar aviso", onClick: () => no.remove() }, "×"));
  // Dentro da janela aberta, senão ela cobre o aviso.
  ([...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body).append(no);
  if (!erro) setTimeout(() => no.remove(), 4000);
}

/** Grupo de escolhas com botões. opcoes: [valor, rótulo][] */
export function escolha(rotulo, opcoes, valor, aoMudar) {
  const botoes = opcoes.map(([v, texto]) => el("button", { type: "button", class: "chip", "aria-pressed": String(v === valor), onClick: () => {
    botoes.forEach((b, i) => b.setAttribute("aria-pressed", String(opcoes[i][0] === v)));
    aoMudar(v);
  } }, texto));
  return el("div", { class: "escolha", role: "group", "aria-label": rotulo }, el("span", { class: "rotulo" }, rotulo), el("div", { class: "chips" }, botoes));
}
