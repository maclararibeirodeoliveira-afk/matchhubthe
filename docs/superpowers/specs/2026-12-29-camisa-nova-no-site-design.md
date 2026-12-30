# Camisa nova do painel no catálogo dos clientes

Aprovado pela dona em 29/12/2026. **(proposta)** marca o que foi decidido por quem escreveu.

**Para que serve:** adicionar uma camisa uma vez só, no painel, e ela aparecer também no catálogo do site.

## Jeitos considerados

1. **Chave do GitHub no painel (escolhido):** o painel grava direto no repositório do site. Sem custo nem servidor; a chave fica no aparelho.
2. **Pedir pelo chat:** sem chave, mas depende de uma conversa a cada camisa.
3. **Sistema com login e servidor:** mais protegido, porém mais uma conta para manter e possível custo.

## O que faz

- **Camisa nova** pede nome, preço, categoria, foto da frente, foto das costas (opcional) e "Mostrar no site?". Com o site conectado, a resposta é obrigatória; sem conexão, vale "Não" **(proposta)**.
- Com "Sim", ela entra no painel e no topo do catálogo **(proposta)**, com foto, tamanhos e botão do WhatsApp. O preço vai junto, mas fica escondido, porque o catálogo hoje esconde o preço de todas.
- **Editar** muda os dados e as fotos, e põe ou tira do site. **Tirar do site** mantém a camisa e o estoque no painel.
- Se o envio falhar, a camisa fica no painel, com aviso, e dá para tentar de novo.
- Só vão para o site nome, preço, categoria e fotos. As 131 camisas atuais não mudam.

## Chave

- Só aceita chave restrita (`github_pat_`), criada para um único repositório, com permissão de gravar conteúdo.
- Fica só no aparelho, separada dos registros: não vai na cópia, no GitHub nem aparece na tela. "Desconectar" a apaga do aparelho.
- O painel só pode se comunicar com o próprio site, as fontes e `api.github.com` (regra de segurança na página) **(proposta)**.

## Como funciona

- `catalogo/novas.js` guarda a lista (`window.CAMISAS_NOVAS = [...]`) e `catalogo/novas/` as fotos. O catálogo lê a lista antes de ligar busca, favoritas e pedidos. Sem a lista, funciona como hoje.
- Cada envio é uma gravação única (fotos e lista juntas) sobre a versão mais nova; se o site mudou no meio, refaz. Lista ilegível nunca é sobrescrita.
- Cada camisa tem um código sorteado, para um painel novo não trocar a camisa de um antigo.

## Limites

Precisa de internet para enviar. O site demora alguns minutos para mostrar. Fotos retiradas somem do site, mas continuam no histórico público do GitHub.

## Testes

GitHub simulado: enviar, editar, tirar, chave recusada, sem internet, mudança no meio, lista ilegível. Catálogo: sem lista (131 camisas), com camisa nova (busca, categoria, pedido, nome com sinais de HTML). O envio real é testado com a chave da dona, depois de publicar.
