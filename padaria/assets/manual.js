/* Padaria: os manuais. Um texto só para a tela Ajuda e para os PDFs (testes/manual.js), para não haver duas versões.
   [[Nome]] é um rótulo deste aplicativo: um teste confere se ele existe na tela. {{Nome}} é de fora, do Google, do
   Netlify ou do celular. **texto** é destaque.
   Blocos: "parágrafo", { h: subtítulo }, { p: [passos] }, { l: [lista] }, { t: [[situação, o que fazer]], cab },
   { dica }, { cuidado }, { foto, leg, tipo, mm: largura, lado: quantos blocos seguintes ficam ao lado dela }, só nos PDFs, e { perfis: "usuario" | "administrador" }.
   pdf: "cartaz" (letra grande, para deixar à vista) ou "solta" (começa na folha da parte anterior, mesmo sem caber inteira). */
(function (P) {
  "use strict";

  const USUARIO = [
    { id: "dia", pdf: "cartaz", i: "clock", t: "O seu dia em seis passos", r: "O resumo. O detalhe de cada um vem nas partes seguintes.", c: [
      { p: ["**Entre** com o seu nome e a sua senha.", "**Abra o caixa:** conte o dinheiro que está na gaveta e escreva quanto há.", "**Venda:** toque nos produtos, em [[Cobrar]] e na forma de pagamento.", "**Lance cada fornada** em Estoque, no botão [[Produção]], assim que ela sair.", "**Lance a sobra** no fim do dia, no botão [[Perda]].", "**Feche o caixa:** conte de novo o dinheiro da gaveta, escreva quanto há e imprima."] },
      { dica: "Dúvida em uma tela? Abra [[Ajuda]] no menu. Ela já abre no assunto da tela em que você estava." },
    ] },
    { id: "entrar", i: "key-round", t: "Entrar, trocar de pessoa e sair", r: "Cada pessoa tem o próprio acesso, e tudo que é feito fica com o nome dela.", c: [
      { foto: "entrar", leg: "Quem já usou o aparelho aparece pronto para escolher.", tipo: "cel", lado: 7 },
      { h: "Na primeira vez" },
      { p: ["Na tela de entrada, escreva em [[Usuário]] o nome que o administrador passou.", "Em [[Senha]], escreva o código que veio junto. Ele vale uma vez só.", "Crie a sua senha, com pelo menos 6 letras ou números, repita e toque em [[Criar senha e entrar]]."] },
      { h: "Nos outros dias" },
      "Toque no seu nome, digite a senha e toque em [[Entrar]].",
      { h: "Trocar de pessoa ou sair" },
      "No computador, toque no seu nome, embaixo do menu. No celular, toque em [[Mais]] e no seu nome. Dali dá para passar para outra pessoa, trocar a senha ou [[Sair]]. O cupom que estava no meio continua guardado.",
      { l: ["Depois de 15 minutos sem ninguém tocar na tela, a senha é pedida de novo.", "**Esqueceu a senha?** Peça um código novo a um administrador. Ele vale como senha uma vez, e você cria outra."] },
      { cuidado: "Não empreste a sua senha. Venda, cancelamento e qualquer mudança ficam registrados com o nome de quem entrou." },
    ] },
    { id: "vender", i: "shopping-basket", t: "Vender", r: "Escolha os itens, cobre e entregue o cupom.", ir: "vender", c: [
      { p: ["Toque no produto. Se preferir, escreva o nome ou o código na busca, ou passe o leitor no código de barras.", "Se aparecer a pergunta, diga quanto: toque em uma quantidade pronta ou digite outra. Cliente pediu em dinheiro, como R$ 5 de pão? Toque em [[Por valor]].", "Queijo e frios pedem o peso em quilos: 0,250 é um quarto de quilo. A etiqueta da balança também passa no leitor.", "Confira o cupom. No celular, ele abre na barra escura com o total, embaixo. Mais e menos mudam a quantidade, e tocar no nome do item abre a quantidade e o desconto só dele.", "Toque em [[Cobrar]] e escolha como o cliente vai pagar.", "Em dinheiro, escreva quanto ele deu, e o troco aparece grande. No Pix, mostre o QR code. No cartão, passe na maquininha. Depois, confirme.", "Toque em [[Imprimir cupom]], se o cliente quiser, e em [[Nova venda]]."] },
      { foto: "vender", leg: "À esquerda, os produtos, com os mais vendidos na frente. À direita, o cupom.", tipo: "pc", mm: 174 },
      { foto: "bolso", leg: "No celular, toque na barra do total para ver o cupom e cobrar.", tipo: "cel", mm: 44 },
      { foto: "quantidade", leg: "Pão por unidade, ou por valor.", tipo: "janela", mm: 54 },
      { foto: "troco", leg: "O troco sai calculado.", tipo: "janela", mm: 62 },
      { h: "Casos do dia a dia" },
      { cab: ["Quando", "Faça assim"], t: [
        ["Aparece “O caixa está fechado”", "Toque em [[Abrir o caixa]], ali mesmo, e escreva quanto há na gaveta."],
        ["O cliente paga de duas formas", "Escolha a primeira, mude o valor e toque em [[Receber parte]]. O resto fica para a próxima."],
        ["Ele esqueceu alguma coisa", "Toque na pausa, em cima do cupom, e atenda o próximo. Para voltar, toque em [[Em espera]] e em [[Retomar]]."],
        ["Pediu desconto", "Toque em [[Dar desconto]]. A tela diz até quanto dá para ir sem autorização."],
        ["O produto está em promoção", "Ele aparece em amarelo, com o preço de antes riscado. O preço certo já entra no cupom."],
        ["Vai levar fiado", "Escolha [[Fiado]] e escreva o nome. A tela mostra quanto a pessoa já deve."],
        ["Pagou no Pix", "Confira no aplicativo do banco antes de entregar. O sistema não consulta o banco."],
        ["Faltou um item, e a janela de cobrar já abriu", "Feche no X e inclua. Com leitor, é só passar o produto: ele entra no cupom, e você cobra de novo."],
        ["Aparece “só 2”, mas há mais na prateleira", "Venda normalmente e avise quem faz a contagem do estoque."],
      ] },
      { h: "Com teclado, no computador" },
      { cab: ["Tecla", "O que faz"], t: [["F3", "Vai para a busca"], ["Enter", "Põe no cupom o produto que a busca achou"], ["3*coxinha e Enter", "Põe três de uma vez"], ["F4", "Desconto na venda"], ["F2", "Cobrar"], ["1, 2, 3...", "Escolhe a forma de pagamento, na ordem da tela"], ["Enter, em uma lista de quantidades", "Passa para o próximo campo. Quem grava é o botão"]] },
    ] },
    { id: "desfazer", i: "undo-2", t: "Cancelar, devolver e imprimir de novo", r: "Tudo começa em Últimas vendas.", ir: "vender", c: [
      { p: ["Em Vender, toque no relógio em cima do cupom. No celular, toque antes na barra escura do total.", "Toque na venda.", "Escolha [[Imprimir]] para a segunda via, [[Cancelar venda]] para desfazer tudo, ou [[Devolver parte]] para alguns itens.", "Na devolução, marque quanto volta de cada item e se o produto [[Volta para a prateleira]] ou [[Vai para o descarte]]. A tela mostra quanto devolver ao cliente."] },
      { dica: "Cancelar e devolver pedem a senha de um administrador. Se a venda foi no cartão, o estorno é feito também na maquininha." },
    ] },
    { id: "caixa", i: "banknote", t: "Abrir, cuidar e fechar o caixa", r: "Com quanto a gaveta começou e com quanto terminou.", ir: "caixa", c: [
      "O caixa é a conta do dinheiro da gaveta. Começa com o que está nela, soma o que entra e desconta o que sai. No fim do dia você conta de novo, e o sistema diz se bateu.",
      { foto: "abrir", leg: "O caixa começa com o que você contou.", tipo: "janela", mm: 68, lado: 2 },
      { h: "Abrir, antes da primeira venda" },
      { p: ["Conte o dinheiro que está na gaveta.", "Em Caixa ou em Vender, toque em [[Abrir o caixa]]. A tela lembra quanto ficou na gaveta no último fechamento.", "Se é esse o valor, toque em [[Contei, e é esse valor]]. Se não é, escreva o que você contou. Gaveta vazia é 0.", "Confirme em [[Abrir o caixa]]. Ele fica no seu nome."] },
      { h: "Durante o dia" },
      { cab: ["Quando", "Faça assim"], t: [
        ["Alguém vai tirar dinheiro da gaveta", "Toque em [[Sangria]]. A próxima parte mostra como."],
        ["Pôr mais troco", "Toque em [[Suprimento]] e escreva o valor."],
        ["Alguém veio pagar o fiado", "Toque em [[Receber fiado]], depois em [[Receber]] ao lado do nome, e escreva quanto a pessoa pagou."],
        ["O computador e o celular usam a mesma gaveta", "Uma pessoa abre e fecha pelos dois. No outro aparelho, toque em [[Escolher a gaveta]] e na opção “A mesma de”. As vendas dele entram no mesmo caixa."],
      ] },
      { foto: "fechar", leg: "A contagem vem antes, sem mostrar quanto deveria haver.", tipo: "janela", mm: 68, lado: 2 },
      { h: "Fechar, no fim do dia" },
      { p: ["Toque em [[Fechar o caixa]].", "Conte todo o dinheiro da gaveta, inclusive o que já estava nela quando o caixa abriu, e escreva em [[Quanto dinheiro tem na gaveta]].", "Toque em [[Conferir]]. Se não bater, o sistema pede para contar mais uma vez. Se continuar sem bater, escreva o que pode ter acontecido e feche assim mesmo.", "Com o caixa fechado, a tela diz com quanto começou, com quanto terminou e se bateu. [[Imprimir]] faz o papel para guardar.", "Decida o dinheiro: [[Deixar na gaveta]], para o caixa seguinte, ou [[Retirar dinheiro]], para levar uma parte. Retirar pede a senha de quem pode fazer sangria."] },
      { foto: "fechado", leg: "Como começou, como terminou e se bateu.", tipo: "janela", mm: 78, lado: 2 },
      { dica: "O sistema só mostra a diferença depois do caixa fechado. Isso protege quem conta: ninguém pode dizer que o número foi ajeitado." },
      { cuidado: "Uma faixa amarela avisa quando o caixa de ontem ficou aberto. Toque em [[Ver caixa]], feche e abra o de hoje." },
    ] },
    { id: "sangria", i: "arrow-up", t: "Sangria: tirar dinheiro da gaveta", r: "Pede sempre a senha de quem está levando o dinheiro.", ir: "caixa", c: [
      "Sangria é o dinheiro que sai da gaveta sem ser troco de venda: vai para o cofre, vai para o banco ou paga alguma coisa na hora.",
      { foto: "sangria", leg: "A retirada fica no nome de quem digita a senha.", tipo: "janela", mm: 68, lado: 2 },
      { p: ["Em Caixa, toque em [[Sangria]] e escreva o valor.", "Escolha [[Guardar]], se vai para o cofre ou para o banco. Se vai pagar algo agora, escolha [[Pagar despesa]] e diga o que foi pago.", "Em [[Quem está retirando]], escolha a pessoa. Ela digita a própria senha.", "Toque em [[Retirar]]. No aviso que aparece, [[Imprimir]] faz um comprovante."] },
      { l: ["A senha é pedida toda vez, até de quem já entrou no aplicativo.", "Na lista só aparece quem um administrador autorizou.", "O histórico guarda quem retirou, quando, quanto e por quê."] },
      { cuidado: "Não digite a sua senha para outra pessoa levar o dinheiro: a retirada fica no seu nome." },
    ] },
    { id: "encomendas", i: "calendar-clock", t: "Anotar e entregar encomendas", r: "Com dia, hora, recado e sinal.", ir: "encomendas", c: [
      { foto: "encomenda", leg: "Dia, hora, recado e sinal na mesma janela.", tipo: "cel", mm: 56, lado: 5 },
      { h: "Anotar" },
      { p: ["Em Encomendas, toque em [[Nova encomenda]].", "Escreva o cliente, o telefone, o dia e a hora da entrega.", "Procure cada produto e diga a quantidade. O preço combinado pode ser mudado.", "Em [[Observação]], escreva sabor, recheio e o que vai escrito no bolo.", "Se o cliente já pagou uma parte, ponha em [[Sinal já pago]] e diga como pagou.", "Toque em [[Anotar encomenda]] e depois em [[Imprimir]], no aviso que aparece."] },
      { h: "Entregar" },
      { p: ["Na lista, toque em [[Entregar]].", "Os itens vão para o cupom com o preço combinado, e o sinal já vem descontado.", "Toque em [[Cobrar]] e receba o que falta."] },
      { l: ["O estoque só baixa na entrega.", "[[Para fazer]] soma o que foi encomendado para o dia e mostra de quem é cada pedido.", "Cancelar uma encomenda que tem sinal pede a senha de um administrador."] },
    ] },
    { id: "producao", i: "chef-hat", t: "Lançar produção e perda", r: "É o que deixa o saldo da tela de venda certo.", ir: "estoque", c: [
      { foto: "producao", leg: "Produto com receita mostra os ingredientes que vão sair do estoque.", tipo: "janela", mm: 84, lado: 5 },
      { h: "Saiu do forno" },
      { p: ["Em Estoque, toque em [[Produção]].", "Procure o produto e escreva quantos saíram.", "Repita para os outros e toque em [[Registrar produção]]."] },
      { h: "Foi para o lixo ou para o consumo da casa" },
      { p: ["Em Estoque, toque em [[Perda]].", "Procure o produto, escreva a quantidade e escolha o motivo.", "Toque em [[Registrar perda]]."] },
      { dica: "Lance a fornada assim que ela sair, e a sobra no fim do dia. Compra e contagem pedem a senha de um administrador." },
    ] },
    { id: "etiquetas", i: "tags", t: "Imprimir etiquetas e plaquinhas", r: "Preço de vitrine, promoção e embalado.", ir: "etiquetas", c: [
      { p: ["Em Etiquetas, escolha [[Preço]], [[Promoção]] ou [[Embalado]].", "Marque os produtos e diga quantas de cada. No celular, toque em [[Continuar]].", "Escolha o tamanho e, na promoção, a cor.", "Confira o desenho e toque em [[Imprimir]]."] },
      { foto: "etiquetas", leg: "A figura mostra como a folha vai sair.", tipo: "pc" },
      { l: ["Em [[Embalado]], a etiqueta leva o dia em que foi feito e a validade.", "Na janela de impressão, use escala 100% e margens “Nenhuma”, para o corte bater."] },
    ] },
    { id: "escala", i: "calendar-days", t: "Ver a escala", r: "Os seus dias e horários, desta semana e das próximas.", ir: "escala", c: [
      { foto: "minha-escala", leg: "No celular, a sua semana vem primeiro.", tipo: "cel", mm: 50, lado: 3 },
      { p: ["Abra [[Escala]] no menu. No celular, ela fica em [[Mais]].", "As setas do alto passam para a semana anterior ou a seguinte.", "No computador, um quadro mostra a equipe inteira. No celular, toque em um dia para ver quem trabalha nele.", "Para levar no papel, toque em [[Imprimir]] e escolha a semana ou o mês."] },
      { l: ["Um dia diferente do horário de costume aparece marcado.", "Para trocar um dia ou combinar férias, fale com um administrador. Só ele muda a escala."] },
      { cuidado: "A escala mostra o horário combinado. Ela não registra a hora em que você chegou nem a que saiu." },
    ] },
    { id: "autorizacao", i: "shield-check", t: "O que pede a senha de outra pessoa", r: "Ela digita no seu aparelho, sem você precisar sair.", c: [
      { perfis: "usuario" },
      { foto: "autorizar", leg: "A janela diz o que está sendo autorizado.", tipo: "janela", lado: 1 },
      "Os dois nomes ficam no histórico: o de quem fez e o de quem autorizou.",
    ] },
    { id: "avisos", i: "cloud-off", t: "Sem internet e outros avisos", r: "Na maioria das vezes, é só continuar vendendo.", c: [
      { cab: ["O que aparece", "O que fazer"], t: [
        ["Sem conexão", "Continue vendendo. Fica tudo guardado no aparelho e vai para a planilha quando a internet voltar."],
        ["Há uma versão nova do aplicativo", "Toque em [[Atualizar]] quando não houver cliente esperando. Leva poucos segundos."],
        ["Registro recusado pela planilha", "Avise um administrador. Ele resolve neste mesmo aparelho."],
        ["O relógio deste aparelho está atrasado, ou adiantado", "Acerte a hora do aparelho, para as vendas ficarem na ordem certa."],
        ["O cupom não saiu", "Veja papel, cabo e se a impressora está ligada. Depois, abra [[Últimas vendas]], no relógio em cima do cupom, toque na venda e em [[Imprimir]]."],
      ] },
      { cuidado: "Nunca limpe os dados do navegador nem apague o aplicativo com registros esperando envio. Eles existem só naquele aparelho até a internet voltar." },
    ] },
  ];

  const ADMINISTRADOR = [
    { id: "como", i: "lightbulb", t: "Como o sistema funciona", r: "Três peças, todas gratuitas.", c: [
      { foto: "esquema", leg: "Os aparelhos conversam direto com a planilha. A página só entrega o aplicativo.", tipo: "desenho" },
      { l: ["**O aplicativo.** Abre no Windows, no Android e no iPhone. Cada aparelho guarda uma cópia dos dados e vende mesmo sem internet.", "**A planilha.** Fica no Google Drive da padaria e é a base de todos: preços, vendas, caixa, estoque, contas e equipe. O que um aparelho faz chega aos outros por ela.", "**A página da padaria.** É o endereço de onde os aparelhos baixam o aplicativo e as atualizações. Nenhum dado da padaria passa por ela."] },
      { h: "O que separar antes de começar" },
      { l: ["Uma conta Google da padaria. A comum, gratuita, basta. Evite a pessoal de um funcionário.", "Um computador com Chrome ou Edge, para as partes 1 a 3. Elas são feitas uma vez só.", "O arquivo {{padaria-site.zip}}, que veio com este manual."] },
    ] },
    { id: "publicar", n: 1, i: "upload", t: "Pôr o aplicativo na internet", r: "No computador, uma vez só.", c: [
      "O caminho indicado é o Netlify: o plano gratuito aceita uso comercial, e basta arrastar um arquivo.",
      { p: ["Abra {{app.netlify.com/signup}} e crie a conta com o Google da padaria ou com o e-mail.", "Abra {{app.netlify.com/drop}} e arraste o arquivo {{padaria-site.zip}} para a área marcada, sem descompactar. Se aparecer {{Publish}}, clique nele.", "Torne a página pública. Sem isso, ela só abre para você, e nos outros aparelhos aparece um login do Netlify.", "Troque o nome sorteado pelo da padaria. Se escrever {{padaria-do-ze}}, o endereço passa a ser {{padaria-do-ze.netlify.app}}.", "Teste em um celular, com o Wi-Fi desligado. Tem de aparecer a tela “Vendas, estoque e caixa da padaria”."] },
      { cuidado: "Decida o nome antes de instalar nos aparelhos. Se o endereço mudar depois, cada aparelho precisa ser instalado e ligado de novo." },
      { h: "Onde fica cada botão" },
      "O Netlify está trocando de painel, e os botões são em inglês. Conta nova costuma cair no painel novo.",
      { cab: ["Para", "No painel novo", "No painel antigo"], t: [
        ["Tornar pública", "{{Manage}} > a sua página > {{Who can see it}}", "{{Make public}}, ou {{Project configuration}} > {{General}} > {{Visitor access}}"],
        ["Trocar o nome", "{{Manage}} > a sua página > {{Name and address}}", "{{Customize}} > {{Manage project name and cover image}}"],
        ["Publicar uma versão nova", "{{Apps}} > a sua página > {{New version}} > {{+}} > {{Drop a new version}} > {{Publish}}", "{{Deploys}}. A área de arrastar fica no fim da página"],
      ] },
      { l: ["O plano gratuito dá 300 créditos por mês, e cada publicação gasta 15. Se eles acabarem, a página volta no mês seguinte. Os aparelhos já instalados continuam vendendo e enviando para a planilha.", "Prefere outro serviço? O mesmo arquivo funciona em qualquer hospedagem com https."] },
    ] },
    { id: "criar", n: 2, i: "croissant", t: "Criar a padaria e o seu acesso", r: "Quem cria é o primeiro administrador.", c: [
      { p: ["No computador, abra o endereço da padaria e toque em [[Começar a minha padaria]].", "Escreva o nome da padaria, o seu nome, o usuário e a senha. Toque em [[Criar e entrar]].", "Anote o [[Código de recuperação]] e guarde fora do balcão. Ele aparece uma vez só, e é o que devolve o seu acesso se você esquecer a senha.", "Em Ajustes, na aba [[Padaria]], ponha a logo, o telefone, o endereço e a frase do fim do cupom."] },
      { foto: "inicio", leg: "A primeira tela. Os dados de exemplo servem para experimentar sem medo.", tipo: "pc" },
      { dica: "Para conhecer antes, toque em [[Ver com dados de exemplo]]: é uma padaria inventada, com dois meses de vendas. Para sair dela, toque em [[Começar o meu]]." },
    ] },
    { id: "planilha", n: 3, i: "sheet", t: "Ligar à planilha do Google", r: "No computador, uma vez só. As instruções também estão na tela.", ir: "ajustes/planilha", c: [
      { p: ["Em Ajustes, na aba [[Planilha]], toque em [[Abrir planilha nova]]. Entre com a conta Google da padaria e dê um nome à planilha.", "Volte ao aplicativo e toque em [[Copiar código]]. Na planilha, abra {{Extensões}} > {{Apps Script}}, apague o que estiver escrito, cole e salve com Ctrl + S.", "No alto do editor, com a função {{instalar}} escolhida, clique em {{Executar}}. O Google pede autorização: escolha a conta, clique em {{Avançado}} e em {{Acessar}}, marque todas as permissões e confirme.", "Clique em {{Implantar}} > {{Nova implantação}}. Na engrenagem, escolha {{App da Web}}. Em {{Executar como}}, deixe você. Em {{Quem pode acessar}}, escolha {{Qualquer pessoa}}. Clique em {{Implantar}} e copie o endereço que termina em /exec.", "No aplicativo, cole em [[Endereço do App da Web]] e toque em [[Ligar planilha]]."] },
      { foto: "planilha", leg: "O passo a passo na tela, com o botão que copia o código já com a chave da padaria.", tipo: "pc" },
      { l: ["O Google mostra “app não verificado” porque o código é seu, e não de uma empresa cadastrada lá. Ele só mexe nesta planilha.", "{{Qualquer pessoa}} deixa o aplicativo chegar até o código, que não responde a quem não tem a chave. Não escolha a opção que fala em conta do Google.", "Em conta de empresa, a administração pode bloquear essa opção. Nesse caso, use uma conta Google comum."] },
      { cuidado: "Compartilhe a planilha só com quem administra. Quem abre a planilha pelo Google vê tudo e passa por fora das senhas do aplicativo." },
    ] },
    { id: "aparelhos", n: 4, i: "monitor-smartphone", t: "Instalar em cada aparelho", r: "O convite sai de Ajustes, na aba Planilha.", c: [
      { h: "Computador com Windows" },
      { p: ["No Chrome ou no Edge, abra o endereço da padaria.", "Clique no ícone de instalar, no fim da barra de endereço. Se ele não aparecer, no Chrome abra os três pontos > {{Transmitir, salvar e compartilhar}} > {{Instalar esta página como um app}}. No Edge, três pontos > {{Mais ferramentas}} > {{Aplicativos}} > {{Instalar este site como um aplicativo}}.", "Se não for o computador onde tudo começou, ligue à planilha: em um aparelho já ligado, toque em [[Copiar link]], mande para este computador e abra."] },
      { foto: "qr", leg: "O convite. Quem lê o código recebe uma cópia dos dados.", tipo: "janela", mm: 84, lado: 2 },
      { h: "Celular ou tablet Android" },
      { p: ["No aparelho já ligado, abra Ajustes > Planilha. Aponte a câmera do Android para o QR code e abra o link no Chrome.", "Dê um nome ao aparelho e toque em [[Ligar]].", "Na tela de entrada, toque em [[Instalar neste aparelho]]."] },
      { foto: "iphone", leg: "O aplicativo mostra o caminho.", tipo: "janela", mm: 60, lado: 4 },
      { h: "iPhone e iPad" },
      { p: ["Aponte a câmera para o mesmo QR code. O link abre no Safari.", "Toque em [[Copiar convite]].", "Toque em {{Compartilhar}} e em {{Adicionar à Tela de Início}}. No Safari mais novo, {{Compartilhar}} fica dentro dos três pontos.", "Abra a Padaria pelo ícone novo, toque em [[Já tenho a planilha]] e em [[Colar convite]]."] },
      { cuidado: "No iPhone, use sempre o ícone da Tela de Início. O Safari apaga os dados de uma página que fica 7 dias sem uso, e o que é feito nele não aparece no aplicativo instalado." },
      { dica: "Sem outro aparelho por perto, abra a planilha no Google e use o menu {{Padaria}} > {{Ver dados de conexão}}. O convite está lá." },
    ] },
    { id: "pessoas", n: 5, i: "users", t: "Cadastrar os funcionários", r: "O acesso, o horário e quem pode fazer sangria, no menu Funcionários.", ir: "funcionarios", c: [
      { foto: "codigo", leg: "O código aparece uma vez só.", tipo: "janela", mm: 64, lado: 2 },
      { p: ["Em Funcionários, toque em [[Cadastrar pessoa]]. Escreva o nome e a função. Telefone e admissão são opcionais.", "Escolha o acesso: [[Usuário]], [[Administrador]] ou [[Sem acesso]], para quem só precisa estar na escala, como na produção. Para quem é Usuário e leva dinheiro ao cofre ou ao banco, ligue [[Pode fazer sangria]].", "Em [[Horário de trabalho]], ponha a entrada, a saída, o intervalo e os dias. Pode ficar para depois.", "Toque em [[Cadastrar]] e passe para a pessoa o usuário e o código que aparece. Dá para copiar ou imprimir.", "Na primeira entrada, ela usa o código no lugar da senha e cria a dela. Ninguém mais fica sabendo."] },
      { dica: "Tenha dois administradores. Se um perder o acesso, o outro resolve na hora." },
      { foto: "funcionarios", leg: "Cada pessoa com o horário e o acesso dela. Toque em alguém para mudar.", tipo: "pc" },
      { h: "O que cada acesso faz" },
      { perfis: "administrador" },
      { cab: ["Quando", "Faça assim"], t: [
        ["Alguém esqueceu a senha", "Toque no nome da pessoa e em [[Dar código novo]]."],
        ["O horário de alguém mudou", "Toque no nome, acerte o horário e diga em [[Vale a partir de]] o dia em que começa. Os dias de antes ficam na escala como estavam."],
        ["Alguém tem horários diferentes na semana", "Toque em [[Outro horário em alguns dias]] e marque os dias dele."],
        ["Alguém saiu da equipe", "Toque no nome e desligue [[Trabalha na padaria]]. A pessoa perde o acesso e sai da escala, e o que ela fez continua no histórico."],
        ["Quem saiu usava o próprio celular", "Além disso, em Ajustes > Planilha, use [[Trocar chave ou endereço]]. O celular dela para de receber os dados."],
        ["Você esqueceu a sua senha", "Na entrada, toque em [[Esqueci a senha]] e use o código de recuperação. Sem ele, abra a planilha: menu {{Padaria}} > {{Recuperar o acesso de um administrador}}."],
      ] },
      { cuidado: "O cadastro pede só o que a escala e o acesso usam. Deixe CPF, salário e atestado com a contabilidade: quem abre a planilha vê tudo que está nela." },
    ] },
    { id: "conferir", n: 6, i: "clipboard-list", t: "Antes da primeira venda", r: "Nove conferências que evitam retrabalho.", c: [
      { l: ["**Produtos** com preço e custo. Sem custo, o sistema não calcula a margem.", "**Margem mínima**, em Ajustes, na aba [[Venda e margem]].", "**Taxas da maquininha**, em Ajustes, na aba [[Pagamentos]]. Sem elas, o lucro aparece maior do que é.", "**Chave Pix**, em Ajustes, na aba [[Padaria]]. O QR code passa a sair com o valor.", "**Impressora**, em Ajustes, na aba [[Impressão]]. Use [[Imprimir teste]] em cada aparelho.", "**Contagem inicial**, em Estoque, no botão [[Contagem]].", "**Saldo de partida**, em Relatórios > Fluxo de caixa: toque em [[Informe quanto havia no banco e na gaveta]].", "**Quem faz sangria**, em Funcionários. Quem é administrador já pode.", "**Um dia de teste:** abra o caixa, venda, cancele a venda e feche."] },
    ] },
    { id: "caixas", i: "banknote", t: "Caixa: abertura, fechamento e sangria", r: "Com quanto começou, o que entrou, o que saiu e com quanto terminou.", ir: "caixa", c: [
      "Cada caixa vai de uma contagem a outra. Quem abre conta o que está na gaveta, quem fecha conta de novo, e o sistema compara com as vendas. O passo a passo do balcão está no manual do usuário.",
      { foto: "caixa", leg: "O caixa do dia, como você vê. Quem é Usuário não vê quanto deve ter: conta primeiro.", tipo: "pc" },
      { l: ["Cada dia fica em [[Aberturas e fechamentos]]: quem abriu, quem fechou, com quanto começou, com quanto terminou e a diferença. Toque em um para ver tudo ou imprimir.", "Na abertura, se a pessoa contar um valor diferente do que tinha ficado na gaveta, a diferença vai para o histórico."] },
      { h: "Sangria com senha" },
      { l: ["Pode retirar quem é administrador e quem tem [[Pode fazer sangria]] ligado no cadastro.", "A senha é pedida toda vez. A retirada fica no nome de quem digitou, com hora, valor e motivo, no caixa do dia e em Relatórios > Alterações. Ali, o filtro [[Sangrias]] mostra quanto saiu no período e com quem.", "Com [[Pagar despesa]], ela também entra no Financeiro como conta paga."] },
      { h: "Mais de um aparelho" },
      "O segundo aparelho pergunta qual gaveta de dinheiro ele usa. Na mesma gaveta, os dois vendem no mesmo caixa, e uma pessoa só abre e fecha. Com gavetas separadas, cada uma tem o seu caixa. Para trocar depois, toque em [[Mudar]], no fim da tela Caixa.",
      "Todos seguem o relógio da planilha, para as vendas ficarem na ordem certa. Diferença de menos de cinco minutos se acerta sozinha. Acima disso, o aplicativo avisa para você acertar a hora do aparelho.",
      { cab: ["O que acontece", "O que é"], t: [
        ["Faltou ou sobrou dinheiro", "Toque no fechamento e veja as retiradas e a observação de quem fechou. Procure troco errado, venda sem registro e dinheiro retirado sem sangria."],
        ["“Refez a conta” no histórico", "Um aparelho que estava sem internet entregou depois uma venda daquele caixa. O sistema refaz quanto devia ter. O valor contado não muda."],
        ["O caixa ficou aberto em um aparelho que não se usa mais", "Em Caixa, na parte [[Abertos em outro aparelho]], toque em [[Fechar]]."],
      ] },
      { dica: "Combine um valor fixo para dormir na gaveta. A abertura do dia seguinte fica rápida de conferir." },
    ] },
    { id: "escala", pdf: "solta", i: "calendar-days", t: "Escala da equipe", r: "Quem trabalha em cada dia, com trocas, folgas e férias.", ir: "escala", c: [
      "A escala sai do horário de cada pessoa, que fica em Funcionários, e vale para todas as semanas. Nela você só marca o que foge do costume.",
      { foto: "mudar-dia", leg: "Toque em um dia e diga o que muda.", tipo: "janela", mm: 68, lado: 2 },
      { h: "Mudar um dia" },
      { p: ["Em Escala, toque no dia da pessoa.", "Escolha [[Outro horário]], [[Trocar com]], [[Folga]], [[Férias]], [[Falta]] ou [[Afastamento]].", "Para vários dias seguidos, como férias, ponha o último em [[Até o dia]].", "Toque em [[Salvar]]. Para desfazer, abra o mesmo dia e toque em [[Voltar ao de costume]]."] },
      { foto: "escala", leg: "A semana da equipe. O ponto laranja marca um dia diferente do costume.", tipo: "pc" },
      { l: ["[[Para conferir nesta semana]] avisa o que pede atenção em horas, folgas, domingos e descanso. São avisos, e nada fica proibido. Quem tem a função Dono ou Sócio fica fora deles.", "[[Imprimir]] faz a semana, com os horários, ou o mês em uma folha, para o mural.", "A equipe vê a escala no aplicativo e não muda. Falta e afastamento aparecem para os outros só como “Ausente”."] },
      { cuidado: "**O que a lei pede.** Desde 16/12/2026, até 42 horas e duas folgas por semana. A partir de 16/12/2027, até 40 horas (Emenda Constitucional 141). Onde há trabalho aos domingos, a escala do mês precisa ficar à vista da equipe. O acordo do sindicato pode mudar a regra: confirme com a contabilidade." },
      { dica: "A escala não é registro de ponto: mostra o combinado, e não a hora em que cada um chegou. Se a padaria precisa de ponto, ele continua à parte." },
    ] },
    { id: "produtos", i: "tag", t: "Produtos e preços", r: "No aplicativo ou direto na planilha.", ir: "produtos", c: [
      { foto: "produto", leg: "Preço, custo e margem na mesma janela.", tipo: "janela", mm: 78, lado: 5 },
      { p: ["Em Produtos, toque em [[Novo produto]].", "Preencha nome, categoria, unidade, preço e custo. O código é sugerido.", "Escolha o tipo: Produção própria, Revenda ou Insumo. Insumo é ingrediente, e não aparece na venda.", "Confira a margem que aparece embaixo do preço e toque em [[Salvar]]."] },
      { h: "Pela planilha" },
      "Na aba Produtos, mude o preço na própria célula ou preencha uma linha nova. Os aparelhos abertos recebem em até três minutos. O código e a identificação da linha são criados sozinhos.",
      { h: "Pão por unidade" },
      "Use a unidade un e ligue [[Perguntar a quantidade na venda]]. Para vender por peso, basta trocar a unidade para kg e pôr o preço do quilo.",
      { cuidado: "**Pão francês.** O sistema permite por unidade, mas a regra é federal, e não só de São Paulo: a Portaria Inmetro 181/2021 manda vender o pão francês, ou de sal, por peso, com o preço do quilo à vista. Os outros pães não estão nela. Confirme com o Ipem do seu estado." },
      { h: "Os campos que mais mudam o dia a dia" },
      { cab: ["Campo", "Para que serve"], t: [
        ["[[Margem mínima]]", "Desconto que deixe o produto abaixo dela só passa com a senha de um administrador. Vazio usa a da padaria."],
        ["[[Perguntar a quantidade na venda]]", "Para pão e o que sai de vários em vários."],
        ["[[Controlar o estoque]]", "Desligue para o que é feito na hora, como café."],
        ["[[Avisar quando chegar a]]", "Abaixo desse número, o produto entra na lista de compras."],
        ["[[Validade]]", "Quantos dias dura. Sai na etiqueta do embalado e avisa o que está perto de vencer."],
        ["[[À venda]]", "Desligado, some da venda e continua nos relatórios."],
      ] },
    ] },
    { id: "promocao", i: "badge-percent", t: "Promoções, etiquetas e plaquinhas", r: "O preço volta ao normal sozinho.", ir: "produtos", c: [
      { foto: "promocao", leg: "A margem de cada produto aparece antes de salvar.", tipo: "janela", mm: 84, lado: 2 },
      { p: ["Em Produtos, toque em [[Promoção]].", "Ponha um ou mais produtos. Escreva o preço de cada um, ou um desconto igual para todos.", "Escolha quando começa e quando acaba, e toque em [[Salvar promoção]].", "No aviso que aparece, toque em [[Fazer plaquinha]]. No celular, toque em [[Continuar]].", "Escolha o tamanho, o texto da faixa e a cor, e imprima."] },
      { l: ["Dentro do prazo, a venda usa o preço da promoção sozinha. No dia seguinte ao fim, volta o normal.", "O menu Etiquetas também faz a etiqueta de preço da vitrine e a do embalado, com validade.", "Quando um preço muda, o filtro **Preço mudou nos últimos 7 dias** mostra o que falta trocar na vitrine."] },
      { foto: "plaquinha", leg: "A plaquinha de promoção, em outra cor.", tipo: "pc" },
      { cuidado: "A etiqueta do embalado não substitui a rotulagem obrigatória, como lista de ingredientes e alergênicos. Confirme com a vigilância sanitária do município." },
    ] },
    { id: "estoque", i: "package", t: "Estoque, compras e ingredientes", r: "Entradas, sobras, contagem e validade.", ir: "estoque", c: [
      { cab: ["Botão", "Quando usar"], t: [
        ["[[Entrada]]", "Chegou compra. Atualiza o saldo e o custo médio, e já lança a conta a pagar. Dá para informar a validade do lote."],
        ["[[Produção]]", "Saiu fornada. Soma no produto e tira os ingredientes da receita."],
        ["[[Perda]]", "Sobra, quebra, vencido ou consumo da casa."],
        ["[[Contagem]]", "Acerta o saldo com o que há na prateleira. Dá para contar uma categoria inteira, ou passar o leitor em cada produto e digitar quanto há."],
      ] },
      { foto: "estoque", leg: "O que acabou, o que está no fim e o que está perto de vencer.", tipo: "pc" },
      { foto: "ficha", leg: "A receita dá o custo por unidade.", tipo: "janela", mm: 68, lado: 3 },
      { h: "Receita do produto" },
      { p: ["No cadastro do produto, em [[Ficha técnica]], toque em [[Abrir a ficha]].", "Diga quanto a receita rende e ponha os ingredientes, com a quantidade de cada um.", "O custo do produto sai calculado. A cada produção, os ingredientes baixam do estoque."] },
      { dica: "Conte os itens mais caros toda semana e o resto uma vez por mês. É a contagem que mostra o que some." },
    ] },
    { id: "encomendas", i: "calendar-clock", t: "Encomendas na produção", r: "O pedido entra sozinho na conta do que fazer.", ir: "encomendas/fazer", c: [
      { l: ["[[Para fazer]] soma os pedidos do dia por produto. Imprima e leve para a cozinha.", "Em Relatórios > Mais vendidos, a parte [[Quanto produzir]] junta a média de venda das últimas quatro semanas, no mesmo dia, com as encomendas, e desconta o que já está pronto.", "O sinal entra no fluxo de caixa no dia em que foi pago. A venda só conta no resultado na entrega."] },
    ] },
    { id: "financeiro", i: "hand-coins", t: "Contas, fiado e clientes", r: "O que vence, quem deve e até quanto.", ir: "financeiro", c: [
      { p: ["Em Financeiro, use [[Nova despesa]] ou [[Nova receita]]. Aluguel e salário podem ser repetidos por vários meses de uma vez.", "No dia, toque em [[Pagar]] ou [[Receber]] na conta e diga como foi."] },
      { h: "Fiado com limite" },
      { p: ["O limite que vale para todos fica em Ajustes, na aba [[Venda e margem]].", "Na aba [[Clientes]] do Financeiro, cada pessoa pode ter o próprio limite, telefone e observação.", "Acima do limite, a venda só passa com a senha de um administrador."] },
      { foto: "clientes", leg: "Quanto cada um deve e até onde pode ir.", tipo: "pc" },
    ] },
    { id: "relatorios", i: "chart-column", t: "Relatórios: qual responde o quê", r: "Todos imprimem, viram PDF ou planilha.", ir: "relatorios", c: [
      { cab: ["Pergunta", "Onde está"], t: [
        ["A padaria deu lucro?", "[[Resultado]]: faturamento, custo, taxas, despesas e o que sobrou."],
        ["Vai faltar dinheiro?", "[[Fluxo de caixa]]: o que entrou, o que saiu e o que ainda vem."],
        ["O que mais vende? O que rende mais?", "[[Mais vendidos]]: ranking, margem, horários, o que sai junto e quanto produzir amanhã."],
        ["Quanto dinheiro está parado?", "[[Estoque]]: valor em mercadoria, itens parados, perdas e validade."],
        ["Quem vendeu quanto, e como pagaram?", "[[Vendas]]: por dia, por pessoa e por forma de pagamento."],
        ["Quem mudou esse preço? Quem tirou dinheiro da gaveta?", "[[Alterações]]: quem fez, quando, o antes e o depois, e quem autorizou. O filtro [[Sangrias]] soma o que saiu da gaveta. Os outros separam preço, estoque, escala e o resto."],
      ] },
      { foto: "relatorio", leg: "O resultado do período, do faturamento ao que sobrou.", tipo: "pc" },
      { dica: "Uma rotina que funciona: toda segunda, [[Mais vendidos]] e [[Estoque]]. No dia 1º, [[Resultado]] do mês passado. Toda sexta, [[Fluxo de caixa]]." },
    ] },
    { id: "impressao", i: "printer", t: "Impressora de cupom", r: "Cada aparelho tem a própria configuração.", ir: "ajustes/impressao", c: [
      { cab: ["Como imprimir", "Para quê"], t: [
        ["[[Pela janela de impressão]]", "Qualquer impressora instalada no Windows, no Android ou no iPhone (AirPrint). É o jeito mais simples."],
        ["[[Direto na térmica, por cabo ou Bluetooth]]", "Impressora de cupom ESC/POS, no Chrome ou no Edge. Sai sem abrir janela, e pode cortar o papel e abrir a gaveta."],
        ["[[Pelo aplicativo RawBT, no Android]]", "Impressora Bluetooth no celular. O RawBT é instalado da Play Store."],
      ] },
      { p: ["Escolha a largura da bobina, 80 ou 58 mm.", "Toque em [[Imprimir teste]].", "Se quiser, ligue [[Imprimir sozinho ao fechar a venda]]."] },
      { cuidado: "O cupom não é documento fiscal. O sistema não emite NFC-e, que exige certificado digital, credenciamento na Secretaria da Fazenda do estado e um emissor próprio. Se a padaria já emite por outro programa, continue nele." },
    ] },
    { id: "naplanilha", i: "sheet", t: "O que mexer na planilha", r: "E o que só consultar.", c: [
      { cab: ["Aba", "Pode editar?"], t: [
        ["Produtos, Financeiro, Clientes, Formas de pagamento, Categorias, Configurações", "Sim. O que mudar aqui chega aos aparelhos, e fica no histórico com o nome Planilha."],
        ["Funcionários", "Sim, menos o horário e as mudanças na escala, que se mudam no aplicativo. A senha não aparece ali."],
        ["Vendas, Itens vendidos, Encomendas, Movimentos, Caixa, Alterações", "Não. Filtre, some e faça gráficos à vontade, mas não mude o que está escrito."],
      ] },
      { l: ["Mudar a coluna Estoque acerta o saldo, e a diferença fica registrada.", "Colunas podem mudar de lugar, e você pode criar outras. As que começam com _ são do sistema.", "Apagou uma aba ou coluna sem querer? Menu {{Padaria}} > {{Instalar ou reparar as abas}}."] },
    ] },
    { id: "cuidar", i: "shield-check", t: "Cópias, atualização e segurança", r: "O que fazer de vez em quando.", ir: "ajustes/aparelho", c: [
      { cab: ["Tarefa", "Como"], t: [
        ["Cópia de segurança", "Com a planilha ligada, os dados já estão no Google Drive. Como reforço, use [[Baixar cópia]] em Ajustes > Aparelho, uma vez por mês. Sem a planilha, toda semana."],
        ["Trocar de aparelho", "Instale no novo e ligue com o convite. O histórico vem da planilha."],
        ["Aparelho perdido ou roubado", "Em Ajustes > Planilha, use [[Trocar chave ou endereço]]. A tela mostra os três passos. Depois, abra o QR code novo em cada um dos outros."],
        ["Atualizar o aplicativo", "Arraste o arquivo novo no Netlify, na mesma página, como mostra a parte 1. Os aparelhos mostram o botão [[Atualizar]] na próxima vez que forem abertos, ou em até seis horas."],
        ["Atualizar o código da planilha", "Só quando a tela pedir. Toque em [[Copiar código]], cole no Apps Script no lugar do antigo e salve. Em {{Implantar}} > {{Gerenciar implantações}}, clique no lápis, escolha {{Nova versão}} e {{Implantar}}. O endereço continua o mesmo."],
      ] },
      { cuidado: "O link de convite dá uma cópia dos dados a quem o recebe. Mostre só para quem trabalha na padaria, e ligue só aparelhos de confiança." },
    ] },
    { id: "problemas", i: "circle-help", t: "Quando algo não funciona", r: "Os casos mais prováveis.", c: [
      { cab: ["O que acontece", "O que fazer"], t: [
        ["Em outro aparelho aparece um login do Netlify", "Falta tornar a página pública. A parte 1 mostra onde."],
        ["“Ver problema” no menu", "Toque nele. A tela diz o que houve. Quase sempre é a implantação que não está como {{Qualquer pessoa}}, ou o código sem {{Nova versão}}."],
        ["Registros recusados", "Em Ajustes > Planilha, leia o motivo de cada um e escolha [[Autorizar e enviar]] ou [[Descartar]]. Quando outro aparelho já tinha resolvido, como em uma conta recebida duas vezes, só dá para descartar."],
        ["O iPhone abriu vazio", "Foi aberto pelo ícone, mas a padaria foi criada no Safari. Toque em [[Já tenho a planilha]] e cole o convite."],
        ["O preço mudou na planilha e não no aparelho", "Espere três minutos ou, em Ajustes > Planilha, toque em [[Sincronizar]]."],
        ["O Pix não mostra QR code", "Falta a chave em Ajustes, na aba [[Padaria]]."],
        ["Sobra papel ou o cupom sai cortado", "Na janela de impressão, escolha o tamanho da bobina, margens “Nenhuma” e escala 100%."],
      ] },
      { h: "O que o sistema não faz" },
      { l: ["Não emite nota fiscal.", "Não consulta o banco para confirmar o Pix.", "Não registra ponto nem calcula a folha de pagamento."] },
    ] },
  ];

  /* "Toque em [[Cobrar]]" vira pedaços: texto comum, rótulo daqui, rótulo de fora e destaque */
  function pedacos(texto) {
    const partes = [], er = /\[\[(.+?)\]\]|\{\{(.+?)\}\}|\*\*(.+?)\*\*/g;
    let ini = 0;
    for (let m = er.exec(texto); m; m = er.exec(texto)) {
      if (m.index > ini) partes.push({ t: "texto", v: texto.slice(ini, m.index) });
      partes.push(m[1] ? { t: "rotulo", v: m[1] } : m[2] ? { t: "fora", v: m[2] } : { t: "forte", v: m[3] });
      ini = er.lastIndex;
    }
    if (ini < texto.length) partes.push({ t: "texto", v: texto.slice(ini) });
    return partes;
  }
  /* todos os textos de uma parte, para a busca e para o teste */
  const textos = (parte) => [parte.t, parte.r].concat(...parte.c.map((b) => (typeof b === "string" ? [b] : [].concat(b.h || [], b.p || [], b.l || [], ...(b.t || []), b.dica || [], b.cuidado || [], b.leg || []))));
  const titulo = (parte) => (parte.n ? parte.n + ". " : "") + parte.t;

  P.manual = {
    pedacos, textos, titulo,
    usuario: { v: "usuario", t: "Para quem atende", titulo: "Manual do usuário", sub: "Vender, cuidar do caixa e anotar encomendas", anote: ["Endereço do aplicativo", "Quem administra", "Telefone"], pdf: "manual/manual-do-usuario.pdf", partes: USUARIO },
    administrador: { v: "administrador", t: "Para quem administra", titulo: "Manual do administrador", sub: "Instalar, cadastrar pessoas e cuidar da padaria", anote: ["Endereço da padaria na internet", "Conta Google usada", "Nome da planilha"], pdf: "manual/manual-do-administrador.pdf", partes: ADMINISTRADOR },
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
