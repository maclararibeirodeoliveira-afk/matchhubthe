# EstoqueMatch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel de estoque, gastos e lucro da MATCH HUB THE, em `estoquematch/`, com as 131 camisas do catálogo.

**Architecture:** Página estática sem servidor. Os dados são uma lista de registros (compra, venda etc.) no IndexedDB; estoque, dívida e lucro são sempre calculados a partir dela por funções puras, separadas das telas.

**Tech Stack:** HTML, CSS e JavaScript (módulos ES) sem bibliotecas; `node --test` (Node 24) para as contas; Python 3 e Edge headless para extrair o catálogo; `playwright-core` com `channel: "msedge"`, instalado fora do repositório, para testar telas.

**Spec:** `docs/superpowers/specs/2026-12-29-estoquematch-design.md`

## Global Constraints

- Nenhum dado real da loja no repositório; testes usam só números inventados.
- `index.html` e `catalogo/` não mudam. Nenhum link do site para o painel. `<meta name="robots" content="noindex">`.
- Dinheiro sempre em centavos inteiros. Estoque nunca negativo.
- Combinação: camisa + tamanho (P, M, G, GG) + manga (curta/longa) + versão (masculina/feminina).
- Textos em português; valores como `R$ 139,00`. Cores e fontes iguais às do catálogo (`--ink #050706`, `--panel #0c110e`, `--line #1c2620`, `--neon #6dff4a`; Big Shoulders Display, Barlow, IBM Plex Mono).
- Celular primeiro (390 px), sem rolagem lateral, botões com pelo menos 44 px.
- Trabalhar no branch `estoquematch`. Não enviar ao GitHub sem o ok da dona.

## Review Focus

1. Valor digitado como `139`, `139,9`, `139.90` ou `1.390,50`: entende certo; texto inválido é recusado, nunca vira zero (Tarefa 2).
2. Dois toques rápidos em "Confirmar": registra uma venda só (Tarefa 6).
3. Venda depois das 21h em Teresina: usa a data local, não a do dia seguinte em UTC (Tarefa 2).
4. Painel aberto em duas abas: a segunda não apaga o que a primeira salvou (Tarefa 4).
5. Nome de camisa ou gasto com `<`, `&` ou aspas: aparece como texto (Tarefa 5).

## Arquivos

| Arquivo em `estoquematch/` | Responsabilidade |
|---|---|
| `index.html`, `estilo.css`, `app.webmanifest`, `icone.png` | Estrutura, aparência e ícone |
| `js/camisas.js`, `fotos/` | Catálogo gerado; não editar à mão |
| `js/formato.js` | Dinheiro e datas |
| `js/contas.js` | Todas as regras de estoque e lucro |
| `js/guardar.js`, `js/copia.js` | IndexedDB; cópia e restauração |
| `js/app.js`, `js/ui.js` | Estado, abas, janelas e elementos comuns |
| `js/telas/{estoque,vendas,gastos,lucro,ajustes}.js` | Uma tela por arquivo |
| `ferramentas/gerar_camisas.py` | Extrai o catálogo |
| `testes/*.test.js`, `testes/telas.mjs` | Contas; telas no Edge |

---

### Task 1: Camisas e fotos

**Files:** Create `ferramentas/gerar_camisas.py`, `js/camisas.js`, `fotos/`; Test `testes/camisas.test.js`

**Interfaces:** Produces `CAMISAS: {id, nome, categoria, preco, fotos: {rotulo, src}[]}[]`. `id` é o nome em minúsculas, sem acento, com hífens. `src` é relativo a `estoquematch/`.

- [ ] **Step 1:** Teste que falha: 131 camisas; ids únicos; 108 com `preco === 13900` e 23 com `15990`; categorias só entre Brasileiros, Europeus, Seleções, NBA, NFL, F1 e Outros; toda camisa com ao menos 1 foto; todo `src` existe no disco; `chelsea-26-27` tem foto `Feminina` e `arsenal-26-27` tem `Manga longa`; nenhum `src` começa com `data:`.
- [ ] **Step 2:** `node --test estoquematch/testes/camisas.test.js` → FAIL (módulo não existe).
- [ ] **Step 3:** Script recebe a URL do catálogo local, lê a página pronta com Edge `--dump-dom` e usa `data-nome`, `.price`, `.thumb`, `.foto`, `data-manga` e `data-fem`. Foto embutida vira `fotos/<id>-<n>.jpg` (sem repetir conteúdo igual); as demais apontam para `../catalogo/...`. A categoria segue a regra do filtro do próprio catálogo.
- [ ] **Step 4:** Rodar o script e o teste → PASS. Conferir visualmente uma folha com todas as fotos principais e nomes.
- [ ] **Step 5:** Commit.

### Task 2: Dinheiro, datas e entradas de estoque

**Files:** Create `js/formato.js`, `js/contas.js`; Test `testes/formato.test.js`, `testes/estoque.test.js`

**Interfaces:** Produces
- `lerReais(texto): number|null`, `reais(centavos): string`, `hoje(agora = new Date()): "AAAA-MM-DD"` (local)
- `estadoVazio(): Estado` = `{versao: 1, revisao: 0, ajustes: {embalagem: null, limiteAcabando: 1, ultimaCopia: null}, camisasExtras: [], precos: {}, registros: []}`
- `chave({camisa, tam, manga, versao}): string`
- `registrar(estado, registro): Estado` devolve novo estado, preenche `id` e congela custos; lança `ErroConta` com mensagem em português
- `estoque(estado): Map<chave, {qtd, valor, jaTeve}>`, `acabando(estado): chave[]`
- Registros `{id, tipo, data, ...}`: `inicial {itens}`, `compra {itens, frete, pagamentos}`, `correcao {combo, delta, custoUnit?}`; `itens: {combo, qtd, custoUnit}[]`; `pagamentos: {data, valor}[]`

- [ ] **Step 1:** Testes que falham:
  - `lerReais`: `"139"`→13900, `"139,9"`→13990, `"139.90"`→13990, `"1.390,50"`→139050, `"abc"`, `""` e `"-5"`→null.
  - `hoje` às 22h locais de 29/12/2026 → `"2026-12-29"`.
  - Compra de 10 a 7000 com frete 5000 → `{qtd: 10, valor: 75000}`.
  - Frete 100 em 3 unidades → valores somam exatamente o total, com diferença máxima de 1 centavo por unidade.
  - Correção −1 em 3 unidades de valor 10000 → sai 3333, restam 6667. Aumento sem estoque e sem `custoUnit` → erro. Redução além do estoque → erro.
  - `acabando` inclui quem já teve e tem 1 ou 0; ignora quem nunca teve.
  - Quantidade zero, negativa ou fracionada, e pagamento maior que o total → erro.
- [ ] **Step 2:** `node --test estoquematch/testes/` → FAIL.
- [ ] **Step 3:** Implementar. Saída custa `Math.round(valor / qtd)`; a última unidade leva todo o valor restante.
- [ ] **Step 4:** Rodar → PASS. **Step 5:** Commit.

### Task 3: Vendas, dívidas, devolução e lucro

**Files:** Modify `js/contas.js`; Test `testes/vendas.test.js`, `testes/lucro.test.js`

**Interfaces:** Consumes Tarefa 2. Produces
- `venda {combo, preco, custo, embalagem, entregaPaga, entregaCobrada, taxaCartao}`; `encomenda` igual, mais `pagamentos` (`custo` informado); `devolucao {vendaId, voltou, devolveuEntrega}`; `gasto {descricao, valor}`
- `lucroDe(venda): number`, `aPagar(estado): {id, falta}[]`, `pagar(estado, id, valor, data): Estado`, `desfazer(estado, id): Estado`
- `resumoMes(estado, "AAAA-MM"): {vendas, custo, embalagem, entregas, taxas, outros, perdas, lucro, saiu}`

- [ ] **Step 1:** Testes que falham:
  - Venda 13900, custo 7500, embalagem 300 → lucro 6100; com entrega paga 1000 e cobrada 1000 → 6100; com taxa 500 → 5600.
  - Venda sem estoque → erro. Mudar embalagem ou preço depois não altera a venda antiga.
  - Encomenda 13900, custo 7500, pago 4000 → lucro 6100, falta 3500, estoque igual. `pagar` 3500 → falta 0, lucro igual. Pagar acima da dívida → erro.
  - Compra de estoque → lucro do mês 0 e `saiu` igual ao pago. Embalagem não entra em `saiu`.
  - Devolução em janeiro de venda de dezembro: dezembro não muda; janeiro perde preço e, se devolvida, a entrega cobrada. Com `voltou`, o estoque ganha 1 pelo custo da venda e o custo é estornado; sem `voltou`, vira perda e o lucro não desconta o custo duas vezes. Devolver duas vezes → erro.
  - `desfazer`: venda restaura qtd e valor; venda com devolução → erro; entrada (compra, inicial, correção positiva ou devolução) cuja combinação teve saída posterior → erro.
  - Correção negativa aparece em `perdas`; positiva não altera o lucro.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar. **Step 4:** Rodar → PASS. **Step 5:** Commit.

### Task 4: Guardar e copiar

**Files:** Create `js/guardar.js`, `js/copia.js`; Test `testes/copia.test.js`, início de `testes/telas.mjs`

**Interfaces:** Consumes `Estado`. Produces
- `carregar(): Promise<Estado>`, `salvar(estado): Promise<Estado>` (soma 1 a `revisao`; lança `ErroConflito` se a revisão guardada for outra)
- `gerarCopia(estado): string`, `lerCopia(texto): {estado, resumo: {data, registros, camisasExtras}}` (lança em arquivo inválido), `precisaCopia(estado, agora): boolean`

- [ ] **Step 1:** Testes que falham: ida e volta idêntica, inclusive fotos adicionadas; JSON quebrado, outra versão, registro incompleto ou estoque negativo → erro; `precisaCopia` só com mais de 7 dias da última cópia (ou do primeiro registro) e registros novos. No Edge: recarregar mantém os dados; com duas abas, a que está atrasada recebe `ErroConflito` e nada é perdido.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar com banco `estoquematch`, conferindo a revisão e gravando na mesma transação. Pedir `navigator.storage.persist()`. No conflito, a tela recarrega os dados e avisa.
- [ ] **Step 4:** Rodar → PASS. **Step 5:** Commit.

### Task 5: Aparência, navegação e tela Estoque

**Files:** Create `index.html`, `estilo.css`, `app.webmanifest`, `icone.png`, `js/app.js`, `js/ui.js`, `js/telas/estoque.js`; Modify `testes/telas.mjs`

**Interfaces:** Consumes Tarefas 1, 2 e 4. Produces `app.estado`, `app.aplicar(fn: Estado => Estado): Promise<boolean>` (só muda a tela após salvar; mostra o erro se falhar), `ui.el(tag, atributos, ...filhos)` (sempre `textContent`), `ui.janela(titulo, conteudo)`, e cada tela como `montar(app): HTMLElement`.

- [ ] **Step 1:** Testes no Edge a 390 px, que falham: 131 cartões; busca `sao paulo` acha `SÃO PAULO`; filtros e categorias funcionam; totais do topo corretos; abre em "Todas" sem estoque e em "Tenho" com estoque; detalhe mostra fotos, combinações e histórico; camisa extra `<b>A&"` aparece literalmente; falha ao salvar mostra aviso e não muda o total; sem rolagem lateral; console sem erros.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar conforme o desenho da spec. Fotos com `loading="lazy"`. No iPhone fora do ícone, orientar "Compartilhar → Adicionar à Tela de Início" antes do primeiro registro.
- [ ] **Step 4:** Rodar → PASS e olhar capturas em 390 e 1280 px. **Step 5:** Commit.

### Task 6: Registrar

**Files:** Create `js/telas/registrar.js`; Modify `js/telas/estoque.js`, `testes/telas.mjs`

**Interfaces:** Consumes `registrar`, `app.aplicar`, `ui.janela`. Produces `abrirVendi(app, camisa)`, `abrirEncomenda(app, camisa)`, `abrirChegou(app, camisa)`, `abrirInicial(app, camisa)`, `abrirCorrigir(app, combo)`, `abrirNovaCamisa(app)`, `abrirPreco(app, camisa)`.

- [ ] **Step 1:** Testes no Edge que falham: "Chegou" com duas camisas, frete e pagamento parcial atualiza estoque e dívida; "Vendi" traz preço e embalagem, mostra o lucro antes e baixa 1; dois cliques seguidos registram uma vez; sem estoque oferece encomenda; encomenda com pago e falta mostra o custo total; embalagem ainda não definida é pedida na primeira venda e guardada; nova camisa com foto aparece após recarregar; valor inválido mostra erro no campo e não registra.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar. Em "Vendi", só combinações disponíveis; se houver uma, já vem marcada. Foto nova reduzida para no máximo 800 px, em JPEG.
- [ ] **Step 4:** Rodar → PASS. **Step 5:** Commit.

### Task 7: Vendas, Gastos, Lucro e Ajustes

**Files:** Create `js/telas/vendas.js`, `gastos.js`, `lucro.js`, `ajustes.js`; Modify `js/app.js`, `testes/telas.mjs`

**Interfaces:** Consumes `resumoMes`, `aPagar`, `pagar`, `desfazer`, `lucroDe` e Tarefa 4.

- [ ] **Step 1:** Testes no Edge que falham: lista por mês; desfazer pede confirmação e devolve ao estoque; devolução pergunta se voltou e se a entrega foi devolvida; "Paguei" parcial e total; aviso sobre embalagem em Outros gastos; linhas do Lucro somam o total mostrado; valor parado em estoque; ajustes mudam embalagem e limite; salvar cópia, apagar o banco e restaurar traz tudo de volta; restaurar mostra data e conteúdo e pede confirmação; lembrete após 7 dias.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar. A cópia usa o compartilhamento do celular quando existir, senão baixa `estoquematch-AAAA-MM-DD.json`, com aviso de que contém os números da loja.
- [ ] **Step 4:** Rodar → PASS. **Step 5:** Commit.

### Task 8: Conferência final

**Files:** Modify `LEIA-ME.txt` (o que é a pasta, como abrir, salvar cópia e atualizar as camisas)

- [ ] **Step 1:** Rodar todos os testes; `git diff main --stat -- index.html catalogo` deve sair vazio; nenhum dado de teste no painel.
- [ ] **Step 2:** Percorrer em `http://localhost:8000/estoquematch/`: estoque inicial → chegou → vendi → encomenda → paguei → devolução → lucro, comparando com a conta feita à mão.
- [ ] **Step 3:** Commit. A dona testa no computador; publicar só depois do ok.
