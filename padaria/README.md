# Padaria

Registro de vendas, estoque, margem e caixa para padaria. Roda no navegador do Windows e do Android, instala como aplicativo, vende sem internet e usa uma planilha do Google Drive como base de dados. Não tem servidor nem mensalidade.

## Começar

1. **Abrir.** Entre em `https://baltha.com.br/padaria/` com o Chrome ou o Edge. A opção "Ver com dados de exemplo" mostra tudo funcionando com uma padaria inventada.
2. **Instalar.** No Windows, use o ícone de instalar no fim da barra de endereço. No Android, toque nos três pontos do Chrome e em Adicionar à tela inicial ou Instalar aplicativo.
3. **Ligar a planilha.** Em Ajustes > Planilha, o passo a passo é feito uma vez só, de preferência no computador: criar a planilha, colar o código, executar `instalar`, publicar como App da Web e colar o endereço.
4. **Ligar os outros aparelhos.** Aponte a câmera para o QR code que aparece em Ajustes > Planilha.
5. **Conferir antes da primeira venda.** Custo de cada produto, margem mínima, taxas da maquininha, saldo de partida do fluxo de caixa e PIN da gerência.

Também funciona aberto direto da pasta (`index.html`), em um computador só, sem convite para outros aparelhos e sem atualização automática.

## O que cada tela faz

| Tela | Função |
| --- | --- |
| Vender | Busca por nome, código ou código de barras, etiqueta de balança, venda por peso, desconto com aviso de margem, pagamento em várias formas, Pix com QR code, fiado, cupom |
| Produtos | Preço, descrição, custo, margem calculada, preço sugerido, margem mínima própria, estoque mínimo |
| Estoque | Posição, entrada de compra com custo médio, produção, perda, contagem, lista de compras |
| Caixa | Abertura, sangria, suprimento, despesa paga com o dinheiro da gaveta, fiado recebido no balcão, conferência no fechamento, aviso quando ficou aberto de um dia para o outro |
| Financeiro | Contas a pagar e a receber, repetição mensal, fiado por cliente |
| Relatórios | Resultado, fluxo de caixa com previsão, mais vendidos, estoque e vendas, para imprimir, salvar em PDF ou exportar |
| Ajustes | Dados da casa, margem, pagamentos, impressora, planilha, PIN, cópia de segurança |

## A planilha

| Aba | Quem alimenta |
| --- | --- |
| Produtos, Financeiro, Formas de pagamento, Categorias, Configurações | O aplicativo ou a mão |
| Vendas, Itens vendidos, Movimentos, Caixa | Só o aplicativo. Consulte e filtre à vontade, mas não edite |

- Para cadastrar pela planilha, preencha uma linha nova em Produtos. Código e identificação são criados na próxima sincronização.
- Porcentagem pode ser escrita como 40 ou 40%, e unidade como kg ou quilo. O aplicativo entende e padroniza.
- Mudar a coluna Estoque acerta o saldo, e a diferença fica registrada em Movimentos.
- Colunas podem mudar de lugar e outras podem ser acrescentadas. As que começam com `_` são do sistema e ficam ocultas.
- Mudanças feitas à mão chegam em até três minutos aos aparelhos com o aplicativo aberto, ou na hora pelo botão Sincronizar, em Ajustes > Planilha.

## Como funciona

Cada aparelho guarda uma cópia completa dos dados e registra tudo como uma lista de operações (venda, cancelamento, movimento de estoque, conta). Com internet, a lista vai para o script da planilha (`planilha/Codigo.gs`), que aplica cada operação uma única vez e devolve o que os outros fizeram. Sem internet, a lista espera. O script roda na conta Google dona da planilha, dentro do limite gratuito.

Cada aparelho tem o próprio caixa e uma letra na numeração das vendas (A-0001, B-0001), por isso dois podem vender ao mesmo tempo sem repetir número.

## Segurança

- Quem tem o link de convite ou a chave consegue ler e mudar os dados. Mostre só para a equipe.
- Se o link vazar ou alguém sair da equipe, use Ajustes > Planilha > Trocar chave ou endereço e refaça o convite nos outros aparelhos. As vendas que esperam envio não se perdem.
- O PIN separa balcão e gerência na tela. É uma tranca de balcão, não um cofre.
- A chave fica no código da planilha e nos aparelhos ligados. Ela nunca entra neste repositório, que é público.
- Sem a planilha ligada, os dados existem só no aparelho: baixe uma cópia toda semana em Ajustes > Segurança.

## Impressão

| Modo | Quando usar |
| --- | --- |
| Janela de impressão | Qualquer impressora instalada no Windows ou no Android |
| Direto na térmica (ESC/POS) | Impressora de cupom por cabo ou Bluetooth, no Chrome ou no Edge |
| RawBT | Impressora Bluetooth no Android, pelo aplicativo RawBT |

Cupom em bobina de 80 ou 58 mm. Relatórios em A4. O cupom não é documento fiscal.

## Limites

- Não emite NFC-e.
- O custo da produção própria é digitado. Não há ficha técnica que baixe farinha e fermento a cada fornada.
- O Pix aparece com o valor, mas o sistema não consulta o banco. Confira o recebimento antes de entregar.
- Cada aparelho recebe os últimos 400 dias de vendas ao ser ligado. O histórico completo fica na planilha.
- Clientes do fiado são identificados pelo nome digitado.
- Em conta de empresa (Google Workspace), a administração pode bloquear a opção "Qualquer pessoa" na publicação. Nesse caso, crie a planilha em uma conta comum.

## Mexer no código

Sem dependências e sem etapa de compilação.

- `assets/regras.js`: contas de venda, margem, estoque, resultado, fluxo e mais vendidos.
- `assets/dados.js`, `assets/banco.js`, `assets/sincronia.js`: cópia local, fila e conversa com a planilha.
- `assets/telas/`: uma tela por arquivo.
- `assets/impressao.js`: cupom, A4 e ESC/POS.
- `planilha/Codigo.gs`: script da planilha. Ao mudar, publique de novo em cada planilha ligada.
- `sw.js`: guarda o aplicativo para abrir sem internet.

Depois de mudar qualquer arquivo, com Node 22 ou mais novo:

```
node testes/versao.js
TZ=America/Sao_Paulo node --test "testes/*.test.js"
```

O primeiro atualiza a versão que os aparelhos instalados baixam. O segundo roda os testes, que usam uma planilha do Google simulada em memória.

## Licenças de terceiros

Fontes Barlow Condensed e Public Sans, SIL Open Font License 1.1 (`assets/fontes`). Ícones Lucide, licença ISC (`assets/LICENCA-Lucide.txt`). Gerador de QR code de Kazuhiko Arase, licença MIT (`assets/qrcode.js`).
