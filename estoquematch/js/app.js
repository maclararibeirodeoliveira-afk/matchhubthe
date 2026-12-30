// Estado do painel, abas e gravação. As telas leem daqui e só mudam os dados por app.aplicar.
import { CAMISAS } from "./camisas.js";
import { ErroConta, estoque, lerChave } from "./contas.js";
import { ErroConflito, carregar, pedirPermanencia, salvar } from "./guardar.js";
import { aviso, el } from "./ui.js";
import { abrirAjustes, lembrete } from "./telas/ajustes.js";
import * as telaEstoque from "./telas/estoque.js";
import * as telaGastos from "./telas/gastos.js";
import * as telaLucro from "./telas/lucro.js";
import * as telaVendas from "./telas/vendas.js";

const ABAS = { estoque: ["Estoque", telaEstoque], vendas: ["Vendas", telaVendas], gastos: ["Gastos", telaGastos], lucro: ["Lucro", telaLucro] };
let aba = "estoque";
let ocupado = false;
let porId = new Map();

export const app = {
  estado: null,
  estoque: new Map(),
  camisas: [],

  /** Camisa pelo id. Se ela saiu do catálogo, ainda aparece com o nome tirado do id. */
  camisa: (id) => porId.get(id) ?? { id, nome: id.replaceAll("-", " ").toUpperCase(), categoria: "Outros", preco: 0, fotos: [] },

  /** Aplica uma mudança: calcula, grava e só então mostra. Devolve false se nada mudou. */
  async aplicar(mudar) {
    if (ocupado) return false;
    ocupado = true;
    try {
      usar(await salvar(mudar(app.estado)));
      pedirPermanencia();
      return true;
    } catch (e) {
      if (e instanceof ErroConta) aviso(e.message, { erro: true });
      else if (e instanceof ErroConflito) {
        usar(await carregar());
        aviso("O painel foi alterado em outra aba. Já atualizei os dados: confira e tente de novo.", { erro: true });
      } else {
        console.warn(e);
        aviso("Não consegui salvar. Nada foi registrado. Veja se o aparelho tem espaço livre e tente de novo.", { erro: true });
      }
      return false;
    } finally {
      ocupado = false;
    }
  },

  redesenhar: () => desenhar(),

  irPara(nome) {
    aba = nome;
    desenhar();
    scrollTo(0, 0);
  },
};

function usar(estado) {
  app.estado = estado;
  app.estoque = estoque(estado);
  const extras = estado.camisasExtras.map((c) => ({ id: c.id, nome: c.nome, categoria: "Outros", preco: c.preco, fotos: [{ rotulo: "Frente", src: c.foto }] }));
  const conhecidas = [...extras, ...CAMISAS].map((c) => ({ ...c, preco: estado.precos[c.id] ?? c.preco }));
  porId = new Map(conhecidas.map((c) => [c.id, c]));
  const antigas = new Set([...app.estoque.keys()].map((k) => lerChave(k).camisa).filter((id) => !porId.has(id)));
  app.camisas = [...conhecidas, ...[...antigas].map(app.camisa)];
  desenhar();
}

function desenhar() {
  const main = document.querySelector("main");
  main.replaceChildren(ABAS[aba][1].montar(app));
  main.dataset.pronto = "";
  document.querySelector("#lembretes").replaceChildren(...[lembrete(app)].filter(Boolean));
  document.querySelector(".abas").replaceChildren(...Object.entries(ABAS).map(([nome, [rotulo]]) =>
    el("button", { type: "button", "aria-current": nome === aba ? "page" : null, onClick: () => app.irPara(nome) }, rotulo)));
}

try {
  usar(await carregar());
  document.querySelector("#abrir-ajustes").addEventListener("click", () => abrirAjustes(app));
} catch (e) {
  console.warn(e);
  document.querySelector("main").append(el("p", { class: "vazio" }, "Não consegui abrir os dados guardados neste navegador. Feche a navegação anônima, se estiver nela, e recarregue a página."));
}
