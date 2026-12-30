# EstoqueMatch: desenho do painel

Itens marcados com **(proposta)** foram decididos por quem escreveu, não pela dona da loja.

## Para que serve

Painel interno da MATCH HUB THE para saber o que há para vender, o que repor e quanto sobra de verdade. O foco é o estoque; gastos e lucro se ligam a ele.

- **Quem usa:** só a dona da loja, em um aparelho, sem senha. Pensado primeiro para o celular **(proposta)**.
- **Dá certo se:** registrar uma venda comum leva poucos toques, e o estoque e o lucro batem com a realidade.
- **Dá errado se:** os números da loja ficarem públicos, os dados sumirem sem aviso ou o lucro ignorar algum custo.

## Jeitos considerados

1. **Pasta nova no GitHub atual (escolhido).** Abre por link no celular e aproveita as fotos. Quem achar o link vê só um painel vazio.
2. **GitHub separado.** Endereço próprio, mas repete fotos e são dois projetos para manter.
3. **Arquivo no computador.** Nada na internet, mas ruim no celular.

Também foi descartado o acesso com e-mail e senha em vários aparelhos: a dona preferiu um aparelho só.

## Limites

- O repositório é público. Nenhum dado da loja (quantidade, custo, venda, gasto) pode ir para ele. Fica tudo no navegador do aparelho.
- O painel fica em `estoquematch/`. O site e o catálogo não mudam e não ganham link para ele. O painel pede aos buscadores para não aparecer nas buscas **(proposta)**.
- No iPhone, o Safari pode apagar dados de sites que ficam 7 dias sem uso. O ícone na tela inicial evita isso, mas guarda os dados separado do Safari. Por isso o painel orienta a criar o ícone **antes** do primeiro registro **(proposta)**.
- Mesma aparência do site: fundo escuro, verde neon e as mesmas letras. Textos em português e valores em reais.

## As camisas

- Já vêm as 131 camisas do catálogo pronto (a página aberta, não só o código, porque parte é montada ao abrir), com nome, categoria, preço e todas as fotos: frente, costas, manga longa e feminina, quando houver.
- As fotos embutidas na página viram arquivos em `estoquematch/fotos/`. As que já são arquivos são usadas de `catalogo/`.
- O estoque conta cada combinação de **camisa + tamanho (P, M, G, GG) + manga (curta/longa) + versão (masculina/feminina)**.
- **Adicionar camisa**, com nome, preço e foto, para novidades **(proposta)**. Camisas novas no catálogo não entram sozinhas no painel. Também dá para mudar o preço de uma camisa no painel, sem mudar o site.

## Telas

Quatro abas embaixo (Estoque, Vendas, Gastos, Lucro) e uma engrenagem para Ajustes **(proposta)**.

```
 ESTOQUEMATCH                      [engrenagem]
 Em estoque 42 · Acabando 5 · A pagar R$ 35,00
 [ buscar time...            ] [categorias]
 ----------------------------------------------
 [foto]  FLAMENGO 26/27              R$ 139,00
         P 2   M 0   G 3   GG 1
         [ Vendi ]   [ Chegou ]
 ----------------------------------------------
  Estoque     Vendas     Gastos     Lucro
```

### Estoque

- Busca, categorias e filtros "Tenho", "Acabando" e "Todas". Abre em "Todas" enquanto não houver estoque e em "Tenho" depois **(proposta)**.
- O cartão soma as versões por tamanho. Ao tocar nele, aparecem as fotos, cada combinação e o histórico.
- **Acabando:** combinação que já teve estoque e agora tem 1 ou 0. O limite muda em Ajustes **(proposta)**.
- **Estoque inicial:** o que a loja já tem, com quantidade e custo por unidade. Não conta como gasto nem dívida **(proposta)**.
- **Corrigir:** aumento entra pelo custo médio atual, ou pede o custo se não houver. Redução sai pelo custo médio e aparece como perda no lucro **(proposta)**.

### Chegou (compra para estoque)

- Uma compra pode ter várias camisas. Cada linha tem combinação, quantidade e custo por unidade.
- Frete do fornecedor: um valor por compra, dividido igualmente entre as unidades.
- Informa quanto já pagou. O restante vai para "A pagar". O padrão é tudo pago.

### Vendi

- Escolhe a combinação disponível. Preço e embalagem já vêm preenchidos e podem mudar (desconto, personalização).
- Campos opcionais: **paguei de entrega**, **cobrei de entrega** e **taxa do cartão (proposta, porque a loja aceita cartão)**.
- Mostra o lucro antes de confirmar. Sem estoque, não vende: oferece registrar como encomenda.

### Encomenda

- Conta em vendas e lucro na data da venda, sem mexer no estoque.
- O custo é **já paguei + falta pagar** ao fornecedor. O lucro desconta o total desde o início. O frete do fornecedor entra nesses valores **(proposta)**.
- Os outros campos são iguais aos da venda comum.

### Vendas

- Lista por mês, com vendas e encomendas.
- **Desfazer** apaga um registro errado e devolve a camisa ao estoque.
- **Devolução:** retira o preço da camisa das vendas e pergunta se ela voltou. Se voltou, entra no estoque pelo custo que tinha, mesmo sendo encomenda; se não, o custo vira perda. Embalagem, entrega e taxa continuam como custo. A entrega cobrada também sai, a menos que a dona marque que não devolveu. Tudo conta no mês da devolução **(proposta)**.

### Gastos

- **A pagar ao fornecedor:** compras e encomendas em aberto. "Paguei" aceita o total ou uma parte e não muda o lucro.
- **Outros gastos:** data, descrição e valor, como anúncio.
- **Saiu no mês:** pagamentos ao fornecedor, entregas, taxas e outros gastos, pela data de cada pagamento. Embalagem não entra, por ser um valor estimado por venda.
- Aviso para não lançar a compra de embalagem em "Outros gastos", pois já é descontada em cada venda.

### Lucro

Por mês, com a conta aberta linha por linha:

```
  Vendas + entregas cobradas
- custo das camisas vendidas
- embalagens
- entregas pagas
- taxas de cartão
- outros gastos
- perdas
= LUCRO DO MÊS
```

Mostra também o valor parado em estoque. Uma nota explica que comprar camisa não reduz o lucro: o custo entra quando ela é vendida.

### Ajustes

Valor da embalagem, limite de "Acabando", **Salvar cópia** e **Restaurar cópia**.

## Regras das contas

- Valores guardados em centavos inteiros. As sobras da divisão do frete são distribuídas de 1 em 1 centavo, sem perder nada.
- Custo médio por combinação **(proposta)**: soma do valor em estoque dividida pela quantidade. A última unidade leva o que restar.
- Venda guarda preço, custo e embalagem do momento. Mudanças futuras não alteram vendas antigas.
- Estoque nunca fica negativo. Desfazer uma compra cujas camisas já saíram é bloqueado, com explicação. Desfazer uma venda devolve o custo que ela tinha.
- Todo registro tem data, hoje por padrão, e pode ser retroativo. O estoque segue a ordem em que foi registrado; a data só define o mês.

## Segurança dos dados

- **Salvar cópia** gera um arquivo com tudo, inclusive fotos adicionadas, para guardar no Drive ou enviar pelo WhatsApp. O painel avisa que o arquivo tem os números da loja.
- Lembrete quando a última cópia tiver mais de 7 dias e houver registros novos.
- **Restaurar** confere o arquivo, mostra a data e o que contém, e pede confirmação antes de substituir tudo. Arquivo inválido não altera nada.
- Se não conseguir salvar, o painel avisa e não finge que registrou.

## Fora desta versão

Baixa automática pelo site, pagamento online, uso em vários aparelhos, senha, mostrar o estoque aos clientes, rastreio, dados de clientes e uso sem internet.

## Fica com quem constrói

Organização dos arquivos, forma de guardar no navegador (com espaço para fotos e pedido de armazenamento permanente) e detalhes visuais. As contas ficam separadas das telas e têm testes automáticos, incluindo: divisão do frete, custo médio, venda, encomenda parcialmente paga, entregas, devolução, desfazer e cópia/restauração. Antes de publicar, conferir as 131 camisas e suas fotos, e testar em tela de celular.
