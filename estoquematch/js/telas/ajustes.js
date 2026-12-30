import { gerarCopia, lerCopia, marcarCopia, precisaCopia } from "../copia.js";
import { dataCurta, hoje } from "../formato.js";
import { campoQuantidade, campoReais, campoTexto, erroSolto, formulario } from "../formulario.js";
import { guardarChaveDoSite } from "../guardar.js";
import { ErroSite, testarChave } from "../site.js";
import { aviso, botao, el, janela } from "../ui.js";

export function abrirAjustes(app) {
  const { embalagem, limiteAcabando } = app.estado.ajustes;
  const valor = campoReais("Embalagem de cada venda", { inicial: embalagem, dica: "Vale para as próximas vendas. As antigas não mudam." });
  const limite = campoQuantidade("Avisar quando restar", { inicial: limiteAcabando, dica: "A camisa aparece em Acabando com essa quantidade ou menos." });
  const restaurar = el("input", { type: "file", id: "restaurar", onChange: () => escolherCopia(app, restaurar, fechar) });
  const fechar = janela("Ajustes",
    formulario("Guardar ajustes", [valor.no, limite.no], async () => {
      const novos = { embalagem: valor.ler(), limiteAcabando: limite.ler() };
      if (!(await app.aplicar((e) => ({ ...e, ajustes: { ...e.ajustes, ...novos } })))) return;
      fechar();
      aviso("Ajustes guardados.");
    }),
    el("h3", {}, "Cópia de segurança"),
    el("p", {}, "Seus dados ficam só neste aparelho. Guarde uma cópia no Drive ou mande para você no WhatsApp."),
    el("p", { class: "nota" }, "O arquivo tem os números da loja. Não mande para outras pessoas."),
    botao("Salvar cópia", () => salvarCopia(app)),
    el("div", { class: "campo" }, el("label", { class: "rotulo", for: "restaurar" }, "Restaurar cópia"), restaurar, el("p", { class: "nota" }, "Troca tudo o que está no painel pelo que está na cópia. Eu confirmo antes.")),
    el("h3", {}, "Site dos clientes"),
    app.conectado ? conectado(app, () => fechar()) : conectar(app, () => fechar()));
}

function conectado(app, fechar) {
  return el("div", { class: "formulario" }, el("p", {}, "Conectado. As camisas novas podem aparecer no catálogo."),
    el("p", { class: "nota" }, "Se perder este aparelho, apague a chave no GitHub."),
    botao("Desconectar", async () => {
      await guardarChaveDoSite(null);
      app.conectado = false;
      fechar();
      aviso("Site desconectado. As camisas que já estão no site continuam lá.");
    }));
}

const CRIAR_CHAVE = "https://github.com/settings/personal-access-tokens/new";

function conectar(app, fechar) {
  const chave = campoTexto("Chave do GitHub", { tipo: "password", limite: 300, mensagem: "Cole a chave que você criou no GitHub." });
  const erro = erroSolto();
  return el("div", { class: "formulario" },
    el("p", {}, "Conecte para as camisas novas do painel aparecerem no catálogo."),
    el("ol", { class: "passos" },
      el("li", {}, "Abra a ", el("a", { href: CRIAR_CHAVE, target: "_blank", rel: "noopener" }, "página de criar chave no GitHub"), " e entre na sua conta."),
      el("li", {}, "Em Token name, escreva EstoqueMatch. Em Expiration, escolha a validade."),
      el("li", {}, "Em Repository access, marque Only select repositories e escolha só matchhubthe."),
      el("li", {}, "Em Permissions, adicione Contents e mude para Read and write."),
      el("li", {}, "Toque em Generate token, copie a chave e cole aqui.")),
    el("p", { class: "nota" }, "A chave fica só neste aparelho. Não mande para ninguém."),
    formulario("Conectar site", [chave.no, erro.no], async () => {
      erro.limpar();
      const valor = chave.ler();
      try {
        await testarChave(valor);
      } catch (e) {
        if (!(e instanceof ErroSite)) throw e;
        erro.mostrar(e.message);
      }
      await guardarChaveDoSite(valor);
      app.conectado = true;
      fechar();
      aviso("Site conectado.");
    }));
}

export async function salvarCopia(app) {
  const nome = `estoquematch-${hoje()}.json`;
  const arquivo = new File([gerarCopia(app.estado)], nome, { type: "application/json" });
  // No celular, abre as opções de compartilhar; no computador, ou se o aparelho não aceitar, baixa o arquivo.
  let baixou = false;
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
    } catch (e) {
      if (e.name === "AbortError") return;
      baixou = true;
    }
  } else {
    baixou = true;
  }
  if (baixou) baixar(arquivo);
  if (await app.aplicar((e) => marcarCopia(e))) aviso(`Cópia feita${baixou ? ". O arquivo está em Downloads" : ""}. Guarde fora deste aparelho.`);
}

function baixar(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const link = el("a", { href: url, download: arquivo.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function escolherCopia(app, entrada, fecharAjustes) {
  const [arquivo] = entrada.files;
  if (!arquivo) return;
  let copia;
  try {
    copia = lerCopia(await arquivo.text());
  } catch (e) {
    aviso(e.message, { erro: true });
    return;
  } finally {
    entrada.value = "";
  }
  fecharAjustes();
  const { data, registros, camisasExtras } = copia.resumo;
  const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const fechar = janela("Restaurar cópia",
    el("p", {}, `Cópia de ${dataCurta(data)}, com ${contar(registros, "registro", "registros")} e ${contar(camisasExtras, "camisa adicionada", "camisas adicionadas")}.`),
    el("p", {}, `O painel tem agora ${contar(app.estado.registros.length, "registro", "registros")}. Tudo será trocado pelo que está na cópia, e isso não pode ser desfeito.`),
    el("div", { class: "botoes" }, botao("Cancelar", () => fechar()), botao("Substituir tudo", async () => {
      if (!(await app.aplicar((e) => marcarCopia({ ...copia.estado, revisao: e.revisao })))) return;
      fechar();
      aviso("Cópia restaurada.");
    }, "cheio")));
}

export const lembrete = (app) => precisaCopia(app.estado) && el("section", { class: "destaque" },
  el("p", {}, "Faz mais de 7 dias que você não salva uma cópia. Se este aparelho quebrar, os dados se perdem."),
  botao("Salvar cópia", () => salvarCopia(app), "menor"));
