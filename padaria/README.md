# Padaria

Registro de vendas, estoque, margem e caixa para padaria. Roda no navegador do Windows e do Android, instala como aplicativo, vende sem internet e usa uma planilha do Google Drive como base de dados. Cada pessoa entra com usuário e senha, e toda alteração fica registrada com o nome de quem fez. Não tem servidor nem mensalidade.

## Começar

1. **Abrir.** Entre em `https://baltha.com.br/padaria/` com o Chrome ou o Edge. A opção "Ver com dados de exemplo" mostra tudo funcionando com uma padaria inventada.
2. **Criar a padaria.** Em "Começar a minha padaria", informe o nome da casa, o seu nome, o usuário e a senha. Quem cria é o primeiro administrador. Anote o código de recuperação que aparece em seguida: ele devolve o acesso se a senha for esquecida.
3. **Instalar.** No Windows, use o ícone de instalar no fim da barra de endereço. No Android, toque nos três pontos do Chrome e em Adicionar à tela inicial ou Instalar aplicativo.
4. **Ligar a planilha.** Em Ajustes > Planilha, o passo a passo é feito uma vez só, de preferência no computador: criar a planilha, colar o código, executar `instalar`, publicar como App da Web e colar o endereço.
5. **Ligar os outros aparelhos.** Aponte a câmera para o QR code que aparece em Ajustes > Planilha.
6. **Cadastrar a equipe.** Em Ajustes > Equipe, crie um acesso por pessoa. O aplicativo dá um código de primeiro acesso, e a pessoa escolhe a própria senha ao entrar.
7. **Conferir antes da primeira venda.** Logo, custo de cada produto, margem mínima, taxas da maquininha e saldo de partida do fluxo de caixa.

Também funciona aberto direto da pasta (`index.html`), em um computador só, sem convite para outros aparelhos e sem atualização automática.

## O que cada tela faz

| Tela | Função |
| --- | --- |
| Entrar | Usuário e senha, com e sem internet. Mostra a logo e as pessoas que já usaram o aparelho |
| Vender | Busca por nome, código ou código de barras, etiqueta de balança, venda por unidade, por peso ou por valor ("R$ 5 de pão"), desconto com aviso de margem, pagamento em várias formas, Pix com QR code, fiado, cupom |
| Produtos | Preço, descrição, custo, margem calculada, preço sugerido, margem mínima própria, estoque mínimo, histórico de preços e etiquetas para a vitrine |
| Estoque | Posição, entrada de compra com custo médio, produção, perda, contagem, lista de compras |
| Caixa | Abertura, sangria, suprimento, despesa paga com o dinheiro da gaveta, fiado recebido no balcão, conferência no fechamento (quem é Usuário conta o dinheiro antes de ver quanto deveria haver), aviso quando ficou aberto de um dia para o outro |
| Financeiro | Contas a pagar e a receber, repetição mensal, fiado por cliente |
| Relatórios | Resultado, fluxo de caixa com previsão, mais vendidos, estoque, vendas (também por pessoa) e alterações, para imprimir, salvar em PDF ou exportar |
| Ajustes | Dados e logo da casa, margem, pagamentos, impressora, equipe, planilha, cópia de segurança |

## Quem pode o quê

| | Usuário | Administrador |
| --- | --- | --- |
| Vender, imprimir e reimprimir cupom | Sim | Sim |
| Abrir, movimentar e fechar o caixa do aparelho | Sim | Sim |
| Lançar produção e perda | Sim | Sim |
| Anotar e receber fiado, pagar despesa miúda da gaveta | Sim | Sim |
| Desconto abaixo da margem mínima, cancelar venda | Com autorização | Sim |
| Compra e contagem de estoque | Com autorização | Sim |
| Ver custo, margem, financeiro e relatórios | Não | Sim |
| Mudar preços, produtos, equipe, ajustes e planilha | Não | Sim |

"Com autorização" pede, na hora, a senha de um administrador, e os dois nomes ficam registrados.

- **Tela parada.** Depois de 15 minutos sem uso, o aparelho pede a senha de novo. O tempo muda em Ajustes > Equipe.
- **Senha esquecida, Usuário.** Um administrador dá um código novo em Ajustes > Equipe.
- **Senha esquecida, administrador.** Na tela de entrada, "Esqueci a senha" aceita o código de recuperação, que aparece uma vez só, quando a pessoa cria a senha dela. Se outra pessoa der um código de acesso novo, o de recuperação antigo deixa de valer e vem outro. Sem ele, a planilha tem o menu Padaria > Recuperar o acesso de um administrador.
- **Alguém saiu da equipe.** Desligue o acesso em Ajustes > Equipe. O que a pessoa fez continua no histórico.

## O que fica registrado

Relatórios > Alterações mostra o que mudou, o valor antes e depois, quem fez, quando, em que aparelho e quem autorizou. Entram preços e cadastro de produtos, compra, contagem, produção e perda, contas, caixa, cancelamentos, descontos abaixo da margem, equipe e ajustes. A venda comum não aparece ali porque já leva o nome de quem vendeu. O que for mudado à mão na planilha entra com o nome "Planilha".

## Pão por unidade ou por peso

Cada produto tem a própria unidade de venda: `un`, `kg` ou outra. Para vender pão por unidade, use `un` e ligue "Perguntar a quantidade na venda". Ao tocar no produto aparecem os botões de quantidade e a opção por valor.

**Atenção ao pão francês.** O aplicativo permite, mas a regra que trata da venda dele é federal, não de um estado: a [Portaria Inmetro 181/2021](https://conjur.com.br/2021-abr-24/portaria-inmentro-proibe-venda-pao-frances-unidade/) manda vender o pão francês, ou de sal, por peso, com o preço do quilo à vista perto do balcão em dígitos de pelo menos 5 cm. Os outros pães não estão no texto dela. Confirme com o órgão de pesos e medidas do seu estado antes de decidir. Para mudar depois, basta trocar a unidade e o preço no cadastro.

## A planilha

| Aba | Quem alimenta |
| --- | --- |
| Produtos, Financeiro, Formas de pagamento, Categorias, Configurações | O aplicativo ou a mão |
| Usuários | O aplicativo. A mão, só o nome, o perfil e se está ativo |
| Vendas, Itens vendidos, Movimentos, Caixa, Alterações | Só o aplicativo. Consulte e filtre à vontade, mas não edite |

- Para cadastrar pela planilha, preencha uma linha nova em Produtos. Código e identificação são criados na próxima sincronização.
- Porcentagem pode ser escrita como 40 ou 40%, e unidade como kg ou quilo. O aplicativo entende e padroniza.
- Mudar a coluna Estoque acerta o saldo, e a diferença fica registrada em Movimentos.
- Colunas podem mudar de lugar e outras podem ser acrescentadas. As que começam com `_` são do sistema e ficam ocultas.
- Mudanças feitas à mão chegam em até três minutos aos aparelhos com o aplicativo aberto, ou na hora pelo botão Sincronizar, em Ajustes > Planilha.

## Como funciona

Cada aparelho guarda uma cópia completa dos dados e registra tudo como uma lista de operações (venda, cancelamento, movimento de estoque, conta). Com internet, a lista vai para o script da planilha (`planilha/Codigo.gs`), que aplica cada operação uma única vez e devolve o que os outros fizeram. Sem internet, a lista espera. O script roda na conta Google dona da planilha, dentro do limite gratuito.

Depois que existe um administrador, cada operação vai assinada por quem fez. O script confere a assinatura e o perfil, e recusa o que a pessoa não pode fazer, mesmo que o aparelho tenha sido adulterado. Cada registro vale uma vez só: uma cópia reenviada depois não muda nada. O único caso em que a planilha aceita e marca, em vez de recusar, é o desconto abaixo da margem que o aparelho não avisou: a venda já aconteceu, então entra, e o histórico mostra que não houve autorização. Senhas nunca vão para a planilha: ela guarda só o necessário para conferir a assinatura.

Um aparelho que ficou sem internet pode entregar registros assinados com uma senha que já mudou, ou de quem já saiu da equipe. Nesse caso só entra o trabalho do balcão: venda, estoque, caixa e fiado. Preço, cadastro, equipe, contas e ajustes precisam da senha de hoje. O que a planilha recusa fica guardado no aparelho, com o motivo, e um administrador autoriza ou descarta.

Cada aparelho tem o próprio caixa e uma letra na numeração das vendas (A-0001, B-0001), por isso dois podem vender ao mesmo tempo sem repetir número.

## Segurança

- Quem tem o link de convite ou a chave consegue baixar os dados. Mostre só para a equipe. Para mudar qualquer coisa, precisa também de usuário e senha.
- Se o link vazar, ou se alguém que usava o próprio celular sair da equipe, use Ajustes > Planilha > Trocar chave ou endereço e refaça o convite nos outros aparelhos. As vendas que esperam envio não se perdem.
- Cada aparelho guarda uma cópia dos dados para funcionar sem internet. Quem é Usuário não vê custo nem relatório na tela, mas quem entende de computador consegue ler o que está no próprio aparelho. Ligue só aparelhos de confiança.
- Quem abre a planilha pelo Google passa por fora do aplicativo. Compartilhe a planilha só com quem administra.
- A planilha confere quem fez e o que a pessoa pode fazer. Duas coisas ela recebe como o aparelho informou: de qual aparelho veio o registro e quanto deveria haver na gaveta no fechamento.
- Troque senhas com internet. Sem ela, o dado que a planilha usa para conferir a assinatura nova espera guardado no aparelho até ele se conectar.
- A chave fica no código da planilha e nos aparelhos ligados. Ela nunca entra neste repositório, que é público.
- Sem a planilha ligada, os dados existem só no aparelho: baixe uma cópia toda semana em Ajustes > Aparelho. Em um aparelho novo, a primeira tela tem "Restaurar uma cópia".

## Impressão

| Modo | Quando usar |
| --- | --- |
| Janela de impressão | Qualquer impressora instalada no Windows ou no Android |
| Direto na térmica (ESC/POS) | Impressora de cupom por cabo ou Bluetooth, no Chrome ou no Edge |
| RawBT | Impressora Bluetooth no Android, pelo aplicativo RawBT |

Cupom em bobina de 80 ou 58 mm, com a logo da padaria. Relatórios em A4. Etiquetas de preço para a vitrine em três tamanhos, em Produtos > Etiquetas. O cupom não é documento fiscal.

## Limites

- Não emite NFC-e.
- O custo da produção própria é digitado. Não há ficha técnica que baixe farinha e fermento a cada fornada.
- O Pix aparece com o valor, mas o sistema não consulta o banco. Confira o recebimento antes de entregar.
- Cada aparelho recebe os últimos 400 dias de vendas ao ser ligado. O histórico completo fica na planilha.
- Clientes do fiado são identificados pelo nome digitado, sem limite por cliente.
- A venda é cancelada inteira. Não há devolução de parte dos itens.
- Não controla encomendas com data de entrega e sinal, nem validade de lote.
- Em conta de empresa (Google Workspace), a administração pode bloquear a opção "Qualquer pessoa" na publicação. Nesse caso, crie a planilha em uma conta comum.

## Mexer no código

Sem dependências e sem etapa de compilação.

- `assets/regras.js`: contas de venda, margem, estoque, resultado, fluxo e mais vendidos. No fim, o trecho ACESSO diz quem pode o quê e o que vai para o histórico. Ele é copiado igual em `planilha/Codigo.gs`, e um teste confere.
- `assets/dados.js`, `assets/banco.js`, `assets/sincronia.js`: cópia local, fila e conversa com a planilha.
- `assets/senha.js`, `assets/acesso.js`: senha, assinatura, sessão e pessoas.
- `assets/telas/`: uma tela por arquivo. `entrar.js` é a porta, `equipe.js` as pessoas e `etiquetas.js` as etiquetas de preço.
- `assets/logo.js`: apara, reduz e converte a imagem da logo.
- `assets/impressao.js`: cupom, A4, etiquetas e ESC/POS.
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
