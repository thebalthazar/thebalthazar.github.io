# Padaria

Registro de vendas, estoque, margem, caixa e escala da equipe para padaria. Abre no navegador do Windows, do Android e do iPhone, instala como aplicativo, vende sem internet e usa uma planilha do Google Drive como base de dados. Cada pessoa entra com usuário e senha, e toda alteração fica registrada com o nome de quem fez. Não tem servidor nem mensalidade.

## Manuais

- [Manual do administrador](manual/manual-do-administrador.pdf): instalar, cadastrar as pessoas e cuidar da padaria.
- [Manual do usuário](manual/manual-do-usuario.pdf): vender, cuidar do caixa e anotar encomendas.

O mesmo texto está no aplicativo, no menu Ajuda, que abre no assunto da tela em que a pessoa estava.

## Começar

São três peças, todas gratuitas: a página da padaria entrega o aplicativo, cada aparelho guarda uma cópia dos dados e vende, e a planilha junta tudo no Google Drive. Os aparelhos conversam direto com a planilha. Nenhum dado passa pela página.

1. **Montar o arquivo.** `node testes/pacote.js ../entrega` cria `padaria-site.zip`, com o aplicativo e os manuais.
2. **Pôr na internet.** No [Netlify](https://app.netlify.com/drop), arraste o arquivo, torne a página pública e troque o nome sorteado pelo da padaria. Decida o nome antes de instalar nos aparelhos: se o endereço mudar, cada um precisa ser instalado e ligado de novo.
3. **Criar a padaria.** Abra o endereço, toque em "Começar a minha padaria" e informe o nome da casa, o seu nome, o usuário e a senha. Quem cria é o primeiro administrador. Anote o código de recuperação que aparece em seguida.
4. **Ligar a planilha.** Em Ajustes > Planilha, o passo a passo é feito uma vez só, no computador.
5. **Instalar nos outros aparelhos.** Aponte a câmera para o QR code de Ajustes > Planilha. O aplicativo mostra o caminho de cada aparelho.
6. **Cadastrar os funcionários.** No menu Funcionários, cadastre cada pessoa, com o acesso, o horário e se pode fazer sangria. O aplicativo dá um código de primeiro acesso, e a pessoa escolhe a própria senha ao entrar.
7. **Conferir antes da primeira venda.** Custo dos produtos, margem mínima, taxas da maquininha, chave Pix, impressora, contagem inicial e saldo de partida do fluxo de caixa.

O passo a passo com fotos está no manual do administrador.

### Onde publicar

| Serviço | Uso por um negócio | Observação |
| --- | --- | --- |
| Netlify | [Permitido no plano gratuito](https://www.netlify.com/solutions/web-applications/) | É o caminho indicado: basta arrastar o arquivo. São [300 créditos por mês](https://www.netlify.com/pricing/), e cada publicação gasta 15 |
| Cloudflare Pages | Descrito como para [projetos pessoais, não críticos para um negócio](https://developers.cloudflare.com/plans/) | Também aceita [arrastar o arquivo](https://developers.cloudflare.com/pages/get-started/direct-upload/) |
| GitHub Pages | [Não é permitido como hospedagem gratuita de um negócio](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Serve para demonstração. No plano gratuito, o código fica público |

O mesmo arquivo funciona em qualquer hospedagem com https. Se a página sair do ar, os aparelhos já instalados continuam vendendo e enviando para a planilha.

Páginas novas do plano gratuito do Netlify levam um [selo do serviço](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/), posto por um script. A regra de segurança desta página só deixa rodar os scripts do próprio aplicativo, e por isso o selo pode não aparecer.

Também funciona aberto direto da pasta (`index.html`), em um computador só, sem convite para outros aparelhos e sem atualização automática.

## O que cada tela faz

| Tela | Função |
| --- | --- |
| Entrar | Usuário e senha, com e sem internet. Mostra a logo e as pessoas que já usaram o aparelho |
| Vender | Busca por nome, código ou leitor de código de barras, etiqueta de balança, venda por unidade, por peso ou por valor ("R$ 5 de pão"), cupom em espera, desconto com aviso de margem, pagamento em várias formas, Pix com QR code, fiado, cupom, segunda via, cancelamento e devolução de parte |
| Encomendas | Dia, hora, recado e sinal, lista do que fazer por dia, entrega que passa pela venda e desconta o sinal |
| Produtos | Preço, descrição, custo, margem calculada, preço sugerido, margem mínima própria, estoque mínimo, promoção com começo e fim, ficha técnica, validade e histórico de preços |
| Etiquetas | Preço de vitrine, plaquinha de promoção em outra cor e etiqueta de embalado, com escolha dos produtos, da quantidade, do tamanho e da cor |
| Estoque | Posição, entrada de compra com custo médio, produção que baixa os ingredientes, perda, contagem, o que está perto de vencer, lista de compras |
| Caixa | Abertura com o dinheiro contado na gaveta, sangria com a senha de quem retira, suprimento, despesa paga na hora, fiado recebido no balcão e fechamento: com quanto começou, o que entrou, o que saiu, com quanto terminou e a diferença (quem é Usuário conta o dinheiro antes de ver quanto deveria haver) |
| Financeiro | Contas a pagar e a receber, repetição mensal, fiado, clientes com limite próprio |
| Relatórios | Resultado, fluxo de caixa com previsão, mais vendidos e quanto produzir, estoque, vendas (também por pessoa) e alterações, para imprimir, salvar em PDF ou exportar |
| Funcionários | Cadastro, acesso, permissão de sangria, horário de trabalho, código de primeiro acesso, o que cada acesso faz e o tempo de tela parada |
| Escala | Quem trabalha em cada dia, com troca, folga, férias e falta, avisos de jornada e a folha da semana ou do mês para o mural |
| Ajustes | Dados e logo da casa, margem e limite de fiado, pagamentos, impressora, planilha, cópia de segurança |
| Ajuda | Os dois manuais. O do administrador só abre para quem é administrador |

## Quem pode o quê

| | Usuário | Administrador |
| --- | --- | --- |
| Vender, imprimir e reimprimir o cupom | Sim | Sim |
| Abrir e fechar o caixa, e colocar troco | Sim | Sim |
| Lançar produção e perda | Sim | Sim |
| Anotar e receber fiado | Sim | Sim |
| Anotar, mudar e entregar encomenda | Sim | Sim |
| Imprimir etiquetas e plaquinhas | Sim | Sim |
| Ver a escala | Sim | Sim |
| Fazer sangria ou pagar despesa com o dinheiro da gaveta | Se tiver permissão | Sim |
| Desconto abaixo da margem mínima, fiado acima do limite | Com autorização | Sim |
| Cancelar venda, devolver uma parte, cancelar encomenda que tem sinal | Com autorização | Sim |
| Compra e contagem de estoque | Com autorização | Sim |
| Ver custos, margem, financeiro e relatórios | Não | Sim |
| Mudar preços, promoções, produtos e limite de fiado | Não | Sim |
| Funcionários, horários, ajustes, planilha e cópia | Não | Sim |

"Com autorização" pede, na hora, a senha de um administrador, e os dois nomes ficam registrados. A sangria pede sempre a senha de quem retira, mesmo de quem já entrou. Há ainda quem fica "Sem acesso": está no cadastro e na escala, e não entra no aplicativo.

- **Tela parada.** Depois de 15 minutos sem uso, o aparelho pede a senha de novo. O tempo muda no menu Funcionários.
- **Senha esquecida, Usuário.** Um administrador dá um código novo no menu Funcionários.
- **Senha esquecida, administrador.** Na tela de entrada, "Esqueci a senha" aceita o código de recuperação, que aparece uma vez só, quando a pessoa cria a senha dela. Se outra pessoa der um código de acesso novo, o de recuperação antigo deixa de valer e vem outro. Sem ele, a planilha tem o menu Padaria > Recuperar o acesso de um administrador.
- **Alguém saiu da equipe.** No menu Funcionários, desligue "Trabalha na padaria". A pessoa perde o acesso e sai da escala, e o que fez continua no histórico.

## O que fica registrado

Relatórios > Alterações mostra o que mudou, o valor antes e depois, quem fez, quando, em que aparelho e quem autorizou. Entram preços, promoções e cadastro de produtos, compra, contagem, produção e perda, contas, abertura, fechamento e sangria do caixa, encomendas, clientes, cancelamentos, devoluções, descontos abaixo da margem, fiado acima do limite, funcionários, escala e ajustes. O filtro Sangrias soma quanto saiu da gaveta e com quem. A venda comum não aparece ali porque já leva o nome de quem vendeu. O que for mudado à mão na planilha entra com o nome "Planilha".

## Caixa

Um caixa vai de uma contagem a outra. Quem abre conta o dinheiro que está na gaveta, e é com ele que o caixa começa. Quem fecha conta de novo, e o sistema compara com o que deveria haver: começou com, mais vendas em dinheiro, suprimento e fiado recebido, menos sangria e contas pagas.

- **Uma gaveta, mais de um aparelho.** O segundo aparelho pergunta qual gaveta usa. Na mesma gaveta, todos vendem no mesmo caixa.
- **Sangria.** Pede a senha de quem retira. Pode quem é administrador e quem tem a permissão no cadastro. A planilha confere a senha e a permissão antes de aceitar.
- **Registro que chega depois.** O aparelho que estava sem internet pode entregar uma venda de um caixa já fechado. A planilha refaz quanto deveria haver, não muda o que foi contado e deixa "Refez a conta" no histórico.

## Escala

O horário de costume fica no cadastro da pessoa, e a escala de todas as semanas sai dele. Na tela Escala só se marca o que foge do costume. Os avisos de horas, folgas, domingos e descanso não proíbem nada. Os números usados são 42 horas e duas folgas por semana desde 16/12/2026, e 40 horas a partir de 16/12/2027 ([Emenda Constitucional 141](https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc141.htm)). O limite de horas pode ser mudado na tela, porque o acordo do sindicato pode dizer outra coisa. Confirme com a contabilidade. Onde há trabalho aos domingos, a [escala do mês precisa ficar à vista da equipe](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/escala-5x2), e a tela a imprime em uma folha.

A escala mostra o combinado e não é registro de ponto. O cadastro não pede CPF, salário nem atestado.

## Pão por unidade ou por peso

Cada produto tem a própria unidade de venda: `un`, `kg` ou outra. Para vender pão por unidade, use `un` e ligue "Perguntar a quantidade na venda". Ao tocar no produto aparecem os botões de quantidade e a opção por valor.

**Atenção ao pão francês.** O aplicativo permite, mas a regra que trata da venda dele é federal, não de um estado: a [Portaria Inmetro 181/2021](https://conjur.com.br/2021-abr-24/portaria-inmentro-proibe-venda-pao-frances-unidade/) manda vender o pão francês, ou de sal, por peso, com o preço do quilo à vista perto do balcão em dígitos de pelo menos 5 cm. Os outros pães não estão no texto dela. Confirme com o órgão de pesos e medidas do seu estado antes de decidir. Para mudar depois, basta trocar a unidade e o preço no cadastro.

## A planilha

| Aba | Quem alimenta |
| --- | --- |
| Produtos, Financeiro, Clientes, Formas de pagamento, Categorias, Configurações | O aplicativo ou a mão |
| Funcionários | O aplicativo. A mão, tudo menos o horário e as mudanças na escala |
| Vendas, Itens vendidos, Encomendas, Movimentos, Caixa, Alterações | Só o aplicativo. Consulte e filtre à vontade, mas não edite |

- Para cadastrar pela planilha, preencha uma linha nova em Produtos. Código e identificação são criados na próxima sincronização.
- Porcentagem pode ser escrita como 40 ou 40%, e unidade como kg ou quilo. O aplicativo entende e padroniza.
- Mudar a coluna Estoque acerta o saldo, e a diferença fica registrada em Movimentos.
- Colunas podem mudar de lugar e outras podem ser acrescentadas. As que começam com `_` são do sistema e ficam ocultas.
- Mudanças feitas à mão chegam em até três minutos aos aparelhos com o aplicativo aberto, ou na hora pelo botão Sincronizar, em Ajustes > Planilha.

## Como funciona

Cada aparelho guarda uma cópia completa dos dados e registra tudo como uma lista de operações (venda, cancelamento, movimento de estoque, conta). Com internet, a lista vai para o script da planilha (`planilha/Codigo.gs`), que aplica cada operação uma única vez e devolve o que os outros fizeram. Sem internet, a lista espera. O script roda na conta Google dona da planilha, dentro do limite gratuito.

Depois que existe um administrador, cada operação vai assinada por quem fez. O script confere a assinatura e o perfil, e recusa o que a pessoa não pode fazer, mesmo que o aparelho tenha sido adulterado. Cada registro vale uma vez só: uma cópia reenviada depois não muda nada. Senhas nunca vão para a planilha: ela guarda só o necessário para conferir a assinatura.

Em três casos a planilha aceita e marca, em vez de recusar, porque o fato já aconteceu no balcão: desconto abaixo da margem, fiado acima do limite e encomenda combinada abaixo da margem, quando o aparelho não pediu a senha. O histórico mostra que não houve autorização.

Um aparelho que ficou sem internet pode entregar registros assinados com uma senha que já mudou, ou de quem já saiu da equipe. Nesse caso só entra o trabalho do balcão: venda, estoque, caixa, fiado e encomenda. Preço, cadastro, funcionários, escala, contas e ajustes precisam da senha de hoje. O que a planilha recusa fica guardado no aparelho, com o motivo, e um administrador autoriza ou descarta.

Cada aparelho tem uma letra na numeração das vendas (A-0001, B-0001), por isso dois podem vender ao mesmo tempo sem repetir número. A mesma conta recebida em dois aparelhos, um deles sem internet, entra uma vez só: vale a primeira, e a segunda espera um administrador.

Quem decide a ordem das vendas é o relógio da planilha. Cada aparelho calcula, a cada conversa, quanto o seu está adiantado ou atrasado e corrige diferenças de menos de cinco minutos. A partir daí não corrige e avisa, porque o mais provável é a hora do aparelho estar errada.

## Segurança

- Quem tem o link de convite ou a chave consegue baixar os dados. Mostre só para quem trabalha na padaria. Para mudar qualquer coisa, precisa também de usuário e senha.
- Se o link vazar, ou se alguém que usava o próprio celular sair da equipe, use Ajustes > Planilha > Trocar chave ou endereço e refaça o convite nos outros aparelhos. As vendas que esperam envio não se perdem.
- Cada aparelho guarda uma cópia dos dados para funcionar sem internet. Quem é Usuário não vê custo nem relatório na tela, mas quem entende de computador consegue ler o que está no próprio aparelho. Ligue só aparelhos de confiança.
- Quem abre a planilha pelo Google passa por fora do aplicativo. Compartilhe a planilha só com quem administra.
- A planilha confere quem fez e o que a pessoa pode fazer, e refaz a conta de cada fechamento com as vendas de todos. Uma coisa ela recebe como o aparelho informou: de qual aparelho veio o registro.
- Troque senhas com internet. Sem ela, o dado que a planilha usa para conferir a assinatura nova espera guardado no aparelho até ele se conectar.
- A chave fica no código da planilha e nos aparelhos ligados. Ela nunca entra neste repositório, que é público, nem na página da padaria.
- Sem a planilha ligada, os dados existem só no aparelho: baixe uma cópia toda semana em Ajustes > Aparelho. Em um aparelho novo, a primeira tela tem "Restaurar uma cópia".
- No iPhone, use sempre o ícone da Tela de Início. O Safari [apaga os dados de uma página que fica 7 dias sem uso](https://webkit.org/tracking-prevention/), e o que é feito nele não aparece no aplicativo instalado.

## Impressão

| Modo | Quando usar |
| --- | --- |
| Janela de impressão | Qualquer impressora instalada no Windows, no Android ou no iPhone (AirPrint) |
| Direto na térmica (ESC/POS) | Impressora de cupom por cabo ou Bluetooth, no Chrome ou no Edge |
| RawBT | Impressora Bluetooth no Android, pelo aplicativo RawBT |

Cupom em bobina de 80 ou 58 mm, com a logo da padaria. Relatórios em A4. Etiquetas em quatro tamanhos de folha A4, em rolo adesivo ou na bobina do cupom, no menu Etiquetas. O cupom não é documento fiscal.

## Leitor de código de barras

Serve o leitor que funciona como teclado, com ou sem fio, sem nada para configurar no aplicativo. Ele deve terminar cada leitura com Enter ou Tab, que é como costumam vir de fábrica. O aplicativo reconhece a leitura pela rapidez. Na venda, na contagem, na entrada, na produção e na encomenda ela traz o produto. Onde não cabe, como no meio de uma quantidade, o código é desfeito e a tela avisa, em vez de virar número.

## Limites

- Não emite NFC-e. Ela exige certificado digital, credenciamento na Secretaria da Fazenda do estado e um emissor próprio, que não cabem em um aplicativo sem servidor.
- O Pix aparece com o valor, mas o sistema não consulta o banco. Confira o recebimento antes de entregar.
- A etiqueta do embalado traz descrição, data e validade. Ela não substitui a rotulagem obrigatória, como lista de ingredientes e alergênicos.
- A validade é por lote de entrada, e a conta supõe que o que chegou primeiro saiu primeiro.
- Cada aparelho recebe os últimos 400 dias de vendas ao ser ligado. O histórico completo fica na planilha.
- Não registra ponto nem calcula folha de pagamento.
- Em conta de empresa (Google Workspace), a administração pode bloquear a opção "Qualquer pessoa" na publicação. Nesse caso, crie a planilha em uma conta comum.

## Mexer no código

Sem dependências e sem etapa de compilação.

- `assets/regras.js`: contas de venda, margem, estoque, resultado, fluxo e mais vendidos. No fim, o trecho ACESSO diz quem pode o quê e o que vai para o histórico. Ele é copiado igual em `planilha/Codigo.gs`, e um teste confere.
- `assets/dados.js`, `assets/banco.js`, `assets/sincronia.js`: cópia local, fila e conversa com a planilha.
- `assets/senha.js`, `assets/acesso.js`: senha, assinatura, sessão e pessoas.
- `assets/ui.js`, `assets/util.js`: janelas, campos e tabelas, e o que reconhece o leitor de código de barras.
- `assets/telas/`: uma tela por arquivo. `entrar.js` é a porta, `equipe.js` o menu Funcionários, `escala.js` a escala, `instalar.js` o caminho de instalação de cada aparelho e `comum.js` o que mais de uma tela usa.
- `assets/manual.js`: o texto dos dois manuais. Vira a tela Ajuda e os PDFs.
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

Se mudou uma tela que aparece nos manuais, ou o texto deles, refaça os PDFs (precisa do Playwright com o Chromium). Por fim, monte o arquivo que vai para a internet:

```
node testes/manual.js
node testes/pacote.js ../entrega
```

## Licenças de terceiros

Fontes Barlow Condensed e Public Sans, SIL Open Font License 1.1 (`assets/fontes`). Ícones Lucide, licença ISC (`assets/LICENCA-Lucide.txt`). Gerador de QR code de Kazuhiko Arase, licença MIT (`assets/qrcode.js`).
