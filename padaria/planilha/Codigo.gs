/**
 * PADARIA: base de dados na planilha do Google
 *
 * Este código mora dentro da planilha (Extensões > Apps Script). Ele cria as abas e
 * conversa com o aplicativo. Não há servidor para manter: quem executa é a própria
 * conta Google dona da planilha, sem custo.
 *
 * Para instalar, siga Ajustes > Planilha no aplicativo. O botão "Copiar
 * código" de lá já preenche a chave abaixo.
 *
 * O que pode ser editado à mão: Produtos, Financeiro, Clientes, Formas de pagamento, Categorias,
 * Configurações e, em Funcionários, tudo menos o horário e a escala, que se mudam no aplicativo. As
 * abas Vendas, Itens vendidos, Encomendas, Movimentos, Caixa e Alterações são o registro do
 * aplicativo: consulte e filtre à vontade, mas não edite. O que for mudado à mão também entra em
 * Alterações.
 */

const SEM_CHAVE = 'TROQUE-ESTA-CHAVE';
const CHAVE = 'TROQUE-ESTA-CHAVE';
const APLICATIVO = '';
const FUSO = 'America/Sao_Paulo';
const VERSAO = 3;

/**
 * Uma aba aberta para leitura e gravação.
 * @typedef {{ sh: GoogleAppsScript.Spreadsheet.Sheet, def: any, pos: Object<string, number>, largura: number,
 *   grupos: { ini: number, ids: string[] }[], ultima: number, linhas: any[][],
 *   mudancas: Object<string, Object<string, any>> }} Tabela
 */

/** Cria as abas que faltam e repara colunas apagadas. Pode rodar quantas vezes quiser. */
function instalar() {
  /* a tela do Google deixa desmarcar permissões: se faltou alguma, ele pergunta de novo aqui */
  if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('planilha', ss.getId());
  if (CHAVE === SEM_CHAVE && !props.getProperty('chave')) props.setProperty('chave', Utilities.getUuid().replace(/-/g, ''));
  if (String(ss.getSpreadsheetLocale()).indexOf('pt') !== 0) ss.setSpreadsheetLocale('pt_BR');
  if (ss.getSpreadsheetTimeZone() !== FUSO) ss.setSpreadsheetTimeZone(FUSO);
  Object.keys(ABAS).forEach(function (k, i) { prepararAba_(ss, k, i); });
  ss.getSheets().forEach(function (sh) {
    const vazia = sh.getLastRow() === 0 && /^(Página|Pagina|Planilha|Sheet|Folha)\s?1$/i.test(sh.getName());
    if (vazia && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
  /* numeração das mudanças: continua de onde a planilha parou, mesmo em uma cópia */
  let seq = Number(props.getProperty('seq')) || 0;
  EM_ORDEM.forEach(function (k) {
    const t = cabecalho_(ss, k);
    coluna_(t, '_seq').forEach(function (n) { seq = Math.max(seq, Number(n) || 0); });
  });
  props.setProperty('seq', String(seq));
  ss.toast('Abas prontas. Agora publique em Implantar > Nova implantação > App da Web.', 'Padaria', 15);
}

/** Mostra o convite, o endereço e a chave, para ligar outro aparelho sem o primeiro por perto. */
function mostrarConexao() {
  /* o endereço que os aparelhos usam: o que o Google informa ao script nem sempre é o publicado */
  const url = PropertiesService.getScriptProperties().getProperty('endereco');
  const convite = url && APLICATIVO ? APLICATIVO + '#conectar=' + Utilities.base64EncodeWebSafe(JSON.stringify([url, chave_()])).replace(/=+$/, '') : '';
  SpreadsheetApp.getUi().alert('Ligar outro aparelho',
    (convite ? 'Abra este convite no outro aparelho:\n\n' + convite + '\n\nSe a Padaria já estiver instalada nele, toque em Já tenho a planilha e cole o convite. Mostre só para quem é da padaria.\n\n'
      : 'No outro aparelho, abra a Padaria, toque em Já tenho a planilha e use o endereço e a chave.\n\n')
    + 'Endereço:\n' + (url || 'nenhum aparelho se ligou ainda. Copie em Extensões > Apps Script, no botão Implantar > Gerenciar implantações. Ele termina em /exec.')
    + '\n\nChave:\n' + chave_(), SpreadsheetApp.getUi().ButtonSet.OK);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Padaria')
    .addItem('Instalar ou reparar as abas', 'instalar')
    .addItem('Ver dados de conexão', 'mostrarConexao')
    .addItem('Recuperar o acesso de um administrador', 'recuperarAcesso')
    .addToUi();
}

/**
 * Para quem esqueceu a senha e perdeu o código de recuperação. Quem abre a planilha é o dono dos
 * dados, então é daqui que o acesso volta: sai um código, que vale como senha uma vez só.
 */
function recuperarAcesso() {
  const ui = SpreadsheetApp.getUi(), titulo = 'Recuperar o acesso', props = PropertiesService.getScriptProperties();
  const trava = LockService.getScriptLock();
  trava.waitLock(25000);
  try {
    const c = contexto_(planilha_(props.getProperty('planilha')));
    c.usuarios = lerUsuarios_(c);
    const adms = c.usuarios.lista.filter(function (u) { return u.ativo && u.perfil === ACESSO.ADMIN; });
    if (!c.usuarios.lista.length) { ui.alert(titulo, 'Ainda não há usuários. Abra o aplicativo: ele pede para criar o administrador.', ui.ButtonSet.OK); return; }
    if (!adms.length) { ui.alert(titulo, 'Não há administrador ativo. Na aba Funcionários, na linha de quem vai administrar, mude Acesso para Administrador e Ativo para Sim. Depois volte aqui.', ui.ButtonSet.OK); return; }
    let u = adms[0];
    if (adms.length > 1) {
      const r = ui.prompt(titulo, 'De quem? Digite o usuário: ' + adms.map(function (x) { return x.login; }).join(', '), ui.ButtonSet.OK_CANCEL);
      if (r.getSelectedButton() !== ui.Button.OK) return;
      u = adms.filter(function (x) { return x.login === login_(r.getResponseText()); })[0];
      if (!u) { ui.alert(titulo, 'Não há administrador com esse usuário.', ui.ButtonSet.OK); return; }
    } else if (ui.alert(titulo, 'Criar um código novo para ' + u.nome + '? A senha atual deixa de valer.', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
    const codigo = codigo_(12), sal = codigo_(24), k = hmac_(codigo, sal);
    trocarChave_(c, u, { sal: sal, voltas: 0, prova: prova_(k), trocar: true }, k, false);
    gravarMudancas_(c.usuarios.t);
    const seq = (Number(props.getProperty('seq')) || 0) + 1;
    props.setProperty('seq', String(seq));
    aMao_(c, 'Deu código novo', 'Funcionário', u.id, u.nome, []);
    c.mao[0].seq = seq;
    acrescentar_(cabecalho_(c.ss, 'alteracoes'), c.mao.map(linhaRegistro_(c)));
    ui.alert('Código para ' + u.nome, 'No aplicativo, entre com o usuário "' + u.login + '" e, no lugar da senha, este código:\n\n' + codigo.toUpperCase().replace(/(.{4})(?=.)/g, '$1-')
      + '\n\nEm seguida ele pede uma senha nova. Se o aparelho já estava aberto, use antes o botão Atualizar da tela de entrada.', ui.ButtonSet.OK);
  } finally {
    trava.releaseLock();
  }
}

/**
 * Recalcula a margem na hora em que alguém digita preço ou custo na aba Produtos.
 * @param {GoogleAppsScript.Events.SheetsOnEdit} e
 */
function onEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== ABAS.produtos.nome || e.range.getLastRow() < 2) return;
  const t = cabecalho_(e.source || SpreadsheetApp.getActiveSpreadsheet(), 'produtos');
  const de = e.range.getColumn() - 1, ate = e.range.getLastColumn() - 1;
  const toca = [t.pos.preco, t.pos.custo].some(function (c) { return c >= de && c <= ate; });
  if (!toca) return;
  const l1 = Math.max(2, e.range.getRow()), n = e.range.getLastRow() - l1 + 1;
  const precos = sh.getRange(l1, t.pos.preco + 1, n, 1).getValues();
  const custos = sh.getRange(l1, t.pos.custo + 1, n, 1).getValues();
  sh.getRange(l1, t.pos.margem + 1, n, 1).setNumberFormat(FORMATOS.pct).setValues(precos.map(function (p, k) { return [margem_(numero_(p[0]), numero_(custos[k][0]))]; }));
}

function doGet() {
  return ContentService.createTextOutput('Planilha da padaria publicada. Copie o endereço desta página e cole no aplicativo, em Ajustes > Planilha.');
}

/** @param {GoogleAppsScript.Events.DoPost} e */
function doPost(e) {
  let r;
  try {
    const pedido = JSON.parse(e.postData.contents);
    if (!pedido || String(pedido.chave) !== chave_()) throw erro_('chave', 'A chave de conexão não confere.');
    const trava = LockService.getScriptLock();
    if (!trava.tryLock(25000)) throw erro_('ocupada', 'A planilha está atendendo outro aparelho.');
    try {
      r = sincronizar_(pedido);
    } finally {
      trava.releaseLock();
    }
  } catch (x) {
    r = { ok: false, erro: x.codigo || 'falha', mensagem: (deProgramacao_(x) ? 'A planilha encontrou um erro que não esperava: ' : '') + String((x && x.message) || x), versao: VERSAO };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

/* ======================= abas e colunas ======================= */

/* Colunas com "_" na frente são do sistema e ficam ocultas. O script acha cada coluna
   pelo título, então elas podem ser movidas de lugar e novas podem ser acrescentadas. */
const SIM_NAO = ['Sim', 'Não'], ADMINISTRADOR = 'Administrador', USUARIO = 'Usuário', SEM_ACESSO = 'Sem acesso';
const ABAS = {
  produtos: {
    nome: 'Produtos', cor: '#ffc72c',
    colunas: [
      col_('codigo', 'Código', 70, 'texto', { nota: 'Número curto que o caixa digita. Em branco, é criado sozinho.' }),
      col_('nome', 'Produto', 230, 'texto'),
      col_('descricao', 'Descrição', 260, 'texto'),
      col_('categoria', 'Categoria', 130, 'texto'),
      col_('tipo', 'Tipo', 130, 'texto', { lista: ['Produção própria', 'Revenda', 'Insumo'], nota: 'Insumo (farinha, fermento) tem estoque, mas não aparece na tela de venda.' }),
      col_('unidade', 'Unidade', 80, 'texto', { nota: 'un, kg, L, dz, pct. Com kg, o caixa pede o peso.' }),
      col_('preco', 'Preço', 90, 'dinheiro'),
      col_('custo', 'Custo', 90, 'custo', { nota: 'Quanto custa uma unidade (ou um quilo). Sem ele não há controle de margem.' }),
      col_('margem', 'Margem %', 90, 'pct', { nota: 'Calculada: (preço - custo) / preço. Não digite aqui.' }),
      col_('margemMinima', 'Margem mínima %', 120, 'pct', { nota: 'Em branco, vale a margem mínima geral da aba Configurações.' }),
      col_('controla', 'Controla estoque', 120, 'texto', { lista: SIM_NAO }),
      col_('estoque', 'Estoque', 90, 'qtd', { nota: 'Mude aqui para acertar o saldo: a diferença é registrada em Movimentos.' }),
      col_('minimo', 'Estoque mínimo', 110, 'qtd'),
      col_('perguntar', 'Pergunta a quantidade', 150, 'texto', { lista: SIM_NAO, nota: 'Sim abre o teclado de quantidade quando o item é tocado na venda. Bom para o pão vendido por unidade.' }),
      col_('barras', 'Código de barras', 130, 'texto'),
      col_('promoPreco', 'Preço promocional', 120, 'dinheiro', { nota: 'Vale no lugar do preço enquanto a promoção durar. Apague para acabar com ela.' }),
      col_('promoDe', 'Promoção de', 100, 'data', { nota: 'Primeiro dia da promoção. Em branco, já está valendo.' }),
      col_('promoAte', 'Promoção até', 100, 'data', { nota: 'Último dia da promoção. Em branco, vale até alguém tirar.' }),
      col_('validade', 'Validade (dias)', 100, 'qtd', { nota: 'Quantos dias o produto dura depois de feito. Sai na etiqueta e avisa o que está para vencer.' }),
      col_('ativo', 'Ativo', 70, 'texto', { lista: SIM_NAO }),
      col_('_id', '_id', 60, 'texto'), col_('_estoque', '_estoque', 60, 'qtd'), col_('_contado', '_contado', 60, 'texto'), col_('_receita', '_receita', 60, 'texto'),
    ],
  },
  financeiro: {
    nome: 'Financeiro', cor: '#0b7a5b',
    colunas: [
      col_('vencimento', 'Vencimento', 100, 'data'),
      col_('tipo', 'Tipo', 90, 'texto', { lista: ['Saída', 'Entrada'] }),
      col_('categoria', 'Categoria', 170, 'texto'),
      col_('descricao', 'Descrição', 280, 'texto'),
      col_('valor', 'Valor', 100, 'dinheiro'),
      col_('situacao', 'Situação', 100, 'texto', { lista: ['Pago', 'Pendente'] }),
      col_('pagoEm', 'Pago em', 100, 'data'),
      col_('forma', 'Forma', 120, 'texto'),
      col_('obs', 'Observação', 220, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_origem', '_origem', 60, 'texto'), col_('_caixa', '_caixa', 60, 'texto'), col_('_hora', '_hora', 60, 'texto'),
    ],
  },
  vendas: {
    nome: 'Vendas', cor: '#3b2317', registro: true,
    colunas: [
      col_('numero', 'Número', 80, 'texto'), col_('quando', 'Data', 130, 'dataHora'), col_('itens', 'Itens', 320, 'texto'),
      col_('subtotal', 'Subtotal', 90, 'dinheiro'), col_('desconto', 'Desconto', 90, 'dinheiro'), col_('total', 'Total', 90, 'dinheiro'),
      col_('custo', 'Custo', 90, 'dinheiro'), col_('lucro', 'Margem R$', 90, 'dinheiro'), col_('margem', 'Margem %', 90, 'pct'),
      col_('pagamento', 'Pagamento', 170, 'texto'), col_('cliente', 'Cliente', 130, 'texto'), col_('operador', 'Operador', 110, 'texto'),
      col_('aparelho', 'Aparelho', 110, 'texto'), col_('situacao', 'Situação', 100, 'texto'), col_('obs', 'Observação', 200, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_seq', '_seq', 60, 'qtd'), col_('_data', '_data', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  itens: {
    nome: 'Itens vendidos', cor: '#3b2317', registro: true,
    colunas: [
      col_('quando', 'Data', 130, 'dataHora'), col_('numero', 'Venda', 80, 'texto'), col_('codigo', 'Código', 70, 'texto'), col_('nome', 'Produto', 230, 'texto'),
      col_('categoria', 'Categoria', 130, 'texto'), col_('qtd', 'Quantidade', 100, 'qtd'), col_('un', 'Unidade', 80, 'texto'), col_('preco', 'Preço', 90, 'dinheiro'),
      col_('desc', 'Desconto', 90, 'dinheiro'), col_('total', 'Total', 90, 'dinheiro'), col_('custo', 'Custo', 90, 'dinheiro'), col_('lucro', 'Margem R$', 90, 'dinheiro'),
      col_('situacao', 'Situação', 100, 'texto'), col_('_venda', '_venda', 60, 'texto'),
    ],
  },
  encomendas: {
    nome: 'Encomendas', cor: '#0b7a5b', registro: true,
    colunas: [
      col_('numero', 'Número', 80, 'texto'), col_('entrega', 'Entrega', 130, 'dataHora'), col_('cliente', 'Cliente', 160, 'texto'), col_('telefone', 'Telefone', 120, 'texto'), col_('itens', 'Itens', 320, 'texto'),
      col_('total', 'Total', 90, 'dinheiro'), col_('sinal', 'Sinal', 90, 'dinheiro'), col_('situacao', 'Situação', 100, 'texto'), col_('obs', 'Observação', 240, 'texto'),
      col_('operador', 'Atendente', 110, 'texto'), col_('aparelho', 'Aparelho', 110, 'texto'), col_('criada', 'Feita em', 130, 'dataHora'), col_('fim', 'Encerrada em', 130, 'dataHora'),
      col_('_id', '_id', 60, 'texto'), col_('_seq', '_seq', 60, 'qtd'), col_('_data', '_data', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  movimentos: {
    nome: 'Movimentos', cor: '#3b2317', registro: true,
    colunas: [
      col_('quando', 'Data', 130, 'dataHora'), col_('tipo', 'Tipo', 130, 'texto'), col_('codigo', 'Código', 70, 'texto'), col_('nome', 'Produto', 230, 'texto'),
      col_('qtd', 'Quantidade', 100, 'qtd'), col_('un', 'Unidade', 80, 'texto'), col_('custo', 'Custo unitário', 110, 'custo'), col_('valor', 'Valor', 90, 'dinheiro'),
      col_('saldo', 'Saldo', 90, 'qtd'), col_('vence', 'Vence em', 90, 'data'), col_('fornecedor', 'Fornecedor', 160, 'texto'), col_('motivo', 'Motivo', 180, 'texto'),
      col_('operador', 'Operador', 110, 'texto'), col_('aparelho', 'Aparelho', 110, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_seq', '_seq', 60, 'qtd'), col_('_data', '_data', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  caixas: {
    nome: 'Caixa', cor: '#3b2317', registro: true,
    colunas: [
      col_('abertura', 'Abertura', 130, 'dataHora'), col_('operador', 'Abriu', 120, 'texto'), col_('aparelho', 'Aparelho', 110, 'texto'),
      col_('fundo', 'Começou com', 110, 'dinheiro'), col_('vendas', 'Vendas em dinheiro', 130, 'dinheiro'),
      col_('entradas', 'Outras entradas', 120, 'dinheiro', { nota: 'Suprimentos, fiado e sinal recebidos em dinheiro.' }),
      col_('saidas', 'Saídas', 90, 'dinheiro', { nota: 'Sangrias e contas pagas com o dinheiro da gaveta. Cada uma, com o nome de quem retirou, está em Alterações.' }),
      col_('esperado', 'Devia ter', 90, 'dinheiro'), col_('contado', 'Terminou com', 110, 'dinheiro'), col_('diferenca', 'Diferença', 90, 'dinheiro'),
      col_('fechamento', 'Fechamento', 130, 'dataHora'), col_('fechou', 'Fechou', 120, 'texto'), col_('ficou', 'Ficou na gaveta', 120, 'dinheiro', { nota: 'O que foi contado, menos o que alguém retirou depois do fechamento.' }),
      col_('obs', 'Observação', 200, 'texto'), col_('_id', '_id', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  alteracoes: {
    nome: 'Alterações', cor: '#3b2317', registro: true,
    colunas: [
      col_('quando', 'Data', 130, 'dataHora'), col_('nome', 'Quem', 130, 'texto'), col_('acao', 'Ação', 150, 'texto'), col_('tipo', 'O que', 80, 'texto'), col_('sobre', 'Qual', 210, 'texto'),
      col_('mudou', 'Detalhe', 460, 'texto', { corta: true }), col_('liberou', 'Autorizado por', 130, 'texto'), col_('aparelho', 'Aparelho', 110, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_seq', '_seq', 60, 'qtd'), col_('_data', '_data', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  clientes: {
    nome: 'Clientes', cor: '#c4620e',
    colunas: [
      col_('nome', 'Nome', 200, 'texto', { nota: 'Do jeito que é escrito na venda fiado. Maiúscula e acento não fazem diferença.' }),
      col_('telefone', 'Telefone', 130, 'texto'),
      col_('limite', 'Limite de fiado', 120, 'dinheiro', { nota: 'Em branco, vale o limite geral da aba Configurações. Zero quer dizer que não compra fiado.' }),
      col_('obs', 'Observação', 260, 'texto'), col_('_id', '_id', 60, 'texto'),
    ],
  },
  formas: {
    nome: 'Formas de pagamento', cor: '#c4620e',
    colunas: [
      col_('nome', 'Forma', 160, 'texto'),
      col_('tipo', 'Tipo', 110, 'texto', { lista: ['Dinheiro', 'Pix', 'Cartão', 'Vale', 'Fiado', 'Outro'] }),
      col_('taxa', 'Taxa %', 90, 'pct2', { nota: 'A taxa do contrato da sua maquininha.' }),
      col_('prazo', 'Prazo (dias)', 100, 'qtd', { nota: 'Em quantos dias o dinheiro cai na conta.' }),
      col_('ativa', 'Ativa', 80, 'texto', { lista: SIM_NAO }),
    ],
    inicial: [['Dinheiro', 'Dinheiro', 0, 0, 'Sim'], ['Pix', 'Pix', 0, 0, 'Sim'], ['Débito', 'Cartão', 0, 1, 'Sim'], ['Crédito', 'Cartão', 0, 30, 'Sim'],
      ['Vale-refeição', 'Vale', 0, 30, 'Sim'], ['Fiado', 'Fiado', 0, 30, 'Sim']],
  },
  categorias: {
    nome: 'Categorias', cor: '#c4620e',
    colunas: [
      col_('nome', 'Categoria', 200, 'texto'),
      col_('tipo', 'Tipo', 100, 'texto', { lista: ['Saída', 'Entrada'] }),
      col_('resultado', 'Entra no resultado', 150, 'texto', { lista: SIM_NAO, nota: 'Fornecedores fica como Não: o custo da mercadoria já é descontado quando ela é vendida.' }),
    ],
    inicial: [['Fornecedores', 'Saída', 'Não'], ['Salários e encargos', 'Saída', 'Sim'], ['Aluguel', 'Saída', 'Sim'], ['Energia, água e gás', 'Saída', 'Sim'],
      ['Impostos e taxas', 'Saída', 'Sim'], ['Embalagens e limpeza', 'Saída', 'Sim'], ['Manutenção', 'Saída', 'Sim'], ['Outras despesas', 'Saída', 'Sim'],
      ['Equipamentos', 'Saída', 'Não'], ['Retirada dos sócios', 'Saída', 'Não'], ['Outras receitas', 'Entrada', 'Sim'], ['Fiado recebido', 'Entrada', 'Não'], ['Sinal de encomenda', 'Entrada', 'Não'],
      ['Aporte dos sócios', 'Entrada', 'Não']],
  },
  config: {
    nome: 'Configurações', cor: '#c4620e',
    colunas: [col_('item', 'Item', 320, 'texto'), col_('valor', 'Valor', 340, 'texto', { corta: true }), col_('_chave', '_chave', 60, 'texto')],
    inicial: [['Nome da padaria', '', 'nome'], ['Endereço', '', 'endereco'], ['Telefone', '', 'telefone'], ['CNPJ', '', 'cnpj'],
      ['Mensagem no fim do cupom', 'Obrigado pela preferência!', 'rodape'], ['Margem mínima %', '30', 'margemMinima'],
      ['Tipo da chave Pix (CPF ou CNPJ, Celular, E-mail, Aleatória)', '', 'pixTipo'], ['Chave Pix', '', 'pixChave'], ['Nome de quem recebe o Pix', '', 'pixNome'],
      ['Cidade de quem recebe o Pix', '', 'pixCidade'], ['Saldo de partida do fluxo de caixa', '0', 'saldoInicial'], ['Data do saldo de partida', '', 'saldoData'],
      ['Limite de fiado por cliente (em branco, sem limite)', '', 'limiteFiado'], ['Horas de trabalho por semana na escala (em branco, o limite da lei)', '', 'horasSemana'], ['Logo (escolha a imagem pelo aplicativo; apague para tirar)', '', 'logo']],
  },
  usuarios: {
    nome: 'Funcionários', cor: '#c4620e',
    colunas: [
      col_('nome', 'Nome', 200, 'texto'), col_('funcao', 'Função', 130, 'texto'), col_('telefone', 'Telefone', 130, 'texto'), col_('admissao', 'Admissão', 100, 'data'),
      col_('login', 'Usuário', 130, 'texto', { nota: 'O que a pessoa digita para entrar no aplicativo. Em branco, é criado a partir do nome.' }),
      col_('perfil', 'Acesso', 130, 'texto', { lista: [ADMINISTRADOR, USUARIO, SEM_ACESSO], nota: 'Administrador faz tudo. Usuário vende, anota encomenda, recebe fiado, registra produção e perda e abre e fecha o caixa. Sem acesso fica só no cadastro e na escala.' }),
      col_('sangria', 'Faz sangria', 100, 'texto', { lista: SIM_NAO, nota: 'Sim deixa a pessoa retirar dinheiro da gaveta com a senha dela. Quem é administrador sempre pode.' }),
      col_('ativo', 'Ativo', 70, 'texto', { lista: SIM_NAO, nota: 'Mude para Não quando alguém sair da equipe. O que a pessoa fez continua registrado.' }),
      col_('horario', 'Horário', 340, 'texto', { corta: true, nota: 'Escrito pelo aplicativo. Para mudar, use Funcionários ou Escala, no aplicativo.' }),
      col_('mudancas', 'Mudanças na escala', 300, 'texto', { corta: true, nota: 'Folgas, férias e trocas que estavam por vir na última vez em que a escala desta pessoa mudou.' }),
      col_('_id', '_id', 60, 'texto'), col_('_acesso', '_acesso', 60, 'texto'), col_('_segredo', '_segredo', 60, 'texto'), col_('_horarios', '_horarios', 60, 'texto'), col_('_dias', '_dias', 60, 'texto'),
    ],
  },
  vistos: {
    nome: 'Conferência', cor: '#8a8078', registro: true, oculta: true,
    colunas: [
      col_('_id', 'Registro', 260, 'texto', { sistema: false, nota: 'Como cada cadastro estava na última sincronização. É assim que a planilha percebe o que foi mudado à mão.' }),
      col_('visto', 'Último valor', 600, 'texto', { corta: true }),
    ],
  },
};
const CONFIG_NUMERO = { margemMinima: true, saldoInicial: true };
/* Abas em que cada linha tem um número de ordem: é por ele que os aparelhos pedem só o que é novo */
const EM_ORDEM = ['vendas', 'movimentos', 'alteracoes', 'encomendas'];

function col_(id, titulo, largura, tipo, op) {
  return Object.assign({ id: id, titulo: titulo, largura: largura, tipo: tipo, sistema: id.charAt(0) === '_' }, op || {});
}
const FORMATOS = {
  texto: '@', dinheiro: '#,##0.00', custo: '#,##0.00##', pct: '0.0"%"', pct2: '0.00"%"', qtd: 'General', data: 'dd/mm/yyyy', dataHora: 'dd/mm/yyyy hh:mm',
};

/**
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {string} chave
 * @param {number} ordem
 */
function prepararAba_(ss, chave, ordem) {
  const def = ABAS[chave];
  let sh = ss.getSheetByName(def.nome);
  const nova = !sh;
  if (nova) sh = ss.insertSheet(def.nome, ordem);
  const n = def.colunas.length;
  if (nova) {
    if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
    if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
    sh.setTabColor(def.cor);
  }
  if (sh.getMaxRows() < 2) sh.insertRowsAfter(1, 100);
  const largura = sh.getLastColumn();
  const titulos = largura ? sh.getRange(1, 1, 1, largura).getValues()[0].map(function (t) { return String(t).trim(); }) : [];
  def.colunas.forEach(function (c) {
    let k = titulos.indexOf(c.titulo);
    if (k < 0) {
      k = titulos.length;
      titulos.push(c.titulo);
      if (sh.getMaxColumns() < k + 1) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
      const cab = sh.getRange(1, k + 1);
      cab.setNumberFormat('@').setValue(c.titulo).setFontWeight('bold').setBackground('#3b2317').setFontColor('#ffffff');
      if (c.nota) cab.setNote(c.nota);
      sh.setColumnWidth(k + 1, c.largura);
      const corpo = sh.getRange(2, k + 1, sh.getMaxRows() - 1, 1);
      corpo.setNumberFormat(FORMATOS[c.tipo]);
      if (c.lista) corpo.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(c.lista, true).setAllowInvalid(true).build());
      if (c.corta) corpo.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP); // texto comprido não estica a linha
      if (c.sistema) sh.hideColumns(k + 1);
    }
  });
  if (!nova) return;
  sh.setFrozenRows(1);
  if (def.inicial) sh.getRange(2, 1, def.inicial.length, n).setValues(def.inicial);
  if (def.registro) sh.protect().setDescription('Registro do aplicativo: consulte, mas não edite').setWarningOnly(true);
  if (def.oculta) sh.hideSheet();
}

/**
 * Posição de cada coluna pelo título, sem ler o conteúdo.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {string} chave
 * @returns {Tabela}
 */
function cabecalho_(ss, chave) {
  const def = ABAS[chave];
  const sh = ss.getSheetByName(def.nome);
  if (!sh) throw erro_('abas', 'A aba "' + def.nome + '" não existe. Na planilha, use Padaria > Instalar ou reparar as abas.');
  const largura = Math.max(1, sh.getLastColumn());
  const titulos = sh.getRange(1, 1, 1, largura).getValues()[0].map(function (t) { return String(t).trim(); });
  const pos = /** @type {Object<string, number>} */ ({});
  def.colunas.forEach(function (c) {
    const k = titulos.indexOf(c.titulo);
    if (k < 0) throw erro_('abas', 'A coluna "' + c.titulo + '" sumiu da aba "' + def.nome + '". Na planilha, use Padaria > Instalar ou reparar as abas.');
    pos[c.id] = k;
  });
  /* colunas vizinhas são gravadas juntas; as que a pessoa criou no meio ficam intactas */
  const ordem = def.colunas.slice().sort(function (a, b) { return pos[a.id] - pos[b.id]; });
  const grupos = [];
  ordem.forEach(function (c) {
    const g = grupos[grupos.length - 1];
    if (g && g.ini + g.ids.length === pos[c.id]) g.ids.push(c.id);
    else grupos.push({ ini: pos[c.id], ids: [c.id] });
  });
  /* a identificação vai primeiro: linha gravada pela metade fica reconhecível */
  const temId = function (g) { return g.ids.some(function (id) { return id.charAt(0) === '_'; }) ? 0 : 1; };
  grupos.sort(function (a, b) { return temId(a) - temId(b); });
  return { sh: sh, def: def, pos: pos, largura: largura, grupos: grupos, ultima: sh.getLastRow(), linhas: [], mudancas: {} };
}
/**
 * A aba com o conteúdo. "linhas" fica como foi lida, para conferir na hora de gravar.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {string} chave
 */
function tabela_(ss, chave) {
  const t = cabecalho_(ss, chave);
  t.linhas = t.ultima > 1 ? t.sh.getRange(2, 1, t.ultima - 1, t.largura).getValues() : [];
  return t;
}
/**
 * @param {Tabela} t
 * @param {string} id
 * @returns {any[]}
 */
function coluna_(t, id) {
  return t.ultima > 1 ? t.sh.getRange(2, t.pos[id] + 1, t.ultima - 1, 1).getValues().map(function (l) { return l[0]; }) : [];
}

/**
 * Anota a mudança de uma célula; quem grava é gravarMudancas_.
 * @param {Tabela} t
 * @param {number} linha
 * @param {string} id
 * @param {any} valor
 */
function mudar_(t, linha, id, valor) {
  t.mudancas[id] = t.mudancas[id] || {};
  t.mudancas[id][linha] = valor == null ? '' : seguro_(valor);
}

/**
 * Entre a leitura e a gravação passam um ou dois segundos, tempo para alguém ordenar as
 * linhas ou digitar um preço. Por isso a aba é lida de novo: a linha é achada pela
 * identificação, e célula que a pessoa acabou de mudar fica como ela deixou.
 * @param {Tabela} t
 */
function gravarMudancas_(t) {
  const ids = Object.keys(t.mudancas);
  if (!ids.length) return;
  const n = t.sh.getLastRow() - 1;
  const atual = n > 0 ? t.sh.getRange(2, 1, n, t.largura).getValues() : [];
  const onde = localizar_(t, atual);
  ids.forEach(function (id) {
    const col = t.pos[id], m = t.mudancas[id], novo = {}, tipo = t.def.colunas.filter(function (c) { return c.id === id; })[0].tipo;
    Object.keys(m).forEach(function (l) {
      const de = Number(l) - 2, para = onde(de);
      if (para >= 0 && mesmo_(atual[para][col], t.linhas[de][col])) novo[para] = m[l];
    });
    /* linhas vizinhas vão juntas; as outras não são tocadas, porque podem ter fórmula da pessoa */
    const linhas = Object.keys(novo).map(Number).sort(function (a, b) { return a - b; });
    for (let i = 0; i < linhas.length;) {
      let j = i;
      while (j + 1 < linhas.length && linhas[j + 1] === linhas[j] + 1) j++;
      const faixa = t.sh.getRange(linhas[i] + 2, col + 1, j - i + 1, 1);
      if (tipo === 'pct' || tipo === 'pct2') faixa.setNumberFormat(FORMATOS[tipo]); // quem digita "40%" troca o formato da célula
      faixa.setValues(linhas.slice(i, j + 1).map(function (k) { return [novo[k]]; }));
      i = j + 1;
    }
  });
  t.mudancas = {};
}
/**
 * Diz onde está agora cada linha lida antes (-1 quando ela sumiu ou não dá para ter certeza).
 * @param {Tabela} t
 * @param {any[][]} atual
 * @returns {(k: number) => number}
 */
function localizar_(t, atual) {
  const c = '_id' in t.pos ? t.pos._id : t.pos._chave;
  const marca = function (l) { return String(l[c] || '') || JSON.stringify(l); };
  const parada = atual.length >= t.linhas.length && t.linhas.every(function (l, k) { return marca(l) === marca(atual[k]); });
  if (parada) return function (k) { return k < t.linhas.length ? k : -1; };
  const onde = Object.create(null);
  atual.forEach(function (l, k) { const id = marca(l); onde[id] = id in onde ? -1 : k; });
  return function (k) { const id = t.linhas[k] ? marca(t.linhas[k]) : ''; return id in onde ? onde[id] : -1; };
}
function ehData_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }
function mesmo_(a, b) { return ehData_(a) && ehData_(b) ? a.getTime() === b.getTime() : a === b; }

/**
 * Linhas novas, depois da última que existe agora (ou a partir da linha indicada).
 * @param {Tabela} t
 * @param {Object<string, any>[]} objetos
 * @param {number} [de]
 */
function acrescentar_(t, objetos, de) {
  if (!objetos.length) return;
  const primeira = de || Math.max(1, t.sh.getLastRow()) + 1;
  const precisa = primeira + objetos.length - 1;
  const tem = t.sh.getMaxRows();
  if (tem < precisa) t.sh.insertRowsAfter(tem, precisa - tem + 300);
  t.grupos.forEach(function (g) {
    t.sh.getRange(primeira, g.ini + 1, objetos.length, g.ids.length).setValues(objetos.map(function (o) {
      return g.ids.map(function (id) { return o[id] == null ? '' : seguro_(o[id]); });
    }));
  });
  t.ultima = precisa;
}

/**
 * Apaga linhas de baixo para cima, para uma não deslocar a outra.
 * @param {Tabela} t
 * @param {number[]} linhas
 */
function apagar_(t, linhas) {
  if (!linhas.length) return;
  const tem = t.sh.getMaxRows();
  if (tem - linhas.length < 2) t.sh.insertRowsAfter(tem, 50); // o Google não deixa a aba ficar só com o título
  linhas = linhas.slice().sort(function (a, b) { return b - a; });
  for (let i = 0; i < linhas.length;) {
    let j = i;
    while (j + 1 < linhas.length && linhas[j + 1] === linhas[j] - 1) j++;
    t.sh.deleteRows(linhas[j], j - i + 1);
    i = j + 1;
  }
}

/* ======================= desfazer ======================= */

/* A planilha não tem transação: se o Google falhar no meio da gravação, uma venda poderia
   ficar registrada sem baixar o estoque. Por isso, antes de gravar, o script anota como
   estava. Se a gravação parou no meio, o pedido seguinte volta tudo ao ponto anterior, e o
   aparelho, que não recebeu resposta, reenvia. */
const DO_SALDO = ['estoque', '_estoque', '_contado', 'custo', 'margem', 'controla'];

function anotar_(c, props, seq) {
  const t = /** @type {Tabela} */ (c.produtos.t), porLinha = {}, celulas = [];
  c.produtos.lista.forEach(function (p) { if (p.linha) porLinha[p.linha] = p; });
  DO_SALDO.forEach(function (id) {
    Object.keys(t.mudancas[id] || {}).forEach(function (l) {
      const antes = t.linhas[Number(l) - 2][t.pos[id]];
      if (porLinha[l] && !ehData_(antes)) celulas.push([porLinha[l].id, id, antes, t.mudancas[id][l]]);
    });
  });
  const nota = JSON.stringify({ seq: seq, celulas: celulas, novos: c.produtos.lista.filter(function (p) { return !p.linha; }).map(function (p) { return p.id; }),
    antes: { vendas: c.alteradas.map(comoEstava_), encomendas: c.encomendas.filter(function (x) { return x.antes; }).map(comoEstava_) },
    contas: pares_(c.eram.contas), caixas: pares_(c.eram.caixas), tocados: c.tocados, mao: c.mao });
  const n = Math.ceil(nota.length / 8000); // cada propriedade guarda até 9 KB
  for (let k = 0; k < n; k++) props.setProperty('desfazer' + k, nota.slice(k * 8000, (k + 1) * 8000));
  props.setProperty('desfazer', String(n)); // por último: sem ele, os pedaços não valem
}

function comoEstava_(x) { return [x.doc.id, x.antes]; }
function pares_(m) { return Object.keys(m).map(function (id) { return [id, m[id]]; }); }
/* Conta ou caixa que o pedido vai mudar: guarda como estava. Vazio é o que nasceu nele. Sem isso, o pedido refeito
   acharia a conta já recebida, ou a retirada já feita, e a gaveta e o histórico não bateriam. */
function lembrar_(tab, eram, id) {
  const x = tab.porId[id];
  if (!(id in eram)) eram[id] = !x || !x.linha ? null : x.doc || semLinha_(x);
}
/* Venda ou encomenda que já estava na aba: a linha inteira é escrita de novo, menos o que a pessoa criou no meio */
function reescrever_(t, linha, o) {
  t.grupos.forEach(function (g) { t.sh.getRange(linha, g.ini + 1, 1, g.ids.length).setValues([g.ids.map(function (id) { return o[id] == null ? '' : seguro_(o[id]); })]); });
}
/* Os itens como saíram do balcão, antes das devoluções: a venda guarda só o que ficou com o cliente */
function comoSaiu_(v) {
  const r = v.itens.map(function (i) { return Object.assign({}, i, { valor: i.total }); });
  (v.devolvidos || []).forEach(function (d) {
    d.itens.forEach(function (i) {
      const x = r.filter(function (y) { return y.p === i.p && y.preco === i.preco; })[0];
      if (!x) { r.push(Object.assign({}, i)); return; }
      x.qtd = arred_(x.qtd + i.qtd, 3);
      x.valor = arred_(x.valor + i.valor, 2);
    });
  });
  return r;
}
/* Em Itens vendidos, a devolução é uma linha a mais, com a quantidade negativa. "_venda" dela é "venda/1", "venda/2"... */
function daVenda_(dono) { return String(dono).split('/')[0]; }

/**
 * Devolve o que o pedido interrompido tinha visto de mudança feita à mão ("mao") e os cadastros em que
 * ele ia mexer ("tocados"): sem isso, o que o aplicativo mudou pareceria digitado na planilha.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {GoogleAppsScript.Properties.Properties} props
 * @param {Object<string, string>} p
 * @returns {{ tocados: string[], mao: { doc: any, nasceu: string }[], preso: string }}
 */
function desfazer_(ss, props, p) {
  const n = Number(p.desfazer) || 0;
  if (!n) return { tocados: [], mao: [], preso: '' };
  let texto = '';
  for (let k = 0; k < n; k++) texto += p['desfazer' + k] || '';
  const nota = JSON.parse(texto);
  const novo = function (s) { return Number(s) > nota.seq; };

  const v = cabecalho_(ss, 'vendas'), i = cabecalho_(ss, 'itens'), m = cabecalho_(ss, 'movimentos'), h = cabecalho_(ss, 'alteracoes'), t = cabecalho_(ss, 'produtos'), e = cabecalho_(ss, 'encomendas');
  const dh = dataHora_(ss.getSpreadsheetTimeZone()), donos = coluna_(i, '_venda'), eram = Object.create(null);
  /* o que é novo sai; o que foi alterado volta a ser como estava. A numeração fica: repetir o envio de uma linha igual não muda nada */
  const voltar = function (tab, antes, linhaDe) {
    const seqs = coluna_(tab, '_seq'), por = Object.create(null), fora = Object.create(null);
    antes.forEach(function (x) { por[x[0]] = JSON.parse(x[1]); });
    coluna_(tab, '_id').forEach(function (id, k) {
      if (por[id]) reescrever_(tab, k + 2, linhaDe({ doc: por[id], seq: seqs[k] }, dh)); else if (novo(seqs[k])) fora[id] = k + 2;
    });
    Object.assign(eram, por);
    return fora;
  };
  const fora = voltar(v, nota.antes.vendas, linhaVenda_), foraE = voltar(e, nota.antes.encomendas, linhaEncomenda_);
  donos.forEach(function (dono, k) { const x = eram[daVenda_(dono)]; if (x) i.sh.getRange(k + 2, i.pos.situacao + 1).setValue(situacao_(x)); });
  apagar_(i, linhasOnde_(donos, function (dono) {
    const id = daVenda_(dono), n = Number(String(dono).split('/')[1]) || 0;
    return id in fora || (!!eram[id] && n > (eram[id].devolvidos || []).length);
  }));
  apagar_(e, Object.keys(foraE).map(function (id) { return foraE[id]; }));
  apagar_(m, linhasOnde_(coluna_(m, '_seq'), novo));
  apagar_(h, linhasOnde_(coluna_(h, '_seq'), novo));
  apagar_(v, Object.keys(fora).map(function (id) { return fora[id]; })); // a venda sai por último: é ela que aponta os itens

  const pids = coluna_(t, '_id');
  nota.celulas.forEach(function (x) {
    const linha = pids.indexOf(x[0]) + 2;
    if (linha < 2) return;
    const cel = t.sh.getRange(linha, t.pos[x[1]] + 1);
    if (mesmo_(cel.getValue(), x[3])) cel.setValue(x[2]);
  });
  /* contas e caixas: o que nasceu no pedido sai, o que mudou volta a ser como era, e o que foi excluído volta a existir */
  const repor = function (tab, pares, linhaDe) {
    const nasceram = dentro_(pares.filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; })), eram = pares.filter(function (x) { return !!x[1]; }), todas = coluna_(tab, '_id');
    apagar_(tab, linhasOnde_(todas, function (id) { return !!nasceram[id]; }));
    const ids = todas.filter(function (id) { return !nasceram[id]; });
    eram.forEach(function (x) { const k = ids.indexOf(x[0]); if (k >= 0) reescrever_(tab, k + 2, linhaDe(x[1])); });
    acrescentar_(tab, eram.filter(function (x) { return ids.indexOf(x[0]) < 0; }).map(function (x) { return linhaDe(x[1]); }));
  };
  repor(cabecalho_(ss, 'financeiro'), nota.contas, function (l) { return linhaConta_(l, ss.getSpreadsheetTimeZone()); });
  repor(cabecalho_(ss, 'caixas'), nota.caixas, function (d) { return linhaCaixa_(d, dh); });
  const novos = dentro_(nota.novos);
  apagar_(t, linhasOnde_(pids, function (id) { return !!novos[id]; }));
  SpreadsheetApp.flush();
  props.deleteProperty('desfazer');
  return { tocados: nota.tocados || [], mao: nota.mao || [], preso: '' };
}
function dentro_(lista) { const m = Object.create(null); lista.forEach(function (x) { m[x] = true; }); return m; }
function linhasOnde_(valores, f) {
  const r = [];
  valores.forEach(function (x, k) { if (f(x)) r.push(k + 2); });
  return r;
}

/* ======================= sincronização ======================= */

/** Tudo que um pedido usa enquanto é atendido. "mao" guarda o que foi mudado à mão; "registros", o que veio do aplicativo. */
function contexto_(ss) {
  const c = {
    ss: ss, fuso: ss.getSpreadsheetTimeZone(), aparelho: '', aparelhoId: '',
    vendas: [], alteradas: [], encomendas: [], movimentos: [], importadas: { vendas: [], movimentos: [] }, mao: [], registros: [], tocados: [], gravados: {}, achadas: Object.create(null), pedidas: Object.create(null), negadas: Object.create(null), eram: { contas: Object.create(null), caixas: Object.create(null) },
  };
  const hora = function (dias) { return Utilities.formatDate(new Date(Date.now() + dias * 864e5), c.fuso, "yyyy-MM-dd'T'HH:mm:ss"); };
  c.agora = hora(0);
  c.folga = hora(3); // senha trocada pela própria pessoa: a antiga ainda assina por três dias, em aparelho sem internet
  c.antigo = hora(-15); // registro de quem perdeu o acesso só é aceito se chegar em até quinze dias
  c.ontem = hora(-1);
  return c;
}

function sincronizar_(pedido) {
  const props = PropertiesService.getScriptProperties(), p = props.getProperties();
  const ss = planilha_(p.planilha);
  let caiu;
  try {
    caiu = desfazer_(ss, props, p);
  } catch (x) {
    if (!deProgramacao_(x)) throw x; // o Google falhou: o próximo pedido tenta de novo
    /* este erro se repetiria em todo pedido, e a planilha pararia para todos. A gravação fica como parou, com aviso em Alterações */
    caiu = { tocados: [], mao: [], preso: String(x.message) };
  }
  const endereco = texto_(pedido.endereco, 300);
  if (endereco !== p.endereco && /^https:\/\/script\.google\.com\/\S+\/exec$/.test(endereco)) props.setProperty('endereco', endereco);
  const c = contexto_(ss), seqAntes = Number(p.seq) || 0;
  c.aparelho = texto_((pedido.aparelho || {}).nome, 40);
  c.aparelhoId = texto_((pedido.aparelho || {}).id, 40);

  c.categorias = lerLista_(ss, 'categorias');
  c.formas = lerLista_(ss, 'formas');
  c.config = lerConfig_(c);
  c.produtos = lerProdutos_(c);
  c.financeiro = lerFinanceiro_(c);
  c.caixas = lerCaixas_(c);
  c.clientes = lerClientes_(c);
  c.usuarios = lerUsuarios_(c);
  c.vistos = lerVistos_(c);
  conferirMao_(c, caiu);
  if (caiu.preso) aMao_(c, 'Avisou', 'Estoque', '', 'Uma gravação parou no meio e não pôde ser desfeita', [['Confira', '', 'o saldo dos produtos e as últimas vendas'], ['Motivo', '', caiu.preso]]);

  /* O que este aparelho já entregou por inteiro. Se a resposta se perdeu, ele reenvia, e aplicar de
     novo desfaria o que outra pessoa mudou nesse meio tempo. */
  const memoria = 'feitas.' + c.aparelhoId, jaFeitas = json_(p[memoria]) || [], conhecidas = dentro_(jaFeitas);
  const feitas = [], recusadas = [];
  (pedido.ops || []).forEach(function (item) {
    try {
      if (!conhecidas[item.id]) atender_(c, item);
      feitas.push(item.id);
    } catch (x) {
      if (x.codigo === 'abas') throw x; // problema da planilha, não da operação
      /* erro de programa não é resposta para quem está no balcão: quer dizer que o registro veio torto */
      recusadas.push({ id: item.id, motivo: deProgramacao_(x) ? 'Registro em um formato que a planilha não entende.' : String((x && x.message) || x) });
      c.negadas[item.id] = true;
    }
  });

  /* O que os outros aparelhos fizeram é lido antes de gravar o que veio agora */
  let cursor = Number(pedido.cursor) || 0;
  if (cursor > seqAntes) cursor = 0; // planilha trocada ou restaurada: o aparelho baixa tudo de novo
  const limite = Math.max(50, Math.min(2000, Number(pedido.limite) || 800));
  const antigas = cursor < seqAntes ? novidades_(c, cursor, texto_(pedido.desde, 10), limite) : { vendas: [], movimentos: [], alteracoes: [], encomendas: [], mais: 0, cursor: seqAntes };

  /* Reserva a numeração antes de gravar: se algo falhar no meio, sobra um buraco, nunca uma repetição */
  let seq = seqAntes;
  const novas = c.vendas.concat(c.importadas.vendas), movs = c.movimentos.concat(c.importadas.movimentos), notas = c.mao.concat(c.registros);
  novas.concat(movs, c.alteradas, c.encomendas, notas).forEach(function (x) { x.seq = ++seq; });
  anotarVistos_(c);
  if (seq !== seqAntes || c.tocados.length) {
    anotar_(c, props, seqAntes);
    if (seq !== seqAntes) props.setProperty('seq', String(seq));
  }
  gravar_(c, novas, movs, notas);
  SpreadsheetApp.flush();
  /* a anotação deixa de valer no mesmo instante em que as operações passam a contar como entregues */
  const fim = /** @type {{ [k: string]: string }} */ ({});
  if (seq !== seqAntes || c.tocados.length) fim.desfazer = '0';
  if (feitas.length && c.aparelhoId) fim[memoria] = JSON.stringify(jaFeitas.concat(feitas.filter(function (id) { return !conhecidas[id]; })).slice(-120));
  if (Object.keys(fim).length) props.setProperties(fim);

  const r = {
    ok: true, versao: VERSAO, agora: c.agora, feitas: feitas, recusadas: recusadas,
    vendas: antigas.vendas, movimentos: antigas.movimentos, alteracoes: antigas.alteracoes, encomendas: antigas.encomendas, cursor: antigas.cursor, mais: antigas.mais > 0, restam: antigas.mais,
    planilha: { nome: ss.getName(), url: ss.getUrl() }, aparelhos: registrarAparelho_(props, p.aparelhos, pedido.aparelho, c.agora), tabelas: {},
  };
  if (!r.mais) {
    r.vendas = r.vendas.concat(novas.map(doc_), c.alteradas.map(doc_));
    r.movimentos = r.movimentos.concat(movs.map(doc_));
    r.alteracoes = r.alteracoes.concat(notas.map(doc_));
    r.encomendas = r.encomendas.concat(c.encomendas.map(doc_));
    r.cursor = seq;
  }
  const desde = texto_(pedido.desde, 10);
  const recente = function (d) { return !desde || !d || d >= desde; };
  const publicar = {
    produtos: c.produtos.lista.map(produtoPublico_),
    financeiro: c.financeiro.lista.filter(function (l) { return !l.pago || recente(l.vencimento) || recente(l.pagoEm); }).map(semLinha_),
    caixas: c.caixas.lista.filter(function (x) { return !x.doc.fechamento || recente(x.doc.abertura); }).map(doc_),
    formas: c.formas.lista, categorias: c.categorias.lista, config: c.config.valores, usuarios: c.usuarios.lista.map(usuarioPublico_), clientes: c.clientes.lista.map(semLinha_),
  };
  const marcas = pedido.marcas || {};
  Object.keys(publicar).forEach(function (k) {
    const texto = JSON.stringify(publicar[k]);
    const marca = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, texto, Utilities.Charset.UTF_8));
    if (marcas[k] !== marca) r.tabelas[k] = { marca: marca, dados: publicar[k] };
  });
  return r;
}
function doc_(x) { return x.doc; }
/* Erro do próprio código, que se repete igual a cada tentativa. As falhas do Google vêm com outro nome e passam sozinhas. */
function deProgramacao_(x) { return /^(Type|Range|Reference|Syntax)Error$/.test((x && x.name) || ''); }
function semLinha_(l) { const o = Object.assign({}, l); delete o.linha; return o; }

/* Vendas, movimentos, alterações e encomendas gravados depois do cursor do aparelho, dos mais antigos para os mais novos */
function novidades_(c, cursor, desde, limite) {
  let cand = [];
  EM_ORDEM.forEach(function (k) {
    const t = cabecalho_(c.ss, k);
    const lista = [];
    coluna_(t, '_seq').forEach(function (n, i) { if (Number(n) > cursor) lista.push({ k: k, t: t, linha: i + 2, seq: Number(n) }); });
    if (desde && lista.length > limite) {
      const datas = coluna_(t, '_data');
      cand = cand.concat(lista.filter(function (x) { return String(datas[x.linha - 2]) >= desde; }));
    } else {
      cand = cand.concat(lista);
    }
  });
  cand.sort(function (a, b) { return a.seq - b.seq; });
  const pagina = cand.slice(0, limite);
  const r = { vendas: [], movimentos: [], alteracoes: [], encomendas: [], mais: cand.length - pagina.length, cursor: pagina.length ? pagina[pagina.length - 1].seq : 0 };
  if (!r.mais) r.cursor = Math.max(cursor, r.cursor);
  EM_ORDEM.forEach(function (k) {
    const doK = pagina.filter(function (x) { return x.k === k; }).sort(function (a, b) { return a.linha - b.linha; });
    if (doK.length) r[k] = lerDocs_(/** @type {Tabela} */ (doK[0].t), doK.map(function (x) { return x.linha; }));
  });
  return r;
}

/* >>> comum
   Este trecho é idêntico em assets/regras.js e em planilha/Codigo.gs: mude aqui, e "node testes/versao.js" copia
   para lá. O aparelho responde na hora, e a planilha, que é quem manda, refaz a mesma conta e confere de novo. */
const COMUM = (function () {
  function arred(x, casas) {
    const f = Math.pow(10, casas), v = Number(x) || 0, r = Math.round(Number((Math.abs(v) * f).toPrecision(14))) / f;
    return v < 0 && r ? -r : r;
  }
  const somar = function (lista, f) { return lista.reduce(function (s, x) { return s + (Number(f(x)) || 0); }, 0); };
  const curto = function (v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; };

  /* ---- promoção ---- */
  /* "dia" é aaaa-mm-dd. Sem data de começo ou de fim, vale até alguém tirar. */
  function emPromocao(p, dia) {
    return p.promoPreco > 0 && p.promoPreco < p.preco && (!p.promoDe || dia >= p.promoDe) && (!p.promoAte || dia <= p.promoAte);
  }
  function precoDe(p, dia) { return emPromocao(p, dia) ? p.promoPreco : p.preco; }

  /* ---- fiado ---- */
  /* "Dona Lúcia" e "dona  lucia" são a mesma pessoa */
  function chaveNome(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  const DEVE = /^Fiado de (.+), venda /;
  /* Quem deve esta conta, ou "" quando ela não é fiado em aberto */
  function devedor(l) { const m = !l.pago && l.tipo === 'Entrada' && /^fiado:/.test(l.origem || '') ? DEVE.exec(l.descricao || '') : null; return m ? m[1] : ''; }
  function devendo(contas, nome) {
    const k = chaveNome(nome);
    return arred(somar(contas.filter(function (l) { return !!k && chaveNome(devedor(l)) === k; }), function (l) { return l.valor; }), 2);
  }
  /* Tira da conta em aberto do fiado de uma venda o que foi devolvido. "muda" diz como fica cada conta, e zero é para
     apagar; "falta" é o que a pessoa já tinha pago. Desconta do que houver agora: se ela pagou uma parte em outro
     aparelho, o pagamento continua valendo. */
  function abater(contas, venda, valor) {
    let falta = Math.round((Number(valor) || 0) * 100);
    const muda = [];
    contas.filter(function (l) { return l.origem === 'fiado:' + venda && l.tipo === 'Entrada' && !l.pago; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (l) {
      const era = Math.round(l.valor * 100), parte = Math.min(falta, era);
      if (!(parte > 0)) return;
      falta -= parte;
      muda.push({ id: l.id, valor: (era - parte) / 100 });
    });
    return { muda: muda, falta: falta / 100 };
  }
  /* Até quanto a pessoa pode dever: o limite dela ou, sem um, o geral. null quando não há limite. */
  function limiteDe(clientes, config, nome) {
    const k = chaveNome(nome), c = clientes.filter(function (x) { return chaveNome(x.nome) === k; })[0], geral = config.limiteFiado;
    if (c && c.limite != null) return c.limite;
    return geral == null || geral === '' ? null : Number(geral);
  }

  /* ---- ficha técnica ---- */
  /* Mora no produto como texto: quanto rende e o que leva. Sem ficha, texto vazio. */
  function lerReceita(txt) {
    let r = null;
    try { r = txt ? JSON.parse(txt) : null; } catch (x) { r = null; }
    if (!r || typeof r !== 'object' || !(r.rende > 0 && r.rende < 1e6) || !Array.isArray(r.itens)) return null;
    const itens = r.itens.filter(function (i) { return !!i && typeof i.p === 'string' && !!i.p && i.qtd > 0 && i.qtd < 1e6; }).slice(0, 40)
      .map(function (i) { return { p: i.p.slice(0, 60), nome: curto(i.nome, 120), un: curto(i.un, 12), qtd: arred(i.qtd, 4) }; });
    return itens.length ? { rende: arred(r.rende, 3), itens: itens } : null;
  }
  function textoReceita(r) { const x = lerReceita(typeof r === 'string' ? r : JSON.stringify(r || null)); return x ? JSON.stringify(x) : ''; }

  /* ---- devolução de parte da venda ---- */
  /* d: { id, data, itens: [{ k, p, qtd }], forma, destino, motivo, operador, liberou }. Devolve { erro } ou a venda
     refeita: { venda, valor, itens, tirou, fiado }. O valor sai primeiro do fiado, que ainda não foi pago, depois da forma
     escolhida e, se faltar, das outras. O sinal da encomenda não entra nisso: ele é devolvido na encomenda. */
  function devolver(v, d) {
    const feitas = v.devolvidos || [];
    if (feitas.some(function (x) { return x.id === d.id; })) return { venda: v, valor: 0, itens: [], tirou: [], fiado: 0, repetida: true };
    if (v.situacao === 'cancelada') return { erro: 'Essa venda já foi cancelada.' };
    const sai = v.itens.map(function () { return 0; });
    let erro = '';
    (d.itens || []).forEach(function (x) {
      const cabe = function (k) { const i = v.itens[k]; return !!i && i.p === x.p && arred(i.qtd - sai[k], 3) >= x.qtd; };
      let k = cabe(x.k) ? x.k : -1;
      for (let j = 0; k < 0 && j < v.itens.length; j++) if (cabe(j)) k = j;
      if (!(x.qtd > 0) || k < 0) erro = 'A quantidade devolvida passa do que ainda está nesta venda.';
      else sai[k] = arred(sai[k] + x.qtd, 3);
    });
    if (erro || !sai.some(Boolean)) return { erro: erro || 'Escolha o que está sendo devolvido.' };
    const ficam = [], voltam = [];
    v.itens.forEach(function (i, k) {
      const resta = arred(i.qtd - sai[k], 3), valor = !sai[k] ? 0 : resta > 0 ? arred((i.total * sai[k]) / i.qtd, 2) : i.total, total = arred(i.total - valor, 2);
      if (sai[k]) voltam.push({ p: i.p, codigo: i.codigo || '', nome: i.nome, un: i.un, cat: i.cat || '', qtd: sai[k], preco: i.preco, valor: valor, custo: i.custo == null ? null : i.custo });
      if (resta > 0) ficam.push(sai[k] ? Object.assign({}, i, { qtd: resta, total: total, desc: Math.max(0, arred(arred(resta * i.preco, 2) - total, 2)) }) : i);
    });
    if (!ficam.length) return { erro: 'Para devolver tudo, cancele a venda.' };
    const valor = arred(somar(voltam, function (i) { return i.valor; }), 2), tirou = [], pagos = v.pagamentos.map(function (p) { return Object.assign({}, p); });
    let falta = Math.round(valor * 100);
    const ordem = function (p) { return p.tipo === 'Fiado' ? 0 : p.forma === d.forma ? 1 : 2; };
    pagos.filter(function (p) { return p.tipo !== 'Sinal'; }).sort(function (a, b) { return ordem(a) - ordem(b); }).forEach(function (p) {
      const parte = Math.min(falta, Math.round(p.valor * 100)) / 100, resta = arred(p.valor - parte, 2);
      if (!(parte > 0)) return;
      falta -= Math.round(parte * 100);
      tirou.push({ forma: p.forma, tipo: p.tipo, valor: parte });
      p.taxa = arred(((p.taxa || 0) * resta) / p.valor, 2);
      p.valor = resta;
    });
    if (falta > 0) return { erro: 'O valor passa do que foi pago na entrega, porque parte veio do sinal. Cancele a venda e refaça.' };
    const total = arred(somar(ficam, function (i) { return i.total; }), 2), subtotal = arred(somar(ficam, function (i) { return i.total + (i.desc || 0); }), 2);
    const nova = Object.assign({}, v, {
      itens: ficam, subtotal: subtotal, desconto: arred(subtotal - total, 2), total: total,
      custo: arred(somar(ficam, function (i) { return i.custo == null ? 0 : i.custo * i.qtd; }), 4), semCusto: arred(somar(ficam, function (i) { return i.custo == null ? i.total : 0; }), 2),
      pagamentos: pagos.filter(function (p) { return p.valor > 0; }),
      devolvidos: feitas.concat({ id: d.id, data: d.data, motivo: d.motivo || '', operador: d.operador || '', liberou: d.liberou || '', destino: d.destino === 'perda' ? 'perda' : 'estoque', itens: voltam, valor: valor, tirou: tirou }),
    });
    delete nova.recebido; // o troco dado na hora não bate mais com o que ficou
    delete nova.troco;
    return { venda: nova, valor: valor, itens: voltam, tirou: tirou, fiado: arred(somar(tirou, function (p) { return p.tipo === 'Fiado' ? p.valor : 0; }), 2) };
  }

  /* ---- caixa ---- */
  /* A gaveta tem o nome do aparelho que a abriu primeiro. Outro aparelho pode usar a mesma, e é por ela que um caixa
     continua de onde o anterior parou. */
  function gavetaDe(c) { return c.gaveta || c.aparelhoId || ''; }
  /* Em que caixa entra o que aconteceu às "quando": no que estava em uso, se ele ainda estava aberto. Se outro aparelho
     já o tinha fechado, no que foi aberto depois na mesma gaveta. Sem nenhum, fica nele mesmo. */
  function caixaDe(lista, id, quando) {
    const c = lista.filter(function (x) { return x.id === id; })[0];
    if (!c || !c.fechamento || quando <= c.fechamento) return c || null;
    return lista.filter(function (x) { return x.id !== id && gavetaDe(x) === gavetaDe(c) && x.abertura >= c.fechamento && x.abertura <= quando && (!x.fechamento || quando <= x.fechamento); })
      .sort(function (a, b) { return a.abertura < b.abertura ? -1 : 1; })[0] || c;
  }
  /* Quanto há na gaveta de um caixa fechado: o que foi contado, menos o que alguém levou em seguida */
  function naGaveta(c) {
    return arred((c.contado || 0) + somar(c.movs || [], function (m) { return m.data <= c.fechamento ? 0 : m.tipo === 'Sangria' ? -m.valor : m.valor; }), 2);
  }
  /* A venda como estava naquela hora: o cancelamento e a devolução feitos depois não mudam um caixa que já tinha fechado */
  function naHora(v, quando) {
    const depois = (v.devolvidos || []).filter(function (d) { return d.data > quando; }), valia = v.situacao === 'cancelada' && !!v.cancelada && v.cancelada.data > quando;
    if (!quando || (!valia && !depois.length)) return v;
    const pagos = v.pagamentos.map(function (p) { return Object.assign({}, p); });
    let total = v.total;
    depois.forEach(function (d) {
      total = arred(total + d.valor, 2);
      d.tirou.forEach(function (p) {
        const x = pagos.filter(function (y) { return y.forma === p.forma; })[0];
        if (x) x.valor = arred(x.valor + p.valor, 2); else pagos.push({ forma: p.forma, tipo: p.tipo, valor: p.valor });
      });
    });
    return Object.assign({}, v, { situacao: valia ? 'ok' : v.situacao, total: total, pagamentos: pagos });
  }
  /* A conta do caixa: quanto entrou, quanto saiu e quanto devia ter em dinheiro. O que veio depois do fechamento não entra. */
  function resumoCaixa(c, vendas, contas) {
    const antes = function (x) { return !c.fechamento || x.data <= c.fechamento; }, total = function (lista, f) { return arred(somar(lista, f || function (x) { return x.valor; }), 2); };
    const todas = vendas.filter(function (v) { return v.caixa === c.id && antes(v); }).map(function (v) { return naHora(v, c.fechamento); }), ok = todas.filter(function (v) { return v.situacao !== 'cancelada'; }), formas = [], vivo = [];
    ok.forEach(function (v) {
      v.pagamentos.forEach(function (p) {
        let f = formas.filter(function (x) { return x.nome === p.forma; })[0];
        if (!f) { f = { nome: p.forma, valor: 0, n: 0 }; formas.push(f); }
        f.valor = arred(f.valor + p.valor, 2);
        f.n += 1;
        if (p.tipo === 'Dinheiro') vivo.push(p);
      });
    });
    const movs = (c.movs || []).filter(antes), ligadas = (contas || []).filter(function (l) { return l.caixa === c.id && l.pago && (!l.hora || antes({ data: l.hora })); });
    const r = {
      n: ok.length, total: total(ok, function (v) { return v.total; }), descontos: total(ok, function (v) { return v.desconto; }), canceladas: todas.length - ok.length,
      formas: formas.sort(function (a, b) { return b.valor - a.valor; }), fundo: arred(c.fundo, 2), dinheiro: total(vivo),
      suprimentos: total(movs.filter(function (m) { return m.tipo === 'Suprimento'; })), sangrias: total(movs.filter(function (m) { return m.tipo === 'Sangria'; })),
      recebidos: total(ligadas.filter(function (l) { return l.tipo === 'Entrada'; })), pagos: total(ligadas.filter(function (l) { return l.tipo !== 'Entrada'; })),
      contas: ligadas.map(function (l) { return { tipo: l.tipo === 'Entrada' ? 'Entrada' : 'Saída', descricao: String(l.descricao || l.categoria || '').slice(0, 60), valor: l.valor }; }),
    };
    return Object.assign(r, { esperado: arred(r.fundo + r.dinheiro + r.suprimentos + r.recebidos - r.sangrias - r.pagos, 2) });
  }
  /* O que fica guardado com o fechamento */
  function fimDoCaixa(r, contado) {
    return { contado: arred(contado, 2), esperado: r.esperado, diferenca: arred(contado - r.esperado, 2),
      resumo: { n: r.n, total: r.total, formas: r.formas, dinheiro: r.dinheiro, suprimentos: r.suprimentos, sangrias: r.sangrias, recebidos: r.recebidos, pagos: r.pagos, contas: r.contas.slice(0, 100) } };
  }
  /* Venda, conta ou retirada de antes do fechamento que só chegou depois, de um aparelho que estava sem internet: muda o
     que devia ter na gaveta, e não o que foi contado. "tarde" guarda o que já entrou, para nada contar duas vezes.
     d: { n, total, dinheiro, suprimentos, sangrias, recebidos, pagos }. formas: [{ forma, valor, n }], quando é venda. */
  function acertar(c, id, d, formas) {
    if (!c.fechamento || (c.tarde || []).indexOf(id) >= 0) return c;
    const r = Object.assign({}, c.resumo), v = function (k) { return Number(d[k]) || 0; };
    Object.keys(d).forEach(function (k) { r[k] = arred((r[k] || 0) + v(k), 2); });
    if (formas) {
      r.formas = (r.formas || []).map(function (f) { return Object.assign({}, f); });
      formas.forEach(function (p) {
        let f = r.formas.filter(function (x) { return x.nome === p.forma; })[0];
        if (!f) { f = { nome: p.forma, valor: 0, n: 0 }; r.formas.push(f); }
        f.valor = arred(f.valor + p.valor, 2);
        f.n = (f.n || 0) + p.n;
      });
      r.formas = r.formas.filter(function (f) { return f.valor !== 0 || f.n > 0; });
    }
    const esperado = arred((c.esperado || 0) + v('dinheiro') + v('suprimentos') + v('recebidos') - v('sangrias') - v('pagos'), 2);
    return Object.assign({}, c, { resumo: r, esperado: esperado, diferenca: arred(c.contado - esperado, 2), tarde: (c.tarde || []).concat(id) });
  }
  /* Retirar, colocar e fechar são um passo cada, e não o caixa inteiro de novo: dois aparelhos na mesma gaveta não apagam
     o que o outro registrou. Devolve como o caixa fica, ou null quando ele não existe. */
  function mudarCaixa(lista, op) {
    const este = lista.filter(function (x) { return x.id === op.alvo; })[0] || null;
    if (op.op === 'caixa.fechar') return este && !este.fechamento ? Object.assign({}, este, op.fim) : este;
    const m = op.mov, c = caixaDe(lista, op.alvo, m.data);
    if (!c || (c.movs || []).some(function (x) { return x.id === m.id; })) return c;
    const novo = Object.assign({}, c, { movs: (c.movs || []).concat(m) });
    return c.fechamento && m.data <= c.fechamento ? acertar(novo, m.id, m.tipo === 'Sangria' ? { sangrias: m.valor } : { suprimentos: m.valor }) : novo;
  }

  /* ---- horário e escala ---- */
  /* O turno é um texto só: "06:00-14:20/60" vai das 6h às 14h20, com 60 minutos de intervalo. Pode passar da meia-noite. */
  const AUSENCIAS = ['Folga', 'Férias', 'Falta', 'Afastamento'], SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const dois = function (n) { return ('0' + n).slice(-2); };
  function turno(t) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)\/(\d{1,3})$/.exec(t || '');
    if (!m) return null;
    const entra = Number(m[1]) * 60 + Number(m[2]), dura = (Number(m[3]) * 60 + Number(m[4]) - entra + 1440) % 1440, pausa = Number(m[5]);
    return dura > pausa ? { entra: entra, sai: entra + dura, pausa: pausa, minutos: dura - pausa } : null;
  }
  /* 440 minutos são "7h20" */
  function horas(min) { return Math.floor(min / 60) + 'h' + (min % 60 ? dois(min % 60) : ''); }
  function textoTurno(t, curto) {
    const x = turno(t), hora = function (m) { return dois(Math.floor(m / 60) % 24) + ':' + dois(m % 60); };
    return x ? hora(x.entra) + ' às ' + hora(x.sai) + (x.pausa && !curto ? ', com ' + (x.pausa < 60 ? x.pausa + ' min' : horas(x.pausa)) + ' de intervalo' : '') : '';
  }
  const ehDia = function (s) { return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s); };
  function semanaDe(dia) { return new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)))).getUTCDay(); }
  /* horarios: [{ de: "aaaa-mm-dd", dias: [7 turnos, a partir de domingo] }]. Vale o mais novo que já começou; "de" vazio é desde sempre. */
  function lerHorarios(lista) {
    const por = Object.create(null);
    (Array.isArray(lista) ? lista : []).forEach(function (h) {
      if (!h || (h.de && !ehDia(h.de)) || !Array.isArray(h.dias)) return;
      por[h.de || ''] = { de: h.de || '', dias: SEMANA.map(function (_, k) { return turno(h.dias[k]) ? h.dias[k] : ''; }) };
    });
    return Object.keys(por).sort().slice(-12).map(function (k) { return por[k]; });
  }
  function horarioEm(u, dia) { return (u.horarios || []).filter(function (h) { return h.de <= dia; }).slice(-1)[0] || null; }
  /* O que a pessoa tem no dia: um turno, uma ausência ou "" (folga de costume, ou sem horário nenhum) */
  function noDia(u, dia) {
    const x = (u.dias || {})[dia], h = horarioEm(u, dia);
    return x || (h ? h.dias[semanaDe(dia)] : '') || '';
  }
  function textoDia(v, curto) { return !v ? 'Folga' : textoTurno(v, curto) || v; }
  /* "seg a sex 06:00 às 14:20, com 1h de intervalo; sáb 06:00 às 12:00". A semana começa na segunda. */
  function textoHorarios(lista) {
    return (lista || []).map(function (h) {
      const turnos = [], ORDEM = [1, 2, 3, 4, 5, 6, 0];
      ORDEM.forEach(function (d) { if (h.dias[d] && turnos.indexOf(h.dias[d]) < 0) turnos.push(h.dias[d]); });
      const texto = turnos.map(function (t) {
        const levas = []; // dias seguidos: de três para cima, "seg a sex"
        ORDEM.forEach(function (d, k) { const l = levas[levas.length - 1]; if (h.dias[d] !== t) return; if (l && l[l.length - 1] === k - 1) l.push(k); else levas.push([k]); });
        return levas.map(function (l) { const nome = function (k) { return SEMANA[ORDEM[k]]; }; return l.length > 2 ? nome(l[0]) + ' a ' + nome(l[l.length - 1]) : l.map(nome).join(', '); }).join(', ') + ' ' + textoTurno(t);
      }).join('; ');
      return (h.de ? 'a partir de ' + h.de.slice(8, 10) + '/' + h.de.slice(5, 7) + '/' + h.de.slice(0, 4) + ': ' : '') + (texto || 'sem horário');
    }).join(' | ');
  }
  /* Junta as mudanças de dias com as que já havia. Vazio devolve o dia ao horário de costume. O que passou de um ano sai. */
  function juntarDias(antes, muda, hoje) {
    const r = {}, dia = String(hoje).slice(0, 10), corte = ehDia(dia) ? String(Number(dia.slice(0, 4)) - 1) + dia.slice(4) : '', todos = Object.assign({}, antes, muda);
    Object.keys(todos).sort().forEach(function (d) { const v = todos[d]; if (v && ehDia(d) && !(d < corte) && (AUSENCIAS.indexOf(v) >= 0 || turno(v))) r[d] = v; });
    return r;
  }
  return { arred: arred, emPromocao: emPromocao, precoDe: precoDe, chaveNome: chaveNome, devedor: devedor, devendo: devendo, limiteDe: limiteDe, abater: abater, lerReceita: lerReceita, textoReceita: textoReceita, devolver: devolver,
    gavetaDe: gavetaDe, caixaDe: caixaDe, naGaveta: naGaveta, naHora: naHora, resumoCaixa: resumoCaixa, fimDoCaixa: fimDoCaixa, acertar: acertar, mudarCaixa: mudarCaixa,
    AUSENCIAS: AUSENCIAS, turno: turno, horas: horas, textoTurno: textoTurno, ehDia: ehDia, semanaDe: semanaDe, lerHorarios: lerHorarios, horarioEm: horarioEm, noDia: noDia, textoDia: textoDia, textoHorarios: textoHorarios, juntarDias: juntarDias };
})();

/* Quem pode o quê, e o que fica no histórico. "g" mostra como está tudo antes da operação: produto(id), conta(id),
   caixa(id), venda(id), encomenda(id), cliente(id), usuario(id), config, formas, categorias e administradores(). */
const ACESSO = (function () {
  const ADMIN = 'Administrador', USUARIO = 'Usuário', SEM = 'Sem acesso';
  /* Quem é "Sem acesso" está no cadastro e na escala, mas não entra no aplicativo */
  function entra(u) { return !!u && !!u.ativo && u.perfil !== SEM; }
  /* Tirar dinheiro da gaveta: quem administra e quem foi autorizado no cadastro */
  function retira(u) { return entra(u) && (u.perfil === ADMIN || !!u.sangria); }

  /* ---- valores por extenso ---- */
  const nada = function (v) { return v == null || v === ''; };
  function decimal(v, min, max) {
    const p = (Number(v) || 0).toFixed(max).split('.');
    let casas = p[1] || '';
    while (casas.length > min && casas.charAt(casas.length - 1) === '0') casas = casas.slice(0, -1);
    return p[0].replace(/\B(?=(\d{3})+$)/g, '.') + (casas ? ',' + casas : '');
  }
  const texto = function (v) { return nada(v) ? '' : String(v); };
  const dinheiro = function (v, max) { return nada(v) ? '' : (v < 0 ? '-' : '') + 'R$ ' + decimal(Math.abs(v), 2, max); };
  const reais = function (v) { return dinheiro(v, 2); };
  const custo = function (v) { return dinheiro(v, 4); };
  const pct = function (v) { return nada(v) ? '' : decimal(v, 0, 2) + '%'; };
  const num = function (v) { return nada(v) ? '' : decimal(v, 0, 3); };
  const simNao = function (v) { return v ? 'Sim' : 'Não'; };
  const dia = function (v) { return nada(v) ? '' : v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4); };
  const imagem = function (v) { return nada(v) ? '' : 'imagem de ' + decimal((v.length * 0.75) / 1024, 0, 1) + ' KB'; };
  const pago = function (v) { return v ? 'Pago' : 'Pendente'; };
  const dias = function (v) { return nada(v) ? '' : num(v) + (Number(v) === 1 ? ' dia' : ' dias'); };
  const diaHora = function (v) { return nada(v) ? '' : dia(v) + ' ' + v.slice(11, 16); };
  const quanto = function (q, un) { return num(q) + (un === 'un' ? '' : ' ' + un); };
  const itens = function (l) { return (l || []).map(function (i) { return quanto(i.qtd, i.un) + ' ' + i.nome; }).join(', '); };
  const receita = function (v) { const r = COMUM.lerReceita(v); return r ? 'rende ' + num(r.rende) + ': ' + itens(r.itens) : ''; };
  const sinal = function (v) { return v && v.valor > 0 ? reais(v.valor) + ' em ' + v.forma : ''; };

  /* ---- o que se compara em cada cadastro: [campo, nome para quem lê, como escrever] ---- */
  const CAMPOS = {
    produto: [['nome', 'Nome', texto], ['codigo', 'Código', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['tipo', 'Tipo', texto], ['unidade', 'Unidade', texto],
      ['preco', 'Preço', reais], ['custo', 'Custo', custo], ['margemMinima', 'Margem mínima', pct], ['controla', 'Controla estoque', simNao], ['minimo', 'Estoque mínimo', num],
      ['barras', 'Código de barras', texto], ['perguntar', 'Pergunta a quantidade', simNao], ['ativo', 'À venda', simNao],
      ['promoPreco', 'Preço promocional', reais], ['promoDe', 'Promoção de', dia], ['promoAte', 'Promoção até', dia], ['validade', 'Validade', dias], ['receita', 'Ficha técnica', receita]],
    conta: [['tipo', 'Tipo', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['valor', 'Valor', reais], ['vencimento', 'Vencimento', dia], ['pago', 'Situação', pago],
      ['pagoEm', 'Pago em', dia], ['forma', 'Forma', texto], ['obs', 'Observação', texto]],
    config: [['nome', 'Nome da padaria', texto], ['endereco', 'Endereço', texto], ['telefone', 'Telefone', texto], ['cnpj', 'CNPJ', texto], ['logo', 'Logo', imagem], ['rodape', 'Frase do cupom', texto],
      ['margemMinima', 'Margem mínima', pct], ['pixTipo', 'Tipo da chave Pix', texto], ['pixChave', 'Chave Pix', texto], ['pixNome', 'Nome no Pix', texto], ['pixCidade', 'Cidade no Pix', texto],
      ['saldoInicial', 'Saldo de partida', reais], ['saldoData', 'Data do saldo', dia], ['limiteFiado', 'Limite de fiado', reais], ['horasSemana', 'Horas por semana', num]],
    cliente: [['nome', 'Nome', texto], ['telefone', 'Telefone', texto], ['limite', 'Limite de fiado', reais], ['obs', 'Observação', texto]],
    encomenda: [['cliente', 'Cliente', texto], ['telefone', 'Telefone', texto], ['entrega', 'Entrega', diaHora], ['itens', 'Itens', itens], ['total', 'Total', reais], ['sinal', 'Sinal', sinal], ['obs', 'Observação', texto]],
    usuario: [['nome', 'Nome', texto], ['funcao', 'Função', texto], ['telefone', 'Telefone', texto], ['admissao', 'Admissão', dia], ['login', 'Usuário', texto], ['perfil', 'Acesso', texto],
      ['sangria', 'Faz sangria', simNao], ['horarios', 'Horário', COMUM.textoHorarios], ['ativo', 'Ativo', simNao]],
  };
  const LISTAS = {
    formas: function (f) { return [f.tipo, f.taxa ? 'taxa de ' + pct(f.taxa) : '', f.prazo ? num(f.prazo) + (f.prazo === 1 ? ' dia' : ' dias') : 'na hora', f.ativa === false ? 'desligada' : ''].filter(Boolean).join(', '); },
    categorias: function (c) { return (c.tipo === 'Entrada' ? 'receita' : 'despesa') + (c.resultado === false ? ', só no fluxo de caixa' : ''); },
  };
  /* Um cadastro ou uma lista por extenso, para guardar e comparar depois */
  const foto = function (campos, x) { return campos.map(function (c) { return c[2](x[c[0]]); }); };
  const fotoLista = function (qual, lista) { return lista.map(function (x) { return [x.nome, LISTAS[qual](x)]; }); };

  function comparar(campos, antes, depois) {
    const r = [];
    campos.forEach(function (c, k) { if (depois[k] != null && (antes[k] || '') !== depois[k]) r.push([c[1], antes[k] || '', depois[k]]); });
    return r;
  }
  function compararListas(antes, depois) {
    const r = [], por = Object.create(null), fica = Object.create(null);
    antes.forEach(function (x) { por[x[0]] = x[1]; });
    depois.forEach(function (x) {
      fica[x[0]] = true;
      if (por[x[0]] !== x[1]) r.push([x[0], por[x[0]] || '', x[1]]);
    });
    antes.forEach(function (x) { if (!fica[x[0]]) r.push([x[0], x[1], 'excluída']); });
    const ordem = function (l) { return l.map(function (x) { return x[0]; }).join('|'); };
    return r.length || ordem(antes) === ordem(depois) ? r : [['Ordem', '', 'mudou']];
  }
  /* "atual" é como está onde a conta é feita. Se já ficou igual ao novo, porque a gravação parou no meio
     e está sendo refeita, vale "de": como estava no aparelho de quem mudou. */
  function mudancas(campos, atual, de, novo) {
    const f = function (x) { return campos.map(function (c) { return c[0] in x ? c[2](x[c[0]]) : null; }); };
    const depois = f(novo), agora = foto(campos, atual), antes = de ? f(de) : [];
    return comparar(campos, agora.map(function (v, k) { return v === depois[k] && antes[k] != null ? antes[k] : v; }), depois);
  }
  function mesmaConta(x, l) { return texto(x.origem) === texto(l.origem) && texto(x.caixa) === texto(l.caixa) && !comparar(CAMPOS.conta, foto(CAMPOS.conta, x), foto(CAMPOS.conta, l)).length; }
  function so(pares) { return pares.filter(function (p) { return !nada(p[1]); }).map(function (p) { return [p[0], '', String(p[1])]; }); }

  /* ---- o que fica no histórico ---- */
  /* Uma lista, quase sempre com um registro: { acao, tipo, alvo, sobre, mudou: [[o que, antes, depois]] }.
     A venda comum não entra: ela já leva o nome de quem vendeu. */
  function notar(op, g, liberou) {
    const r = [];
    const por = function (acao, tipo, alvo, sobre, mudou) { r.push({ acao: acao, tipo: tipo, alvo: alvo || '', sobre: String(sobre || '').slice(0, 120), mudou: mudou || [] }); };
    switch (op.op) {
      case 'venda': {
        /* venda comum não entra no histórico, só a que alguém precisou autorizar */
        const v = op.venda || {}, margem = v.liberada || v.semAutorizacao, fiado = v.acimaDoLimite || v.semLimite;
        const acao = margem ? 'Vendeu abaixo da margem' : fiado ? 'Vendeu fiado acima do limite' : liberou ? 'Vendeu' : '';
        if (acao) por(acao, 'Venda', v.id, v.numero, so([['Desconto', v.desconto ? reais(v.desconto) : ''], ['Total', reais(v.total)], ['Cliente', fiado ? v.cliente : ''], ['Fiado', margem && fiado ? 'também acima do limite' : ''], ['Autorização', v.semAutorizacao || v.semLimite ? 'não houve' : '']]));
        break;
      }
      case 'devolver': {
        const v = g.venda(op.venda), x = v ? COMUM.devolver(v, op) : null;
        if (x && x.venda && !x.repetida) por('Devolveu parte', 'Venda', v.id, v.numero, so([['Itens', itens(x.itens)], ['Valor', reais(x.valor)], ['Abateu do fiado', reais(x.fiado || null)], ['Destino', op.destino === 'perda' ? 'descarte' : 'volta ao estoque'], ['Vendida por', v.operador], ['Motivo', op.motivo]]));
        break;
      }
      case 'cancelar': {
        const v = g.venda(op.venda);
        if (v && v.situacao !== 'cancelada') por('Cancelou', 'Venda', v.id, v.numero, so([['Total', reais(v.total)], ['Vendida por', v.operador], ['Motivo', op.motivo]]));
        break;
      }
      case 'estoque': {
        const linhas = op.linhas || [], contou = op.tipo === 'Contagem' || op.tipo === 'Saldo inicial', mudou = [];
        linhas.slice(0, 12).forEach(function (l) {
          const p = g.produto(l.p);
          if (!p) return;
          const un = ' ' + p.unidade, delta = op.tipo === 'Perda' ? -l.qtd : l.qtd;
          if (contou) mudou.push([p.nome, p.controla ? num(p.estoque || 0) + un : '', num(l.contado) + un]);
          else if (p.controla && !(p.contado && op.data <= p.contado)) mudou.push([p.nome, num(p.estoque || 0) + un, num((p.estoque || 0) + delta) + un]);
          else mudou.push([p.nome, '', (delta > 0 ? '+' : '') + num(delta) + un]);
        });
        if (!mudou.length) break;
        const varios = linhas.length > 1;
        if (linhas.length > 12) mudou.push(['E mais', '', linhas.length - 12 + ' itens']);
        const gasto = (op.consumo || []).slice(0, 12).map(function (l) { const p = g.produto(l.p) || {}; return num(l.qtd) + ' ' + (p.unidade || '') + ' ' + (p.nome || ''); }).join(', ');
        por(op.tipo, 'Estoque', varios ? '' : linhas[0].p, varios ? linhas.length + ' itens' : mudou[0][0], mudou.concat(so([['Ingredientes usados', gasto], ['Fornecedor', op.fornecedor], ['Motivo', op.motivo || linhas[0].motivo]])));
        break;
      }
      case 'produto': {
        const x = op.campos || {}, p = g.produto(op.alvo), d = p ? mudancas(CAMPOS.produto, p, op.de, x) : [];
        if (!p || (op.novo && !d.length)) por('Criou', 'Produto', op.alvo, x.nome, so([['Preço', reais(x.preco)], ['Custo', custo(x.custo)], ['Unidade', x.unidade]]));
        else if (d.length) por('Mudou', 'Produto', op.alvo, (op.de && op.de.nome) || p.nome, d);
        break;
      }
      case 'produto.excluir': {
        const p = g.produto(op.alvo) || op.era;
        if (p) por('Excluiu', 'Produto', op.alvo, p.nome, so([['Preço', reais(p.preco)]]));
        break;
      }
      case 'lancamento': {
        const l = op.lancamento || {}, x = g.conta(l.id), sobre = l.descricao || l.categoria || l.tipo, quitou = l.tipo === 'Entrada' ? 'Recebeu' : 'Pagou';
        if (!x || (op.novo && mesmaConta(x, l))) {
          if (/^fiado:/.test(l.origem || '') && l.tipo === 'Entrada' && !l.pago) break; // nasceu com a venda, que já leva o nome de quem vendeu
          por(l.pago ? quitou : 'Lançou', 'Conta', l.id, sobre, so([['Valor', reais(l.valor)], ['Vencimento', l.pago ? '' : dia(l.vencimento)], ['Categoria', l.categoria], ['Forma', l.forma]]));
          break;
        }
        const d = mudancas(CAMPOS.conta, x, op.de, l), pagou = l.pago && d.some(function (y) { return y[0] === 'Situação'; });
        if (!d.length) break;
        const valor = pagou && !d.some(function (y) { return y[0] === 'Valor'; }) ? so([['Valor', reais(l.valor)]]) : [];
        por(pagou ? quitou : 'Mudou', 'Conta', l.id, (op.de && op.de.descricao) || x.descricao || x.categoria || x.tipo, valor.concat(d));
        break;
      }
      case 'lancamento.excluir': {
        const l = g.conta(op.alvo) || op.era;
        if (l) por('Excluiu', 'Conta', op.alvo, l.descricao || l.categoria || l.tipo, so([['Valor', reais(l.valor)], ['Vencimento', dia(l.vencimento)]]));
        break;
      }
      case 'caixa': {
        const c = op.caixa || {};
        por('Abriu', 'Caixa', c.id, c.aparelho, so([['Começou com', reais(c.fundo)], ['Tinha ficado', c.havia != null && c.havia !== c.fundo ? reais(c.havia) : '']]));
        break;
      }
      case 'caixa.mov': {
        const m = op.mov || {}, c = g.caixa(op.alvo);
        if (c) por(m.tipo, 'Caixa', c.id, c.aparelho, so([['Valor', reais(m.valor)], ['Motivo', m.motivo], ['Depois do fechamento', c.fechamento && m.data > c.fechamento ? 'sim' : ''], ['No acesso de', m.acesso]]));
        break;
      }
      case 'caixa.fechar': {
        const f = op.fim || {}, c = g.caixa(op.alvo);
        if (c) por('Fechou', 'Caixa', c.id, c.aparelho, so([['Começou com', reais(c.fundo)], ['Devia ter', reais(f.esperado)], ['Terminou com', reais(f.contado)], ['Diferença', reais(f.diferenca)], ['Observação', f.obs]]));
        break;
      }
      case 'encomenda': {
        const x = op.campos || {}, e = g.encomenda(op.alvo), d = e ? mudancas(CAMPOS.encomenda, e, op.de, x) : [], cancela = x.situacao === 'cancelada', f = x.fim || {};
        if (!e || (op.novo && !d.length)) por('Criou', 'Encomenda', op.alvo, x.numero, so([['Cliente', x.cliente], ['Entrega', diaHora(x.entrega)], ['Itens', itens(x.itens)], ['Total', reais(x.total)], ['Sinal', sinal(x.sinal)], ['Autorização', x.semAutorizacao ? 'não houve, preço abaixo da margem' : '']]));
        else if (cancela) por('Cancelou', 'Encomenda', op.alvo, e.numero, so([['Cliente', e.cliente], ['Total', reais(e.total)], ['Sinal', e.sinal ? sinal(e.sinal) + (f.sinal === 'fica' ? ', ficou com a padaria' : ', devolvido') : ''], ['Motivo', f.motivo]]));
        else if (d.length) por('Mudou', 'Encomenda', op.alvo, e.numero, d);
        break;
      }
      case 'cliente': {
        const x = op.campos || {}, p = g.cliente(op.alvo), d = p ? mudancas(CAMPOS.cliente, p, op.de, x) : [];
        if (!p || (op.novo && !d.length)) por('Criou', 'Cliente', op.alvo, x.nome, so([['Telefone', x.telefone], ['Limite de fiado', reais(x.limite)]]));
        else if (d.length) por('Mudou', 'Cliente', op.alvo, (op.de && op.de.nome) || p.nome, d);
        break;
      }
      case 'cliente.excluir': {
        const p = g.cliente(op.alvo) || op.era;
        if (p) por('Excluiu', 'Cliente', op.alvo, p.nome, so([['Limite de fiado', reais(p.limite)]]));
        break;
      }
      case 'config': {
        const d = mudancas(CAMPOS.config, g.config, op.de, op.campos || {});
        if (d.length) por('Mudou', 'Ajustes', '', '', d);
        break;
      }
      case 'formas': case 'categorias': {
        const depois = fotoLista(op.op, op.lista || []);
        let d = compararListas(fotoLista(op.op, g[op.op]), depois);
        if (!d.length && op.de) d = compararListas(fotoLista(op.op, op.de), depois);
        if (d.length) por('Mudou', 'Ajustes', '', op.op === 'formas' ? 'Formas de pagamento' : 'Categorias', d);
        break;
      }
      case 'usuario': {
        const x = op.campos || {}, u = g.usuario(op.alvo), d = u ? mudancas(CAMPOS.usuario, u, op.de, x) : [];
        if (!u || (op.novo && !d.length)) por('Criou', 'Funcionário', op.alvo, x.nome, so([['Função', x.funcao], ['Usuário', x.login], ['Acesso', x.perfil], ['Faz sangria', x.sangria ? 'Sim' : ''], ['Horário', COMUM.textoHorarios(x.horarios)]]));
        else if (d.length) por('Mudou', 'Funcionário', op.alvo, (op.de && op.de.nome) || u.nome, d);
        break;
      }
      case 'escala': {
        const u = g.usuario(op.alvo), grupos = [];
        if (!u) break;
        /* dias seguidos com a mesma mudança viram uma linha só, como em férias */
        Object.keys(op.dias || {}).sort().forEach(function (d) {
          const costume = { horarios: u.horarios }, agora = (u.dias || {})[d] || '', era = (agora === op.dias[d] && op.de ? op.de[d] : agora) || COMUM.noDia(costume, d), fica = op.dias[d] || COMUM.noDia(costume, d);
          const curto = COMUM.textoDia(era, true) !== COMUM.textoDia(fica, true), antes = COMUM.textoDia(era, curto), depois = COMUM.textoDia(fica, curto), p = grupos[grupos.length - 1];
          if (antes === depois) return;
          if (p && p.antes === antes && p.depois === depois && Date.parse(d + 'T00:00:00Z') - Date.parse(p.ate + 'T00:00:00Z') === 864e5) p.ate = d; else grupos.push({ de: d, ate: d, antes: antes, depois: depois });
        });
        if (grupos.length) por('Mudou', 'Escala', op.alvo, u.nome, grupos.map(function (p) { return [dia(p.de) + (p.ate === p.de ? '' : ' a ' + dia(p.ate)), p.antes, p.depois]; }));
        break;
      }
      case 'usuario.senha': {
        const u = g.usuario(op.alvo);
        if (u) por(op.kr ? 'Recuperou o acesso' : (op.acesso || {}).trocar ? 'Deu código novo' : op.so === 'rec' && u.acesso && u.acesso.prova === (op.acesso || {}).prova ? 'Gerou código de recuperação' : 'Trocou a senha', 'Funcionário', op.alvo, u.nome);
        break;
      }
      case 'importar':
        if (op.config || (op.produtos || []).length || (op.financeiro || []).length) por('Enviou', 'Dados', '', 'O que havia no aparelho', so([['Produtos', (op.produtos || []).length || ''], ['Contas', (op.financeiro || []).length || '']]));
        break;
      default: break;
    }
    return r;
  }
  const frase = function (mudou) { return mudou.map(function (m) { return m[0] + ': ' + (m[1] && m[2] ? m[1] + ' → ' + m[2] : m[1] ? m[1] + ' → vazio' : m[2]); }).join('; '); };

  /* ---- quem pode o quê ---- */
  /* Devolve o motivo da recusa, ou "" quando pode. "u" vazio quer dizer que ainda não há usuário nenhum:
     é o primeiro acesso. "liberou": quem autorizou esta operação com a própria senha. */
  function permitido(op, u, liberou, g) {
    if (op.op === 'caixa') {
      const c = op.caixa || {}, x = g.caixa(c.id);
      if (x && (x.abertura !== c.abertura || x.fundo !== c.fundo)) return 'Esse caixa já foi aberto, em ' + diaHora(x.abertura) + '.';
    }
    if (op.op === 'caixa.mov' || op.op === 'caixa.fechar') {
      const x = g.caixa(op.alvo), f = op.fim || {};
      if (!x) return 'Esse caixa não está na lista.';
      if (op.op === 'caixa.fechar' && x.fechamento && !(x.fechamento === f.fechamento && x.contado === f.contado)) return 'Esse caixa já foi fechado' + (x.fechou ? ' por ' + x.fechou : '') + ', em ' + diaHora(x.fechamento) + '.';
    }
    if (op.op === 'encomenda') {
      const e = g.encomenda(op.alvo);
      if (e && e.situacao !== 'aberta') return 'A encomenda ' + e.numero + ' já foi ' + e.situacao + '.';
    }
    if (op.op === 'usuario') {
      const x = g.usuario(op.alvo), c = op.campos || {}, sai = ('ativo' in c && !c.ativo) || ('perfil' in c && c.perfil !== ADMIN);
      if (x && x.ativo && x.perfil === ADMIN && sai && g.administradores() < 2) return 'Precisa ficar pelo menos um administrador ativo.';
    }
    if (!u || u.perfil === ADMIN || (liberou && liberou.perfil === ADMIN)) return '';
    switch (op.op) {
      case 'venda': {
        const v = op.venda || {};
        return v.liberada ? 'Desconto abaixo da margem precisa de um administrador.' : v.acimaDoLimite ? 'Fiado acima do limite precisa de um administrador.' : '';
      }
      case 'cancelar': return 'Cancelar venda precisa de um administrador.';
      case 'devolver': return 'Devolver parte da venda precisa de um administrador.';
      /* encomenda é do balcão. Mexer em dinheiro que já entrou, não. */
      case 'encomenda': {
        const x = op.campos || {}, e = g.encomenda(op.alvo);
        if (!e) return '';
        if ('sinal' in x) return 'Mudar o sinal da encomenda precisa de um administrador.';
        return x.situacao === 'cancelada' && e.sinal ? 'Cancelar encomenda com sinal precisa de um administrador.' : '';
      }
      case 'estoque':
        if (op.tipo !== 'Produção' && op.tipo !== 'Perda') return op.tipo + ' de estoque precisa de um administrador.';
        return (op.linhas || []).concat(op.consumo || []).some(function (l) { return l.custo != null; }) ? 'Mudar o custo precisa de um administrador.' : '';
      /* abrir, colocar dinheiro e fechar são do balcão. Retirar pede quem possa. */
      case 'caixa': case 'caixa.fechar': return '';
      case 'caixa.mov': return (op.mov || {}).tipo === 'Sangria' && !retira(u) ? 'Retirar dinheiro da gaveta pede a senha de quem pode fazer sangria.' : '';
      case 'lancamento': {
        const l = op.lancamento || {}, igual = g.conta(l.id), x = igual && op.novo && mesmaConta(igual, l) ? null : igual;
        /* fiado: nasce com a venda e é recebido no balcão, inteiro ou aos poucos */
        if (/^fiado:/.test(l.origem || '') && l.tipo === 'Entrada' && (!x || (x.origem === l.origem && !x.pago && l.valor <= x.valor))) return '';
        /* sinal: entra uma vez só, com o valor que está na encomenda */
        const m = /^encomenda:(.+)$/.exec(l.origem || ''), e = m ? g.encomenda(m[1]) : null;
        if (!x && e && e.situacao === 'aberta' && e.sinal && e.sinal.conta === l.id && e.sinal.valor === l.valor && l.tipo === 'Entrada' && l.pago) return '';
        /* despesa miúda paga com o dinheiro da gaveta: é uma sangria com destino certo */
        const c = !x && l.tipo === 'Saída' && l.pago && l.caixa ? g.caixa(l.caixa) : null;
        return !c ? 'Contas a pagar e a receber são com um administrador.' : retira(u) ? '' : 'Pagar com o dinheiro da gaveta pede a senha de quem pode fazer sangria.';
      }
      case 'usuario.senha': return op.alvo === u.id && !(op.acesso || {}).trocar ? '' : 'Só um administrador dá senha nova a outra pessoa.';
      default: return 'Só um administrador pode fazer isso.';
    }
  }
  return { ADMIN: ADMIN, USUARIO: USUARIO, SEM: SEM, entra: entra, retira: retira, reais: reais, CAMPOS: CAMPOS, LISTAS: LISTAS, foto: foto, fotoLista: fotoLista, comparar: comparar, compararListas: compararListas, notar: notar, frase: frase, permitido: permitido };
})();
/* <<< comum */

/* O que o trecho acima pergunta sobre a planilha */
function olhar_(c) {
  return {
    produto: function (id) { return c.produtos.porId[id]; }, cliente: function (id) { return c.clientes.porId[id]; }, encomenda: function (id) { return (acharEncomenda_(c, id) || {}).doc; }, conta: function (id) { return c.financeiro.porId[id]; }, caixa: function (id) { return (c.caixas.porId[id] || {}).doc; },
    venda: function (id) { return (acharVenda_(c, id) || {}).doc; }, usuario: function (id) { return c.usuarios.porId[id]; },
    config: c.config.valores, formas: c.formas.lista, categorias: c.categorias.lista,
    administradores: function () { return c.usuarios.lista.filter(function (u) { return u.ativo && u.perfil === ACESSO.ADMIN; }).length; },
  };
}

/* ======================= operações vindas do aplicativo ======================= */

/* Confere quem assinou e se pode, aplica, e deixa no histórico quem mudou o quê */
function atender_(c, item) {
  const x = abrir_(c, item), op = x.op, g = olhar_(c);
  conferirRegistro_(op);
  if (op.com && c.negadas[op.com]) throw new Error('Acompanha um registro que não entrou.'); // devolução recusada não pode deixar só a perda
  c.reenvio = !!item.reenvio || op.op === 'importar' || !(op.em > c.ontem);
  if (jaFeita_(c, op)) return;
  if (op.op === 'caixa.mov') op.alvo = ((caixaCerto_(c, op.alvo, op.mov.data) || {}).doc || { id: op.alvo }).id; // o histórico diz o caixa em que o dinheiro entrou ou saiu
  if (op.op === 'caixa.fechar') conferirFechamento_(c, op);
  if (op.op === 'lancamento') conferirQuitada_(c, op);
  const recusa = recusar_(x, g);
  if (recusa) throw new Error(recusa);
  if (op.op === 'venda') { conferirMargem_(c, op.venda, x.quem, x.liberou); conferirFiado_(c, op.venda, x.quem, x.liberou); }
  if (op.op === 'encomenda') conferirPreco_(c, op, x.quem, x.liberou);
  const notas = ACESSO.notar(op, g, !!x.liberou);
  executar_(c, op, x.quem, x.liberou);
  const q = x.quem || c.usuarios.porId[op.quem];
  notas.forEach(function (n, k) {
    c.registros.push({ doc: Object.assign({ id: 'r-' + op.id + (k ? '-' + k : ''), data: instante_(op.em) ? op.em : instante_(op.data) ? op.data : c.agora, quem: q ? q.id : '', nome: q ? q.nome : '' }, n,
      { alvo: texto_(n.alvo, 60), sobre: texto_(n.sobre, 120), mudou: n.mudou.slice(0, 60).map(function (m) { return m.map(function (x) { return texto_(x, 500); }); }), liberou: x.liberou ? x.liberou.nome : '', aparelho: c.aparelho }) });
  });
}

/* Senha que já foi trocada, ou acesso já desligado: o que o balcão fez enquanto o aparelho estava sem internet
   ainda entra, e só. Mudar cadastro, equipe, contas, ajustes ou a própria senha pede a senha de hoje. Sem isso,
   quem aprendeu a senha antiga retomaria a conta, e quem saiu voltaria atrasando o relógio do aparelho. */
const NO_BALCAO = { venda: true, cancelar: true, devolver: true, estoque: true, encomenda: true };
function recusar_(x, g) {
  const op = x.op, recusa = ACESSO.permitido(op, x.quem, x.liberou, g), velha = x.antes || x.admAntes;
  if (recusa || !velha || (x.liberou && !x.admAntes)) return recusa;
  if (NO_BALCAO[op.op] === true && !(x.quem && !x.quem.ativo)) return '';
  /* a senha que ela traz já é a de hoje: é o pedido refeito depois de uma queda, e falta só o histórico */
  if (x.antes && op.op === 'usuario.senha') return (g.usuario(op.alvo) || { segredo: {} }).segredo.k === op.k ? '' : velha;
  const vale = x.antes ? { id: x.quem.id, ativo: true, perfil: ACESSO.USUARIO, sangria: x.quem.perfil === ACESSO.ADMIN || x.quem.sangria } : x.quem;
  return ACESSO.permitido(op, vale, null, g) ? velha : '';
}

/* Um registro assinado vale uma vez só. A assinatura continua certa para sempre, e quem guardasse uma cópia
   poderia mandar de novo meses depois: religar o acesso de quem saiu, voltar um preço. Tudo que muda cadastro,
   estoque, conta ou caixa fica em Alterações com a identificação do registro, e é lá que se confere. */
function jaFeita_(c, op) {
  if (op.op === 'venda') return !!op.venda && !!op.venda.id && jaExiste_(c, 'vendas', op.venda.id);
  if (op.op === 'usuario.chave' || !op.id) return false; // esta só repete a senha que já vale
  const l = op.op === 'lancamento' && op.novo ? op.lancamento || {} : {};
  if (/^fiado:/.test(l.origem || '') && !l.pago && c.financeiro.porId[l.id]) return true; // nasceu com a venda, e por isso não está em Alterações
  return jaExiste_(c, 'alteracoes', 'r-' + op.id, true);
}

/* O aparelho pede a senha de um administrador quando o desconto passa da margem. Se alguém mexer nele para
   que não peça, a planilha percebe: refaz a conta com o preço e o custo que ela tem. A venda já aconteceu,
   por isso entra, mas fica no histórico. A folga de dois pontos é para o preço ou o custo que mudou enquanto
   o aparelho estava sem internet. */
function conferirMargem_(c, v, quem, liberou) {
  delete v.semAutorizacao;
  if (respondePorSi_(quem) || liberou) return;
  const e = v.encomenda ? (acharEncomenda_(c, v.encomenda) || {}).doc : null, combinado = Object.create(null);
  if (e) e.itens.forEach(function (i) { combinado[i.p] = i.preco; }); // preço prometido na encomenda vale na entrega
  if (abaixoDaMargem_(c, v.itens, v.total, v.data, combinado)) v.semAutorizacao = true;
}
function respondePorSi_(quem) { return !quem || (quem.perfil === ACESSO.ADMIN && quem.ativo); }
function abaixoDaMargem_(c, itens, total, data, combinado) {
  const geral = Number(c.config.valores.margemMinima) || 0, parte = total / (itens.reduce(function (s, i) { return s + i.total; }, 0) || 1);
  let tabela = 0, liquido = 0, custo = 0, minimo = 0;
  itens.forEach(function (i) {
    const p = c.produtos.porId[i.p];
    if (!p || p.custo == null) return;
    /* a promoção pode ter acabado enquanto o aparelho estava sem internet: o preço dela ainda no cadastro basta */
    const promo = COMUM.emPromocao(p, data.slice(0, 10)) || (i.cheio && i.preco === p.promoPreco);
    const cheio = Math.min(promo ? p.promoPreco : p.preco, combinado && i.p in combinado ? combinado[i.p] : Infinity) * i.qtd;
    tabela += cheio;
    liquido += i.total * parte;
    custo += p.custo * i.qtd;
    minimo += (p.margemMinima == null ? geral : p.margemMinima) * cheio;
  });
  if (!(tabela > 0) || liquido > tabela - 0.05) return false; // cobrou o preço do cadastro
  return !(liquido > 0) || ((liquido - custo) / liquido) * 100 < minimo / tabela - 2;
}
/* O mesmo para o fiado acima do limite: a venda entra, e o histórico mostra que ninguém autorizou */
function conferirFiado_(c, v, quem, liberou) {
  delete v.semLimite;
  if (respondePorSi_(quem) || liberou) return;
  const passa = v.pagamentos.some(function (p) {
    const nome = p.cliente || v.cliente, limite = p.tipo === 'Fiado' && nome ? COMUM.limiteDe(c.clientes.lista, c.config.valores, nome) : null;
    return limite != null && COMUM.devendo(c.financeiro.lista, nome) + p.valor > limite + 0.004;
  });
  if (passa) v.semLimite = true;
}
/* Encomenda com preço abaixo do cadastro levaria a venda junto, na entrega. O que já estava combinado não conta de novo. */
function conferirPreco_(c, op, quem, liberou) {
  const x = op.campos, e = (acharEncomenda_(c, op.alvo) || {}).doc, combinado = Object.create(null);
  delete x.semAutorizacao;
  if (!x.itens || respondePorSi_(quem) || liberou) return;
  if (e) e.itens.forEach(function (i) { combinado[i.p] = i.preco; });
  const total = arred_(x.itens.reduce(function (s, i) { return s + i.qtd * i.preco; }, 0), 2);
  if (abaixoDaMargem_(c, x.itens.map(function (i) { return Object.assign({}, i, { total: arred_(i.qtd * i.preco, 2) }); }), total, c.agora, combinado)) x.semAutorizacao = true;
}

/**
 * Cada operação vem assinada com a chave de quem fez: { id, t: texto, q: quem, s: assinatura, a: { q, s } }.
 * "a" é a assinatura do administrador que autorizou.
 */
function abrir_(c, item) {
  if (!item || !item.id) throw new Error('Registro sem identificação.');
  const op = typeof item.t === 'string' ? JSON.parse(item.t) : item;
  if (!op || op.id !== item.id) throw new Error('Registro com a identificação trocada.');
  if (!c.usuarios.lista.length) return { op: op, quem: null, liberou: null }; // primeiro acesso: ainda não há com quem conferir
  const adm = item.a ? assinou_(c, item.a, item.t, op.em, false) : null, liberou = adm && adm.u;
  if (liberou && (liberou.perfil !== ACESSO.ADMIN || !liberou.ativo)) throw new Error(liberou.nome + ' não é mais administrador.');
  /* primeira chave e recuperação de acesso provam sozinhas quem é: a planilha ainda não tem com que conferir a assinatura */
  if (op.op === 'usuario.chave' || (op.op === 'usuario.senha' && op.kr)) return { op: op, quem: null, liberou: null };
  if (!item.s && !liberou) throw new Error('Este registro foi feito antes de haver usuários. Um administrador precisa liberar.');
  const autor = item.s ? assinou_(c, item, item.t, op.em, !!liberou) : null;
  return { op: op, quem: autor && autor.u, liberou: liberou, antes: autor ? autor.antes : '', admAntes: adm ? adm.antes : '' };
}
/* Devolve de quem é a assinatura. "antes" diz por que ela não é de hoje, quando a senha mudou ou o acesso acabou. */
function assinou_(c, a, texto, em, liberado) {
  const u = c.usuarios.porId[a.q];
  if (!u) throw new Error('Quem fez este registro não está na aba Funcionários.');
  const certa = function (k) { return !!k && hmac_(k, texto) === a.s; };
  const atual = certa(u.segredo.k), antiga = atual ? null : (u.segredo.antigas || []).filter(function (x) { return certa(x.k); })[0];
  if (!atual && !antiga) throw new Error(u.segredo.k ? 'A senha de ' + u.nome + ' mudou, e este registro ficou com a anterior.' : 'A planilha ainda não tem a senha de ' + u.nome + '.');
  const ate = antiga ? antiga.ate : ACESSO.entra(u) ? '' : u.segredo.ate || c.agora;
  const antes = !ACESSO.entra(u) ? u.nome + ' não tem mais acesso.' : antiga ? 'A senha de ' + u.nome + ' mudou, e este registro ficou com a anterior.' : '';
  if (ate && !liberado && !(em && em <= ate && ate >= c.antigo)) throw new Error(antes);
  return { u: u, antes: antes };
}

function executar_(c, op, quem, liberou) {
  switch (op.op) {
    case 'venda': return venda_(c, op, quem, liberou);
    case 'cancelar': return cancelar_(c, op, quem, liberou);
    case 'devolver': return devolver_(c, op, quem, liberou);
    case 'encomenda': return encomenda_(c, op, quem);
    case 'cliente': return cliente_(c, op);
    case 'cliente.excluir': return excluir_(c.clientes, op.alvo);
    case 'estoque': return estoque_(c, op, quem);
    case 'produto': return produto_(c, op);
    case 'produto.excluir': return excluir_(c.produtos, op.alvo);
    case 'lancamento': return lancamento_(c, op.lancamento, op.em);
    case 'lancamento.excluir': lembrar_(c.financeiro, c.eram.contas, op.alvo); return excluir_(c.financeiro, op.alvo);
    case 'caixa': return caixa_(c, op.caixa, quem);
    case 'caixa.mov': case 'caixa.fechar': return mudarCaixa_(c, op, quem);
    case 'usuario': return usuario_(c, op);
    case 'escala': return escala_(c, op);
    case 'usuario.senha': return senha_(c, op, quem);
    case 'usuario.chave': return primeiraChave_(c, op);
    case 'config': return config_(c, op.campos);
    case 'formas': return lista_(c.formas, op.lista, function (f) {
      return { nome: texto_(f.nome, 40), tipo: texto_(f.tipo, 20) || 'Outro', taxa: arred_(numero_(f.taxa) || 0, 2), prazo: Math.max(0, Math.round(numero_(f.prazo) || 0)), ativa: f.ativa !== false };
    });
    case 'categorias': return lista_(c.categorias, op.lista, function (g) {
      return { nome: texto_(g.nome, 60), tipo: g.tipo === 'Entrada' ? 'Entrada' : 'Saída', resultado: g.resultado !== false };
    });
    case 'importar': return importar_(c, op);
    default: throw new Error('Operação desconhecida: ' + op.op + '. Atualize o código da planilha.');
  }
}

/* Venda e caixa são guardados do jeito que chegam e vão assim para os outros aparelhos: uma lista ou um vazio
   no lugar de um número quebraria os relatórios de todos. */
function conferirRegistro_(op) {
  const objeto = function (x) { return x == null || (typeof x === 'object' && !Array.isArray(x)); };
  const lista = function (x) { return x == null || (Array.isArray(x) && x.every(function (y) { return !!y && objeto(y); })); };
  const deLista = op.op === 'formas' || op.op === 'categorias' || op.op === 'importar'; // nestas, os nomes abaixo são listas
  if (typeof op.op !== 'string' || !objeto(op.campos) || !objeto(op.era) || !objeto(op.acesso) || !objeto(op.config) || !objeto(op.chaves) || !objeto(op.mov) || !objeto(op.fim) || !objeto(op.dias) || !(deLista ? lista : objeto)(op.de)
    || ![op.lista, op.linhas, op.consumo, op.itens, op.clientes, op.encomendas, op.produtos, op.vendas, op.movimentos, op.financeiro, op.caixas, op.usuarios, op.alteracoes].concat(deLista ? [op.formas, op.categorias] : []).every(lista)) throw new Error('Registro incompleto.');
  conferirIds_(op);
  if (op.op === 'venda') conferirVenda_(op.venda);
  else if (op.op === 'caixa') conferirCaixa_(op.caixa);
  else if (op.op === 'caixa.mov' || op.op === 'caixa.fechar') conferirPasso_(op);
  else if (op.op === 'escala') conferirEscala_(op);
  else if (op.op === 'estoque') conferirEstoque_(op);
  else if (op.op === 'encomenda') { conferirEncomenda_(op.campos); if (op.de) conferirEncomenda_(op.de); }
  else if (op.op === 'devolver' && (!instante_(op.data) || !Array.isArray(op.itens) || !op.itens.every(function (i) { return letras_(i, ['p']) && !!i.p && valor_(i.qtd); }))) throw new Error('Devolução incompleta.');
}
/* Toda identificação é criada pelo aplicativo, só com letras, números e traço. Outra coisa, como "__proto__", confundiria
   as buscas por ela, e a planilha pararia para todos. */
const DE_ID = ['id', 'p', 'alvo', 'com', 'caixa', 'venda', 'encomenda', 'conta', 'gaveta'];
function conferirIds_(o) {
  Object.keys(o).forEach(function (k) {
    const x = o[k], deId = DE_ID.indexOf(k) >= 0;
    if (x && typeof x === 'object' && !(deId && Array.isArray(x))) conferirIds_(x);
    else if (x && deId && !(typeof x === 'string' && /^[\w-]{1,80}$/.test(x) && !(x in {}))) throw new Error('Registro com a identificação errada.');
  });
}
const valor_ = function (x) { return typeof x === 'number' && x >= 0 && x < 1e9; };
const talvez_ = function (x) { return x == null || valor_(x); };
const letras_ = function (o, campos) { return !!o && typeof o === 'object' && campos.every(function (k) { return o[k] == null || typeof o[k] === 'string'; }); };

/* O Google aceita até 50 mil letras por célula. Passou disso, só este registro é recusado. */
function conferirTamanho_(doc, nome) {
  if (JSON.stringify(doc).length > 49000) throw new Error(nome + ' com registros demais: não cabe na planilha.');
}
function conferirVenda_(v) {
  if (!v || !v.id || !instante_(v.data)) throw new Error('Venda sem identificação ou data.');
  if (!Array.isArray(v.itens) || !v.itens.length || v.itens.length > 300) throw new Error('Venda sem itens.');
  const itens = v.itens.every(function (i) { return letras_(i, ['p', 'codigo', 'nome', 'un', 'cat']) && !!i.nome && valor_(i.qtd) && valor_(i.preco) && valor_(i.total) && talvez_(i.desc) && talvez_(i.custo) && talvez_(i.cheio); });
  const pagos = Array.isArray(v.pagamentos) && v.pagamentos.every(function (p) { return letras_(p, ['forma', 'tipo', 'recebe', 'cliente']) && !!p.forma && valor_(p.valor) && talvez_(p.taxa) && (!p.recebe || data_(p.recebe) === p.recebe); });
  if (!itens || !pagos || !valor_(v.total) || ![v.subtotal, v.desconto, v.custo, v.semCusto, v.recebido, v.troco].every(talvez_)
    || !(v.consumo == null || (Array.isArray(v.consumo) && v.consumo.length <= 200 && v.consumo.every(function (i) { return letras_(i, ['p']) && !!i.p && valor_(i.qtd); })))
    || !letras_(v, ['id', 'numero', 'data', 'aparelho', 'operador', 'caixa', 'cliente', 'obs', 'quem', 'liberadaPor', 'situacao', 'encomenda'])) throw new Error('Venda com valor inválido.');
  /* só a carga inicial traz venda já cancelada ou com devolução: nas outras, os dois saem antes de gravar */
  const x = v.cancelada, voltou = v.devolvidos == null ? [] : v.devolvidos;
  if ((x != null && !(letras_(x, ['motivo', 'operador', 'liberou']) && instante_(x.data))) || !Array.isArray(voltou) || !voltou.every(function (d) {
    return letras_(d, ['id', 'motivo', 'operador', 'liberou', 'destino']) && instante_(d.data) && valor_(d.valor) && Array.isArray(d.itens) && d.itens.every(function (i) { return letras_(i, ['p', 'codigo', 'nome', 'un', 'cat']) && !!i.nome && valor_(i.qtd) && valor_(i.preco) && valor_(i.valor) && talvez_(i.custo); })
      && (d.tirou == null || (Array.isArray(d.tirou) && d.tirou.every(function (p) { return letras_(p, ['forma', 'tipo']) && valor_(p.valor); })));
  })) throw new Error('Venda com cancelamento ou devolução inválidos.');
  conferirTamanho_(v, 'Venda');
}
function venda_(c, op, quem, liberou) {
  const v = op.venda, e = v.encomenda ? acharEncomenda_(c, v.encomenda) : null, especial = v.liberada || v.acimaDoLimite;
  const decidida = !!liberou && !quem; // só com a assinatura do administrador: ele viu a recusa e mandou entrar
  if (e && e.doc.situacao !== 'aberta' && !decidida) throw new Error('A encomenda ' + e.doc.numero + ' já tinha sido ' + e.doc.situacao + ' em outro aparelho.');
  /* cancelar, devolver e autorizar são registros à parte, com a assinatura de quem fez: aqui não se aceita pronto */
  v.situacao = 'ok';
  delete v.cancelada;
  delete v.devolvidos;
  if (!especial) delete v.liberadaPor;
  if (quem) { v.quem = quem.id; v.operador = quem.nome; }
  if (especial && (liberou || quem)) v.liberadaPor = (liberou || quem).nome;
  v.itens.concat(v.consumo || []).forEach(function (i) { moverSaldo_(c, i.p, -i.qtd, v.data); });
  if (e) mudarEncomenda_(c, e, { situacao: 'entregue', venda: v.id, fim: { data: v.data, quem: v.operador || '' } });
  const x = caixaCerto_(c, v.caixa, v.data);
  if (x) { v.caixa = x.doc.id; atrasou_(c, x, v.data, v.id, somaVenda_(v.pagamentos, v.total, 1), porForma_(v.pagamentos, 1, 1), 'Venda ' + v.numero); }
  c.vendas.push({ doc: v });
}
/* O que uma venda, um cancelamento ou uma devolução muda na conta de um caixa */
function somaVenda_(pagos, total, sinal, n) {
  return { n: n == null ? sinal : n, total: sinal * total, dinheiro: sinal * pagos.filter(function (p) { return p.tipo === 'Dinheiro'; }).reduce(function (s, p) { return s + p.valor; }, 0) };
}
function porForma_(pagos, sinal, n) { return pagos.map(function (p) { return { forma: p.forma, valor: sinal * p.valor, n: n }; }); }

function acharVenda_(c, id) {
  const aqui = c.vendas.concat(c.alteradas).filter(function (x) { return x.doc.id === id; })[0];
  if (aqui) return aqui;
  if (!(id in c.achadas)) {
    c.achadas[id] = naAba_(c, 'vendas', id);
  }
  return c.achadas[id];
}
/* A linha de uma aba grande, achada só pela identificação. "antes" é o texto como estava, para desfazer. */
function naAba_(c, aba, id) {
  const t = cabecalho_(c.ss, aba), k = coluna_(t, '_id').indexOf(id);
  if (k < 0) return null;
  const antes = String(t.sh.getRange(k + 2, t.pos._json + 1).getValue());
  return { doc: JSON.parse(antes), antes: antes };
}
function alterarVenda_(c, alvo) { if (c.vendas.indexOf(alvo) < 0 && c.alteradas.indexOf(alvo) < 0) c.alteradas.push(alvo); }
function cancelar_(c, op, quem, liberou) {
  if (!instante_(op.data)) throw new Error('Cancelamento sem data.');
  const dados = { data: op.data, motivo: texto_(op.motivo, 200), operador: quem ? quem.nome : texto_(op.operador, 60) };
  if (liberou) dados.liberou = liberou.nome;
  const alvo = acharVenda_(c, op.venda);
  if (!alvo) throw new Error('A venda a cancelar não está na planilha.');
  if (alvo.doc.situacao === 'cancelada') return;
  alterarVenda_(c, alvo);
  const x = c.caixas.porId[alvo.doc.caixa], v = COMUM.naHora(alvo.doc, x ? x.doc.fechamento : ''); // sem a devolução que só veio depois de o caixa fechar
  atrasou_(c, x, op.data, op.id, somaVenda_(v.pagamentos, v.total, -1), porForma_(v.pagamentos, -1, -1), 'Cancelamento da venda ' + v.numero);
  alvo.doc.situacao = 'cancelada';
  alvo.doc.cancelada = dados;
  alvo.doc.itens.concat(alvo.doc.consumo || []).forEach(function (i) { moverSaldo_(c, i.p, i.qtd, op.data); });
  /* a encomenda que esta venda entregou volta a esperar, com o sinal que já tinha */
  const e = alvo.doc.encomenda ? acharEncomenda_(c, alvo.doc.encomenda) : null;
  if (e && e.doc.venda === alvo.doc.id) mudarEncomenda_(c, e, { situacao: 'aberta', venda: '', fim: null });
  baixarFiado_(c, alvo.doc.id, TUDO);
}
function devolver_(c, op, quem, liberou) {
  const alvo = acharVenda_(c, op.venda);
  if (!alvo) throw new Error('A venda desta devolução não está na planilha.');
  const r = COMUM.devolver(alvo.doc, { id: op.id, data: op.data, itens: op.itens, forma: texto_(op.forma, 40), destino: op.destino, motivo: texto_(op.motivo, 200), operador: quem ? quem.nome : texto_(op.operador, 60), liberou: liberou ? liberou.nome : '' });
  if (r.erro) throw new Error(r.erro);
  if (r.repetida) return;
  conferirTamanho_(r.venda, 'Venda');
  alterarVenda_(c, alvo);
  atrasou_(c, c.caixas.porId[r.venda.caixa], op.data, op.id, somaVenda_(r.tirou, r.valor, -1, 0), porForma_(r.tirou, -1, 0), 'Devolução na venda ' + r.venda.numero);
  alvo.doc = r.venda;
  r.itens.forEach(function (i) { moverSaldo_(c, i.p, i.qtd, op.data); });
  baixarFiado_(c, r.venda.id, r.fiado);
}
const TUDO = 1e9;
/* O fiado em aberto diminui com a devolução e some com o cancelamento, no mesmo registro: assim não depende do que o
   aparelho sabia da conta. */
function baixarFiado_(c, venda, valor) {
  COMUM.abater(c.financeiro.lista, venda, valor).muda.forEach(function (x) {
    const l = c.financeiro.porId[x.id];
    lembrar_(c.financeiro, c.eram.contas, x.id);
    if (x.valor > 0) upsert_(c.financeiro, Object.assign(semLinha_(l), { valor: x.valor })); else excluir_(c.financeiro, x.id);
  });
}

/* ---- encomendas ---- */
/* Como as vendas: cada uma é uma linha, lida só quando alguém mexe nela, e os aparelhos recebem só o que mudou */
function acharEncomenda_(c, id) {
  const aqui = c.encomendas.filter(function (x) { return x.doc.id === id; })[0];
  if (aqui) return aqui;
  if (!(id in c.pedidas)) c.pedidas[id] = naAba_(c, 'encomendas', id);
  return c.pedidas[id];
}
function mudarEncomenda_(c, e, muda) {
  if (c.encomendas.indexOf(e) < 0) c.encomendas.push(e);
  e.doc = Object.assign({}, e.doc, muda);
}
function conferirEncomenda_(x) {
  if (!x) throw new Error('Encomenda incompleta.');
  const itens = x.itens == null || (Array.isArray(x.itens) && x.itens.length > 0 && x.itens.length <= 100 && x.itens.every(function (i) { return letras_(i, ['p', 'codigo', 'nome', 'un', 'cat']) && !!i.p && !!i.nome && valor_(i.qtd) && i.qtd > 0 && valor_(i.preco) && talvez_(i.custo) && talvez_(i.cheio); }));
  const s = x.sinal, f = x.fim;
  if (!itens || !letras_(x, ['numero', 'criada', 'cliente', 'telefone', 'entrega', 'obs', 'situacao', 'operador', 'quem', 'aparelho']) || !talvez_(x.total) || (x.entrega != null && !instante_(x.entrega))
    || (s != null && !(letras_(s, ['forma', 'conta']) && valor_(s.valor) && s.valor > 0 && !!s.forma && !!s.conta)) || (f != null && !(letras_(f, ['data', 'quem', 'motivo', 'sinal']) && instante_(f.data)))) throw new Error('Encomenda com valor inválido.');
}
/* Entregar é a venda que faz, e reabrir, o cancelamento dela. Daqui a encomenda só nasce, muda ou é cancelada. */
function encomenda_(c, op, quem) {
  const id = texto_(op.alvo, 60), x = op.campos, atual = acharEncomenda_(c, id), muda = {};
  if (!id) throw new Error('Encomenda sem identificação.');
  if (x.situacao === 'cancelada' && atual) {
    const f = x.fim || {};
    mudarEncomenda_(c, atual, { situacao: 'cancelada', fim: { data: instante_(f.data) ? f.data : c.agora, quem: quem ? quem.nome : texto_(f.quem, 60), motivo: texto_(f.motivo, 200), sinal: f.sinal === 'fica' ? 'fica' : atual.doc.sinal ? 'devolve' : '' } });
    return;
  }
  const textos = { cliente: 60, telefone: 30, obs: 300 };
  Object.keys(textos).forEach(function (k) { if (k in x) muda[k] = texto_(x[k], textos[k]); });
  if (x.entrega) muda.entrega = x.entrega;
  if (x.itens) {
    muda.itens = x.itens.map(function (i) {
      const r = { p: i.p, codigo: i.codigo || '', nome: texto_(i.nome, 120), un: i.un || 'un', cat: i.cat || '', qtd: arred_(i.qtd, 3), preco: arred_(i.preco, 2), custo: i.custo == null ? null : arred_(i.custo, 4) };
      if (i.cheio > i.preco) r.cheio = arred_(i.cheio, 2);
      return r;
    });
    muda.total = arred_(muda.itens.reduce(function (s, i) { return s + arred_(i.qtd * i.preco, 2); }, 0), 2);
  }
  if ('sinal' in x) muda.sinal = x.sinal ? { valor: arred_(x.sinal.valor, 2), forma: texto_(x.sinal.forma, 40), conta: texto_(x.sinal.conta, 60) } : null;
  if (atual) { mudarEncomenda_(c, atual, muda); return; }
  if (!muda.itens || !muda.entrega || !instante_(x.criada)) throw new Error('Encomenda incompleta.');
  mudarEncomenda_(c, { doc: { id: id } }, Object.assign({ numero: texto_(x.numero, 20), criada: x.criada, cliente: '', telefone: '', obs: '', sinal: null, situacao: 'aberta', venda: '', fim: null,
    operador: quem ? quem.nome : texto_(x.operador, 60), quem: quem ? quem.id : texto_(x.quem, 60), aparelho: texto_(x.aparelho, 40) }, muda));
}
function conferirEstoque_(op) {
  const linhas = op.linhas, certa = function (campo) { return function (l) { return letras_(l, ['id', 'p', 'vence']) && !!l.id && !!l.p && talvez_(l.custo) && valor_(l[campo]) && (!l.vence || data_(l.vence) === l.vence); }; };
  if (!op.tipo || typeof op.tipo !== 'string' || !Array.isArray(linhas) || !linhas.length || !instante_(op.data) || !linhas.every(certa(op.tipo === 'Contagem' || op.tipo === 'Saldo inicial' ? 'contado' : 'qtd')) || !(op.consumo || []).every(certa('qtd'))) {
    throw new Error('Movimento de estoque incompleto.');
  }
}
/* A mesma conta de regras.js (aplicarEstoque), agora sobre o saldo que vale: o da planilha */
function estoque_(c, op, quem) {
  const linhas = op.linhas, consumo = op.consumo || [];
  if (linhas.concat(consumo).map(function (l) { return jaExiste_(c, 'movimentos', l.id); }).some(Boolean)) return;
  linhas.forEach(function (l) { movimento_(c, op, op.tipo, l, quem); });
  consumo.forEach(function (l) { movimento_(c, op, 'Consumo', l, quem); }); // os ingredientes, pela ficha técnica
}
function movimento_(c, op, tipo, l, quem) {
  const p = c.produtos.porId[l.p];
  if (!p) return;
  let delta;
  if (tipo === 'Contagem' || tipo === 'Saldo inicial') {
    delta = arred_(l.contado - (p.estoque || 0), 3);
    if (!p.controla) alterar_(c.produtos, p, 'controla', true);
    if (l.custo != null) alterar_(c.produtos, p, 'custo', arred_(l.custo, 4));
    saldo_(c, p, arred_(l.contado, 3));
    alterar_(c.produtos, p, 'contado', op.data);
  } else {
    delta = tipo === 'Perda' || tipo === 'Consumo' ? -arred_(l.qtd, 3) : arred_(l.qtd, 3);
    if (delta > 0 && l.custo != null) alterar_(c.produtos, p, 'custo', custoMedio_(p.controla ? p.estoque : 0, p.custo, l.qtd, l.custo));
    moverSaldo_(c, p.id, delta, op.data);
  }
  const m = {
    id: l.id, data: op.data, tipo: texto_(tipo, 30), p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, insumo: p.tipo === 'Insumo',
    qtd: delta, custo: l.custo != null && tipo === 'Compra' ? arred_(l.custo, 4) : p.custo, saldo: p.controla ? p.estoque : null,
    fornecedor: texto_(op.fornecedor, 100), motivo: texto_(l.motivo || (tipo === 'Consumo' ? 'Produção' : op.motivo), 200), operador: quem ? quem.nome : texto_(op.operador, 60), aparelho: texto_(op.aparelho, 40), lote: op.id,
  };
  if (l.vence) m.vence = l.vence;
  c.movimentos.push({ doc: m });
}
function custoMedio_(estoque, custo, qtd, custoNovo) {
  if (custo == null || !(estoque > 0) || !(qtd > 0)) return arred_(custoNovo, 4);
  return arred_((estoque * custo + qtd * custoNovo) / (estoque + qtd), 4);
}
function moverSaldo_(c, id, delta, data) {
  const p = c.produtos.porId[id];
  if (!p || !p.controla || (p.contado && data <= p.contado)) return; // já contado depois disso
  saldo_(c, p, arred_((p.estoque || 0) + delta, 3));
}
function saldo_(c, p, valor) {
  alterar_(c.produtos, p, 'estoque', valor);
  if (p.linha) mudar_(c.produtos.t, p.linha, '_estoque', valor);
}

function produto_(c, op) {
  const id = texto_(op.alvo, 60), x = Object.assign({}, op.campos);
  let p = c.produtos.porId[id];
  if (!id) throw new Error('Produto sem identificação.');
  if (!p) {
    if (!texto_(x.nome, 120)) throw new Error('Produto sem nome.');
    p = { id: id, codigo: '', nome: '', descricao: '', categoria: '', tipo: 'Revenda', unidade: 'un', preco: 0, custo: null, margemMinima: null,
      controla: true, estoque: 0, minimo: 0, perguntar: false, barras: '', ativo: true, contado: '', promoPreco: null, promoDe: '', promoAte: '', validade: null, receita: '' };
    c.produtos.lista.push(p);
    c.produtos.porId[id] = p;
    if (!x.codigo || c.produtos.lista.some(function (o) { return o !== p && o.codigo === String(x.codigo); })) x.codigo = proximoCodigo_(c.produtos.lista);
  }
  Object.keys(x).forEach(function (k) {
    const v = CONVERTER[k] ? CONVERTER[k](x[k]) : undefined;
    if (v !== undefined && !(k === 'nome' && !v)) alterar_(c.produtos, p, k, v);
  });
}
/* Do jeito que a planilha vai ler de volta: se ficasse diferente, pareceria mudança feita à mão */
const CONVERTER = {
  codigo: function (v) { return texto_(v, 30); }, nome: function (v) { return texto_(v, 120); }, descricao: function (v) { return texto_(v, 500); }, categoria: function (v) { return texto_(v, 60); },
  tipo: function (v) { return tipoProduto_(v); }, unidade: function (v) { return unidade_(v); }, preco: function (v) { return arred_(v, 2); }, custo: function (v) { return v == null || v === '' ? null : arred_(v, 4); },
  margemMinima: function (v) { return v == null || v === '' ? null : arred_(v, 2); }, controla: function (v) { return v !== false; }, minimo: function (v) { return arred_(v, 3); }, perguntar: function (v) { return v === true; },
  barras: function (v) { return texto_(v, 40); }, ativo: function (v) { return v !== false; },
  promoPreco: function (v) { return promo_(v); }, promoDe: function (v) { return data_(typeof v === 'string' ? v : ''); }, promoAte: function (v) { return data_(typeof v === 'string' ? v : ''); },
  validade: function (v) { return validade_(v); }, receita: function (v) { return COMUM.textoReceita(v); },
};
function promo_(v) { const n = numero_(v); return n != null && n > 0 ? arred_(n, 2) : null; }
function validade_(v) { const n = numero_(v); return n != null && n >= 0 && n < 5000 ? Math.round(n) : null; }

function cliente_(c, op) {
  const id = texto_(op.alvo, 60), x = op.campos || {}, nome = texto_(x.nome, 60);
  let p = c.clientes.porId[id];
  if (!id || (!p && !nome)) throw new Error('Cliente sem nome.');
  if (!p) { p = { id: id, nome: nome, telefone: '', limite: null, obs: '' }; c.clientes.lista.push(p); c.clientes.porId[id] = p; }
  if (nome) alterar_(c.clientes, p, 'nome', nome);
  if ('telefone' in x) alterar_(c.clientes, p, 'telefone', texto_(x.telefone, 30));
  if ('limite' in x) alterar_(c.clientes, p, 'limite', limite_(x.limite));
  if ('obs' in x) alterar_(c.clientes, p, 'obs', texto_(x.obs, 300));
}
function limite_(v) { const n = numero_(v); return n == null ? null : arred_(Math.max(0, n), 2); }

function conferirLancamento_(l) {
  if (!l || !l.id || typeof l.id !== 'string' || !valor_(l.valor) || !l.valor) throw new Error('Lançamento sem valor.');
}
/* A mesma conta quitada em dois aparelhos, um deles sem internet: vale a primeira que chegou, e a segunda espera alguém
   decidir. "de" diz como ela estava no aparelho de quem mandou. */
function conferirQuitada_(c, op) {
  const l = op.lancamento, de = op.de, era = c.financeiro.porId[l.id];
  if (!era || !era.pago || !de || (typeof de.pago === 'boolean' ? de.pago : l.pago)) return;
  throw new Error('Essa conta já foi ' + (era.tipo === 'Entrada' ? 'recebida' : 'paga') + ' em outro aparelho, em ' + era.pagoEm.split('-').reverse().join('/') + '.');
}
function lancamento_(c, l, quando) {
  conferirLancamento_(l);
  /* paga ou recebida agora com o dinheiro de um caixa que outro aparelho já pode ter fechado */
  const era = c.financeiro.porId[l.id], x = quando && l.pago && l.caixa && !(era && era.pago && era.caixa === l.caixa) ? caixaCerto_(c, l.caixa, quando) : null;
  if (x) l.caixa = x.doc.id;
  if (quando) lembrar_(c.financeiro, c.eram.contas, l.id);
  const vence = data_(l.vencimento, c.fuso) || c.agora.slice(0, 10);
  const novo = {
    id: l.id, tipo: l.tipo === 'Entrada' ? 'Entrada' : 'Saída', categoria: texto_(l.categoria, 60), descricao: texto_(l.descricao, 200), valor: arred_(l.valor, 2),
    vencimento: vence, pago: !!l.pago, pagoEm: l.pago ? data_(l.pagoEm, c.fuso) || vence : '', forma: texto_(l.forma, 40), obs: texto_(l.obs, 300),
    origem: texto_(l.origem, 80), caixa: texto_(l.caixa, 60), hora: !l.pago || !l.caixa ? '' : instante_(l.hora) ? l.hora : quando || '',
  };
  upsert_(c.financeiro, novo);
  if (x) atrasou_(c, x, quando, novo.id, novo.tipo === 'Entrada' ? { recebidos: novo.valor } : { pagos: novo.valor }, null, novo.descricao || novo.categoria || novo.tipo);
}
function conferirCaixa_(x) {
  if (!x || !x.id || !instante_(x.abertura) || (x.fechamento && !instante_(x.fechamento))) throw new Error('Caixa sem abertura.');
  const conta = function (n) { return typeof n === 'number' && Math.abs(n) < 1e9; }, movs = x.movs == null ? [] : x.movs, r = x.resumo, somas = function (l) { return Array.isArray(l) && l.every(function (o) { return letras_(o, ['nome', 'tipo', 'descricao']) && conta(o.valor) && (o.n == null || conta(o.n)); }); };
  if (!letras_(x, ['id', 'aparelho', 'aparelhoId', 'gaveta', 'operador', 'obs', 'fechou', 'fechamento']) || !valor_(x.fundo) || (x.havia != null && !conta(x.havia)) || !Array.isArray(movs) || !movs.every(movCerto_)
    || !(x.tarde == null || (Array.isArray(x.tarde) && x.tarde.every(function (id) { return typeof id === 'string'; })))
    || (x.fechamento && (!valor_(x.contado) || (x.esperado != null && !conta(x.esperado)) || (x.diferenca != null && !conta(x.diferenca))))
    || (r != null && (!somas(r.formas) || !somas(r.contas) || ![r.n, r.total, r.dinheiro, r.suprimentos, r.sangrias, r.recebidos, r.pagos].every(function (n) { return n == null || conta(n); })))) throw new Error('Caixa com valor inválido.');
  conferirTamanho_(x, 'Caixa');
}
function movCerto_(m) { return letras_(m, ['id', 'data', 'motivo', 'por', 'acesso']) && instante_(m.data) && (m.tipo === 'Sangria' || m.tipo === 'Suprimento') && valor_(m.valor); }
function guardarCaixa_(c, doc) {
  if (c.caixas.porId[doc.id]) return; // já está aqui: é o pedido refeito
  const novo = { id: doc.id, doc: doc };
  c.caixas.lista.push(novo);
  c.caixas.porId[doc.id] = novo;
}
/* Abrir. O resto do caixa chega um passo por vez: retirada, dinheiro colocado e fechamento. */
function caixa_(c, x, quem) {
  if (c.caixas.porId[x.id]) return; // já está aqui: é o pedido refeito
  lembrar_(c.caixas, c.eram.caixas, x.id);
  guardarCaixa_(c, Object.assign({ id: x.id, aparelho: texto_(x.aparelho, 40), aparelhoId: x.aparelhoId || '', gaveta: x.gaveta || x.aparelhoId || '', operador: quem ? quem.nome : texto_(x.operador, 60), abertura: x.abertura, fundo: arred_(x.fundo, 2), movs: [], fechamento: '' },
    x.havia == null ? {} : { havia: arred_(x.havia, 2) }));
  trazer_(c, c.caixas.porId[x.id]);
}
/* Dois aparelhos na mesma gaveta, sem internet: um fecha e abre de novo, e o outro, sem saber, continua no caixa anterior.
   Se foi este que chegou primeiro, o que ele fez depois da nova abertura passa agora para o caixa novo. */
function trazer_(c, novo) {
  const lista = c.caixas.lista.map(doc_), daqui = function (id, quando) { return !!id && id !== novo.id && quando >= novo.doc.abertura && (COMUM.caixaDe(lista, id, quando) || {}).id === novo.id; };
  c.caixas.lista.forEach(function (x) {
    const vao = (x.doc.movs || []).filter(function (m) { return daqui(x.id, m.data); });
    if (!vao.length) return;
    lembrar_(c.caixas, c.eram.caixas, x.id);
    x.doc = Object.assign({}, x.doc, { movs: x.doc.movs.filter(function (m) { return vao.indexOf(m) < 0; }) });
    x.mudou = true;
    novo.doc = Object.assign({}, novo.doc, { movs: novo.doc.movs.concat(vao) });
  });
  c.financeiro.lista.forEach(function (l) {
    if (!l.pago || !l.hora || !daqui(l.caixa, l.hora)) return;
    lembrar_(c.financeiro, c.eram.contas, l.id);
    l.caixa = novo.id;
    l.mudou = true;
  });
  vendasDesde_(c, novo.doc.abertura).forEach(function (v) {
    if (!daqui(v.caixa, v.data)) return;
    const alvo = acharVenda_(c, v.id);
    alterarVenda_(c, alvo);
    alvo.doc.caixa = novo.id;
  });
}
function conferirPasso_(op) {
  const m = op.mov, f = op.fim;
  if (!op.alvo || (op.op === 'caixa.mov' ? !m || !m.id || !movCerto_(m) : !f || !instante_(f.fechamento) || !valor_(f.contado) || !letras_(f, ['obs']))) throw new Error('Registro de caixa incompleto.');
}
/* O fechamento é refeito aqui, com as vendas de todos os aparelhos: o que fechou podia ainda não saber da última venda
   de outro que usa a mesma gaveta. O que foi contado é o que a pessoa contou. */
function conferirFechamento_(c, op) {
  const x = c.caixas.porId[op.alvo], f = op.fim;
  if (!x || x.doc.fechamento) return;
  op.fim = Object.assign({ fechamento: f.fechamento, obs: texto_(f.obs, 300) }, COMUM.fimDoCaixa(COMUM.resumoCaixa(Object.assign({}, x.doc, { fechamento: f.fechamento }), vendasDesde_(c, x.doc.abertura), c.financeiro.lista), f.contado));
}
/* As vendas gravadas desde a abertura do caixa, mais as deste pedido, que ainda não foram para a aba */
function vendasDesde_(c, desde) {
  const t = cabecalho_(c.ss, 'vendas'), linhas = linhasOnde_(coluna_(t, '_data'), function (d) { return String(d) >= desde; }), daqui = c.vendas.concat(c.alteradas).map(doc_), mudou = dentro_(daqui.map(function (v) { return v.id; }));
  return lerDocs_(t, linhas).filter(function (v) { return !mudou[v.id]; }).concat(daqui);
}
/* O documento de cada linha pedida. As vizinhas são lidas juntas. */
function lerDocs_(t, linhas) {
  const r = [];
  for (let i = 0; i < linhas.length;) {
    let j = i;
    while (j + 1 < linhas.length && linhas[j + 1] === linhas[j] + 1) j++;
    t.sh.getRange(linhas[i], t.pos._json + 1, j - i + 1, 1).getValues().forEach(function (l) {
      try { r.push(JSON.parse(l[0])); } catch (x) { /* linha mexida à mão: ignora e segue */ }
    });
    i = j + 1;
  }
  return r;
}
function mudarCaixa_(c, op, quem) {
  const m = op.mov, passo = { op: op.op, alvo: op.alvo };
  if (m) passo.mov = Object.assign({ id: m.id, tipo: m.tipo, valor: arred_(m.valor, 2), data: m.data, motivo: texto_(m.motivo, 100), por: quem ? quem.nome : texto_(m.por, 60) }, m.acesso ? { acesso: texto_(m.acesso, 60) } : {});
  if (op.fim) passo.fim = Object.assign({}, op.fim, { fechou: quem ? quem.nome : texto_(op.fim.fechou, 60) });
  const doc = COMUM.mudarCaixa(c.caixas.lista.map(doc_), passo);
  if (!doc) throw new Error('Esse caixa não está na planilha.');
  const x = c.caixas.porId[doc.id], antes = x.doc;
  if (doc === antes) return;
  conferirTamanho_(doc, 'Caixa');
  lembrar_(c.caixas, c.eram.caixas, doc.id);
  x.doc = doc;
  x.mudou = true;
  if (antes.fechamento && doc.esperado !== antes.esperado) refez_(c, antes, doc, m.tipo);
}
/* O caixa pode ter sido fechado em outro aparelho enquanto este estava sem internet. Vale o que estava aberto na hora. */
function caixaCerto_(c, id, quando) {
  const x = c.caixas.porId[id];
  if (!x || !x.doc.fechamento || !(quando > x.doc.fechamento)) return x || null;
  return c.caixas.porId[COMUM.caixaDe(c.caixas.lista.map(doc_), id, quando).id];
}
/* Aconteceu antes do fechamento e só chegou agora: a conta do caixa é refeita, e Alterações mostra por quê */
function atrasou_(c, x, quando, id, d, formas, oque) {
  const antes = x && x.doc;
  if (!antes || !antes.fechamento || quando > antes.fechamento) return;
  const doc = COMUM.acertar(antes, id, d, formas);
  if (doc === antes) return;
  lembrar_(c.caixas, c.eram.caixas, doc.id);
  x.doc = doc;
  x.mudou = true;
  refez_(c, antes, doc, oque);
}
function refez_(c, antes, doc, oque) {
  if (antes.esperado === doc.esperado) return; // não foi em dinheiro: a gaveta não muda
  c.registros.push({ doc: { id: 'r-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16), data: c.agora, quem: '', nome: 'Planilha', acao: 'Refez a conta', tipo: 'Caixa', alvo: doc.id, sobre: doc.aparelho,
    mudou: [['Devia ter', ACESSO.reais(antes.esperado), ACESSO.reais(doc.esperado)], ['Diferença', ACESSO.reais(antes.diferenca), ACESSO.reais(doc.diferenca)], ['Chegou depois', '', texto_(oque, 200)]], liberou: '', aparelho: 'Planilha' } });
}
function config_(c, campos) {
  Object.keys(campos || {}).forEach(function (k) {
    if (!(k in c.config.linhas)) return;
    const v = CONFIG_NUMERO[k] ? numero_(campos[k]) || 0 : EM_BRANCO[k] ? limiteGeral_(campos[k]) : k === 'logo' ? logo_(campos[k], true) : texto_(campos[k], 300);
    c.config.valores[k] = v;
    mudar_(c.config.t, c.config.linhas[k], 'valor', typeof v === 'number' ? String(v).replace('.', ',') : v);
  });
}
/* No limite de fiado, em branco quer dizer sem limite, e zero, que ninguém compra fiado sem ter um limite só seu.
   Nas horas da semana, em branco quer dizer o limite da lei. */
const EM_BRANCO = { limiteFiado: true, horasSemana: true };
function limiteGeral_(v) { const n = limite_(v); return n == null ? '' : n; }
/* A logo mora em uma célula, como texto. O aplicativo já manda no tamanho certo. */
function logo_(v, avisar) {
  const s = v == null ? '' : String(v).trim();
  if (!s || (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s) && s.length <= 49000)) return s;
  if (avisar) throw new Error('A logo não cabe na planilha. Escolha a imagem de novo pelo aplicativo.');
  return '';
}
function comNome_(lista) {
  const r = Array.isArray(lista) ? lista.filter(function (x) { return texto_(x.nome, 40); }) : [];
  if (!r.length) throw new Error('Lista vazia.');
  return r;
}
function lista_(tab, lista, conv) {
  tab.lista = comNome_(lista).map(conv);
  tab.trocada = true;
}

/* Carga inicial: um aparelho que já vinha sendo usado sozinho manda tudo o que tem.
   Os saldos vêm prontos, então nada aqui mexe no estoque. */
function importar_(c, op) {
  /* confere tudo antes de guardar a primeira linha: ou entra inteiro, ou não entra */
  (op.vendas || []).forEach(conferirVenda_);
  (op.caixas || []).forEach(conferirCaixa_);
  (op.financeiro || []).forEach(conferirLancamento_);
  (op.encomendas || []).forEach(conferirEncomenda_);
  if (op.config) logo_(op.config.logo, true);
  [op.formas, op.categorias].forEach(function (l) { if (l) comNome_(l); });
  /* primeiro os usuários: é com as chaves deles que o resto do envio vem assinado */
  const vem = op.usuarios || [];
  if (!c.usuarios.lista.length && vem.some(function (u) { return u.ativo && u.perfil === ACESSO.ADMIN; })) {
    try {
      vem.forEach(function (u) { usuario_(c, { alvo: u.id, campos: u, acesso: u.acesso, k: (op.chaves || {})[u.id] }, true); });
    } catch (x) {
      c.usuarios.lista.length = 0;
      c.usuarios.porId = Object.create(null);
      throw x;
    }
  }
  (op.produtos || []).forEach(function (p) {
    const id = texto_(p.id, 60);
    if (!id || c.produtos.porId[id] || !texto_(p.nome, 120)) return;
    const novo = { id: id, estoque: arred_(p.estoque, 3), contado: instante_(p.contado) ? p.contado : '' };
    Object.keys(CONVERTER).forEach(function (k) { novo[k] = CONVERTER[k](p[k]); });
    if (!novo.codigo) novo.codigo = proximoCodigo_(c.produtos.lista);
    c.produtos.lista.push(novo);
    c.produtos.porId[id] = novo;
  });
  (op.clientes || []).forEach(function (x) { if (!c.clientes.porId[x.id]) cliente_(c, { alvo: x.id, campos: x }); });
  (op.encomendas || []).forEach(function (e) {
    if (!e.id || typeof e.id !== 'string' || acharEncomenda_(c, e.id)) return;
    encomenda_(c, { alvo: e.id, campos: e });
    const nova = acharEncomenda_(c, e.id);
    if (e.situacao !== 'aberta') Object.assign(nova.doc, { situacao: e.situacao === 'entregue' ? 'entregue' : 'cancelada', venda: texto_(e.venda, 60), fim: e.fim || { data: e.entrega, quem: '' } });
  });
  (op.vendas || []).forEach(function (v) {
    if (!jaExiste_(c, 'vendas', v.id)) c.importadas.vendas.push({ doc: v });
  });
  (op.movimentos || []).forEach(function (m) { if (letras_(m, ['id', 'p', 'tipo', 'nome', 'un', 'codigo', 'fornecedor', 'motivo', 'operador', 'aparelho', 'lote']) && m.id && instante_(m.data) && typeof m.qtd === 'number' && talvez_(m.custo) && (m.saldo == null || typeof m.saldo === 'number') && !jaExiste_(c, 'movimentos', m.id)) c.importadas.movimentos.push({ doc: m }); });
  (op.alteracoes || []).forEach(function (r) {
    if (!r || !r.id || !instante_(r.data) || !Array.isArray(r.mudou) || jaExiste_(c, 'alteracoes', r.id)) return;
    c.registros.push({ doc: { id: texto_(r.id, 80), data: r.data, quem: texto_(r.quem, 60), nome: texto_(r.nome, 60), acao: texto_(r.acao, 60), tipo: texto_(r.tipo, 30), alvo: texto_(r.alvo, 60), sobre: texto_(r.sobre, 120),
      mudou: r.mudou.filter(Array.isArray).slice(0, 60).map(function (m) { return [texto_(m[0], 120), texto_(m[1], 500), texto_(m[2], 500)]; }), liberou: texto_(r.liberou, 60), aparelho: texto_(r.aparelho, 40) } });
  });
  (op.financeiro || []).forEach(function (l) { lancamento_(c, l); });
  (op.caixas || []).forEach(function (x) { guardarCaixa_(c, x); });
  if (op.formas) executar_(c, { op: 'formas', lista: op.formas });
  if (op.categorias) executar_(c, { op: 'categorias', lista: op.categorias });
  if (op.config) config_(c, op.config);
}

/* Segunda barreira contra registro repetido: a primeira é a lista do que o aparelho já entregou. O que acabou
   de ser feito está no fim da aba, e olhar só o fim basta. Reenvio e registro antigo pedem a aba inteira. */
function jaExiste_(c, aba, id, inteira) {
  if (!c.gravados[aba]) {
    const t = cabecalho_(c.ss, aba);
    const n = Math.min(2000, Math.max(0, t.ultima - 1));
    c.gravados[aba] = { t: t, tudo: n === t.ultima - 1, ids: Object.create(null) };
    if (n) t.sh.getRange(t.ultima - n + 1, t.pos._id + 1, n, 1).getValues().forEach(function (l) { c.gravados[aba].ids[l[0]] = true; });
  }
  const v = c.gravados[aba];
  if ((c.reenvio || inteira) && !v.tudo) {
    coluna_(v.t, '_id').forEach(function (x) { v.ids[x] = true; });
    v.tudo = true;
  }
  if (v.ids[id]) return true;
  v.ids[id] = true;
  return false;
}

function alterar_(tab, p, campo, valor) {
  if (p[campo] === valor) return;
  p[campo] = valor;
  if (!p.linha) return;
  const s = { controla: 1, ativo: 1, perguntar: 1 }, d = { promoDe: 1, promoAte: 1, admissao: 1 }, oculta = { contado: 1, receita: 1 };
  mudar_(tab.t, p.linha, oculta[campo] ? '_' + campo : campo, s[campo] ? (valor ? 'Sim' : 'Não') : d[campo] ? paraData_(valor, tab.fuso) : valor);
  if (campo === 'preco' || campo === 'custo') mudar_(tab.t, p.linha, 'margem', margem_(p.preco, p.custo));
}
function upsert_(tab, novo) {
  const atual = tab.porId[novo.id];
  if (!atual) {
    tab.lista.push(novo);
    tab.porId[novo.id] = novo;
    return;
  }
  Object.keys(novo).forEach(function (k) { atual[k] = novo[k]; });
  atual.mudou = true;
}
function excluir_(tab, id) {
  const x = tab.porId[id];
  if (!x) return;
  delete tab.porId[id];
  tab.lista.splice(tab.lista.indexOf(x), 1);
  if (x.linha) tab.excluidas.push(id);
}

/* ======================= funcionários ======================= */

/* Quem é administrador sempre pode retirar, e a coluna diz isso. A permissão guardada é a de quem é Usuário. */
function fazSangria_(u) { return u.perfil === ACESSO.ADMIN || u.sangria ? 'Sim' : 'Não'; }

/* A senha não chega aqui. "_acesso" guarda com que conferir a senha, e vai para os aparelhos; "_segredo"
   guarda a chave que confere a assinatura, e não sai da planilha. */
function usuario_(c, op, carga) {
  const x = op.campos || {}, nome = texto_(x.nome, 60);
  let u = c.usuarios.porId[op.alvo];
  if (!u && (!nome || !op.alvo)) throw new Error('Funcionário sem nome.');
  if (!u && !carga && !c.usuarios.lista.length && perfil_(x.perfil) !== ACESSO.ADMIN) throw new Error('O primeiro usuário precisa ser administrador.');
  const login = 'login' in x ? login_(x.login) : u ? u.login : '';
  if (login && c.usuarios.lista.some(function (o) { return o !== u && o.login === login; })) throw new Error('Já existe alguém com o usuário "' + login + '".');
  if (op.k) conferirChave_(op.acesso, op.k);
  if (!u) {
    u = { id: texto_(op.alvo, 60), nome: nome, funcao: texto_(x.funcao, 40), telefone: texto_(x.telefone, 30), admissao: data_(x.admissao), login: login, perfil: perfil_(x.perfil), ativo: x.ativo !== false, sangria: x.sangria === true && perfil_(x.perfil) !== ACESSO.ADMIN,
      horarios: COMUM.lerHorarios(x.horarios), dias: carga ? COMUM.juntarDias({}, x.dias, c.agora) : {}, acesso: acesso_(op.acesso), segredo: op.k ? { k: op.k } : {} };
    if (!u.login && u.perfil !== ACESSO.SEM) u.login = loginLivre_(c.usuarios.lista, nome);
    if (!ACESSO.entra(u)) u.segredo.ate = c.agora;
    c.usuarios.lista.push(u);
    c.usuarios.porId[u.id] = u;
    return;
  }
  if (nome) alterar_(c.usuarios, u, 'nome', nome);
  if (login) alterar_(c.usuarios, u, 'login', login);
  if ('funcao' in x) alterar_(c.usuarios, u, 'funcao', texto_(x.funcao, 40));
  if ('telefone' in x) alterar_(c.usuarios, u, 'telefone', texto_(x.telefone, 30));
  if ('admissao' in x) alterar_(c.usuarios, u, 'admissao', data_(x.admissao));
  if ('horarios' in x) { u.horarios = COMUM.lerHorarios(x.horarios); guardarEscala_(c, u); }
  const entrava = ACESSO.entra(u);
  if ('perfil' in x) alterar_(c.usuarios, u, 'perfil', perfil_(x.perfil));
  if ('sangria' in x || 'perfil' in x) {
    u.sangria = u.perfil !== ACESSO.ADMIN && ('sangria' in x ? x.sangria === true : u.sangria);
    if (u.linha) mudar_(c.usuarios.t, u.linha, 'sangria', fazSangria_(u));
  }
  if ('ativo' in x) alterar_(c.usuarios, u, 'ativo', x.ativo !== false);
  if (ACESSO.entra(u) !== entrava) {
    if (entrava) u.segredo.ate = c.agora; else delete u.segredo.ate;
    guardarAcesso_(c, u);
  }
}
/* A escala muda dia por dia: duas pessoas mexendo em dias diferentes não desfazem uma à outra */
function conferirEscala_(op) {
  const dias = Object.keys(op.dias || {});
  if (!op.alvo || !dias.length || dias.length > 370 || !dias.every(function (d) { const v = op.dias[d]; return data_(d) === d && (v === '' || COMUM.AUSENCIAS.indexOf(v) >= 0 || !!COMUM.turno(v)); })) throw new Error('Escala incompleta.');
}
function escala_(c, op) {
  const u = c.usuarios.porId[op.alvo];
  if (!u) throw new Error('Essa pessoa não está mais na aba Funcionários.');
  u.dias = COMUM.juntarDias(u.dias, op.dias, c.agora);
  guardarEscala_(c, u);
}
function guardarEscala_(c, u) {
  if (!u.linha) return;
  const o = linhaEscala_(c, u);
  Object.keys(o).forEach(function (id) { mudar_(c.usuarios.t, u.linha, id, o[id]); });
}
function linhaEscala_(c, u) {
  const hoje = c.agora.slice(0, 10), levas = [], curta = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
  Object.keys(u.dias).sort().forEach(function (d) {
    const l = levas[levas.length - 1];
    if (d < hoje) return;
    if (l && l.v === u.dias[d] && Date.parse(d + 'T00:00:00Z') - Date.parse(l.ate + 'T00:00:00Z') === 864e5) l.ate = d; else levas.push({ de: d, ate: d, v: u.dias[d] });
  });
  return { horario: COMUM.textoHorarios(u.horarios), mudancas: levas.map(function (l) { return curta(l.de) + (l.ate === l.de ? '' : ' a ' + curta(l.ate)) + ' ' + COMUM.textoDia(l.v); }).join('; ').slice(0, 1000),
    _horarios: JSON.stringify(u.horarios), _dias: JSON.stringify(u.dias) };
}

function senha_(c, op, quem) {
  const u = c.usuarios.porId[op.alvo];
  if (!u) throw new Error('Essa pessoa não está mais na aba Funcionários.');
  if (op.kr) {
    const rec = (u.acesso || {}).rec;
    if (!rec || !u.ativo || u.perfil !== ACESSO.ADMIN || prova_(op.kr) !== rec.prova) throw new Error('O código de recuperação de ' + u.nome + ' não confere.');
  }
  conferirChave_(op.acesso, op.k);
  const novo = acesso_(op.acesso), propria = !!quem && quem.id === u.id;
  /* quando é outra pessoa que redefine, o código de recuperação antigo morre junto: pode estar com quem não devia */
  if (!novo.rec && propria && u.acesso && u.acesso.rec) novo.rec = u.acesso.rec;
  trocarChave_(c, u, novo, op.k, propria);
}
/* Quem troca a própria senha pode ter outro aparelho sem internet, assinando com a antiga: ela vale mais
   três dias. Quando é outra pessoa que troca, a antiga só vale para o que foi feito até agora. */
function trocarChave_(c, u, acesso, k, propria) {
  const antigas = (u.segredo.antigas || []).filter(function (x) { return x.ate >= c.antigo && x.k !== k; });
  if (u.segredo.k && u.segredo.k !== k) antigas.push({ k: u.segredo.k, ate: propria ? c.folga : c.agora });
  u.acesso = acesso;
  u.segredo = Object.assign({}, u.segredo, { k: k, antigas: antigas.slice(-5) });
  guardarAcesso_(c, u);
}
/* Usuário criado em um aparelho que ainda não estava ligado: a chave chega quando a pessoa entra */
function primeiraChave_(c, op) {
  const u = c.usuarios.porId[op.alvo];
  if (!u) throw new Error('Essa pessoa não está mais na aba Funcionários.');
  if (!u.acesso || prova_(op.k) !== u.acesso.prova) throw new Error('A senha de ' + u.nome + ' mudou. Entre de novo neste aparelho.');
  if (u.segredo.k === op.k) return;
  u.segredo = Object.assign({}, u.segredo, { k: String(op.k) });
  guardarAcesso_(c, u);
}
function guardarAcesso_(c, u) {
  if (!u.linha) return;
  mudar_(c.usuarios.t, u.linha, '_acesso', JSON.stringify(u.acesso));
  mudar_(c.usuarios.t, u.linha, '_segredo', JSON.stringify(u.segredo));
}
const HEX = /^[0-9a-f]{64}$/;
function conferirChave_(acesso, k) {
  if (!acesso || !HEX.test(k) || prova_(k) !== acesso.prova) throw new Error('A senha chegou incompleta. Tente de novo.');
}
function acesso_(a) {
  if (!a) return null;
  const certo = function (x) { return !!x && HEX.test(x.prova) && /^[0-9a-z]{8,60}$/.test(x.sal); };
  if (!certo(a) || !(a.voltas >= 0 && a.voltas <= 5e6)) throw new Error('A senha chegou incompleta. Tente de novo.');
  const r = /** @type {any} */ ({ sal: a.sal, voltas: Math.round(a.voltas), prova: a.prova });
  if (a.trocar) r.trocar = true;
  if (certo(a.rec)) r.rec = { sal: a.rec.sal, prova: a.rec.prova };
  return r;
}
function usuarioPublico_(u) {
  return { id: u.id, nome: u.nome, funcao: u.funcao, telefone: u.telefone, admissao: u.admissao, login: u.login, perfil: u.perfil, ativo: u.ativo, sangria: u.sangria, horarios: u.horarios, dias: u.dias, acesso: u.acesso, temChave: !!u.segredo.k };
}
function perfil_(v) { const s = texto_(v, 20); return /^adm/i.test(s) ? ACESSO.ADMIN : /^sem/i.test(s) ? ACESSO.SEM : ACESSO.USUARIO; }
function login_(v) { return texto_(v, 60).toLowerCase().normalize('NFD').replace(/[^0-9a-z._-]/g, '').slice(0, 30); }
function loginLivre_(lista, nome) {
  const base = login_(nome.split(' ')[0]) || 'usuario', tem = function (l) { return lista.some(function (u) { return u.login === l; }); };
  let r = base;
  for (let n = 2; tem(r); n++) r = base + n;
  return r;
}

/* Quase tudo pode ser mudado à mão, menos o horário, que o aplicativo escreve. Linha nova só com o nome também vale: a
   pessoa aparece no aplicativo, e um administrador gera o código do primeiro acesso. */
function lerUsuarios_(c) {
  const t = tabela_(c.ss, 'usuarios');
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const nome = texto_(v('nome'), 60);
    if (!nome) return;
    const linha = k + 2, u = { id: texto_(v('_id'), 60), nome: nome, funcao: texto_(v('funcao'), 40), telefone: texto_(v('telefone'), 30), admissao: data_(v('admissao'), c.fuso), login: login_(v('login')), perfil: perfil_(v('perfil')),
      ativo: sim_(v('ativo'), true), sangria: sim_(v('sangria'), false), horarios: COMUM.lerHorarios(json_(v('_horarios'))), dias: COMUM.juntarDias({}, json_(v('_dias')), ''), acesso: json_(v('_acesso')), segredo: json_(v('_segredo')) || {}, linha: linha };
    if (u.perfil === ACESSO.ADMIN) u.sangria = false;
    if (!u.id || r.porId[u.id]) { // linha nova, ou copiada de outra: não herda a senha
      u.id = 'u-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      u.acesso = null;
      u.segredo = {};
      mudar_(t, linha, '_id', u.id);
      guardarAcesso_({ usuarios: r }, u);
    }
    if (u.login ? r.lista.some(function (o) { return o.login === u.login; }) : u.perfil !== ACESSO.SEM) u.login = loginLivre_(r.lista, u.login || nome);
    if (texto_(v('login'), 60) !== u.login) mudar_(t, linha, 'login', u.login);
    if (texto_(v('perfil'), 20) !== u.perfil) mudar_(t, linha, 'perfil', u.perfil);
    if (!texto_(v('ativo'), 10)) mudar_(t, linha, 'ativo', 'Sim');
    if (texto_(v('sangria'), 10) !== fazSangria_(u)) mudar_(t, linha, 'sangria', fazSangria_(u));
    const horario = COMUM.textoHorarios(u.horarios);
    if (texto_(v('horario'), 5000) !== horario) mudar_(t, linha, 'horario', horario);
    if (ACESSO.entra(u) === !!u.segredo.ate) { // desligado ou religado à mão
      if (ACESSO.entra(u)) delete u.segredo.ate; else u.segredo.ate = c.agora;
      guardarAcesso_({ usuarios: r }, u);
    }
    r.lista.push(u);
    r.porId[u.id] = u;
  });
  return r;
}

/* ======================= mudanças feitas à mão ======================= */

/* A aba oculta Conferência guarda como cada cadastro estava na última sincronização. O que aparecer
   diferente foi mudado direto na planilha, e entra em Alterações com o nome "Planilha". */
const CONFERIDAS = {
  produtos: { um: 'Produto', varios: 'produtos', campos: ACESSO.CAMPOS.produto, criou: 'Criou', mostra: ['Preço', 'Custo', 'Unidade'], nome: function (f) { return f[0]; } },
  financeiro: { um: 'Conta', varios: 'contas', campos: ACESSO.CAMPOS.conta, criou: 'Lançou', mostra: ['Valor', 'Vencimento', 'Categoria', 'Situação'], nome: function (f) { return f[1] || f[2] || f[0]; } },
  clientes: { um: 'Cliente', varios: 'clientes', campos: ACESSO.CAMPOS.cliente, criou: 'Criou', mostra: ['Telefone', 'Limite de fiado'], nome: function (f) { return f[0]; } },
  usuarios: { um: 'Funcionário', varios: 'funcionários', campos: ACESSO.CAMPOS.usuario, criou: 'Criou', mostra: ['Função', 'Usuário', 'Acesso'], nome: function (f) { return f[0]; } },
};
function fotos_(c) {
  const r = {};
  Object.keys(CONFERIDAS).forEach(function (k) { c[k].lista.forEach(function (x) { r[k + ':' + x.id] = JSON.stringify(ACESSO.foto(CONFERIDAS[k].campos, x)); }); });
  ['formas', 'categorias'].forEach(function (k) { r[k] = JSON.stringify(ACESSO.fotoLista(k, c[k].lista)); });
  r.config = JSON.stringify(ACESSO.foto(ACESSO.CAMPOS.config, c.config.valores));
  return r;
}
function lerVistos_(c) {
  const t = tabela_(c.ss, 'vistos'), r = { t: t, por: {} };
  t.linhas.forEach(function (l, k) { const id = texto_(l[t.pos._id], 90); if (id) r.por[id] = { linha: k + 2, texto: String(l[t.pos.visto]) }; });
  return r;
}
function aMao_(c, acao, tipo, alvo, sobre, mudou, nasceu) {
  c.mao.push({ nasceu: nasceu || '', doc: { id: 'r-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16), data: c.agora, quem: '', nome: 'Planilha', acao: acao, tipo: tipo, alvo: alvo, sobre: String(sobre).slice(0, 120),
    mudou: mudou.slice(0, 60), liberou: '', aparelho: 'Planilha' } });
}
function conferirMao_(c, caiu) {
  const agora = fotos_(c), por = c.vistos.por, pular = dentro_(caiu.tocados), nasceram = {}, sumiram = {};
  if (!Object.keys(por).length) return; // primeira sincronização: o que está aqui é o ponto de partida
  /* o que o pedido interrompido já tinha visto. Linha nova que não chegou a ganhar identificação é vista de novo, com outra */
  c.mao = caiu.mao.filter(function (x) { return !x.nasceu || x.nasceu in agora; });
  const juntar = function (m, k, x) { (m[k] = m[k] || []).push(x); };
  Object.keys(agora).forEach(function (id) {
    if (pular[id] || (por[id] && por[id].texto === agora[id])) return;
    const k = id.split(':')[0], conf = CONFERIDAS[k], alvo = id.slice(k.length + 1), novo = JSON.parse(agora[id]), antes = por[id] ? json_(por[id].texto) : null;
    if (!antes) { if (conf) juntar(nasceram, k, { alvo: alvo, foto: novo }); return; }
    const d = conf ? ACESSO.comparar(conf.campos, antes, novo) : k === 'config' ? ACESSO.comparar(ACESSO.CAMPOS.config, antes, novo) : ACESSO.compararListas(antes, novo);
    if (d.length) aMao_(c, 'Mudou', conf ? conf.um : 'Ajustes', alvo, conf ? conf.nome(antes) : k === 'config' ? '' : ABAS[k].nome, d);
  });
  Object.keys(por).forEach(function (id) {
    const k = id.split(':')[0], antes = json_(por[id].texto);
    if (CONFERIDAS[k] && antes && !(id in agora) && !pular[id]) juntar(sumiram, k, { alvo: id.slice(k.length + 1), foto: antes });
  });
  [[nasceram, ''], [sumiram, 'Excluiu']].forEach(function (par) {
    Object.keys(par[0]).forEach(function (k) {
      const conf = CONFERIDAS[k], lista = par[0][k], acao = par[1] || conf.criou;
      if (lista.length > 10) { aMao_(c, acao, conf.um, '', lista.length + ' ' + conf.varios, [['Entre eles', '', lista.slice(0, 5).map(function (x) { return conf.nome(x.foto); }).join(', ')]], par[1] ? '' : k + ':' + lista[0].alvo); return; } // lista colada de uma vez
      lista.forEach(function (x) {
        aMao_(c, acao, conf.um, x.alvo, conf.nome(x.foto), conf.campos.map(function (f, n) { return [f[1], '', x.foto[n]]; }).filter(function (m) { return m[2] && conf.mostra.indexOf(m[0]) >= 0; }), par[1] ? '' : k + ':' + x.alvo);
      });
    });
  });
}
/* Anota como tudo vai ficar depois desta sincronização */
function anotarVistos_(c) {
  const agora = fotos_(c), V = c.vistos, primeira = !Object.keys(V.por).length;
  c.fotosNovas = [];
  c.fotosFora = {};
  Object.keys(agora).forEach(function (id) {
    if (V.por[id] && V.por[id].texto === agora[id]) return;
    if (V.por[id]) mudar_(V.t, V.por[id].linha, 'visto', agora[id]); else c.fotosNovas.push({ _id: id, visto: agora[id] });
    if (!primeira) c.tocados.push(id);
  });
  Object.keys(V.por).forEach(function (id) { if (!(id in agora)) { c.fotosFora[id] = true; c.tocados.push(id); } });
}
function linhaRegistro_(c) {
  return function (x) {
    const r = x.doc;
    return { quando: Utilities.parseDate(r.data, c.fuso, "yyyy-MM-dd'T'HH:mm:ss"), nome: r.nome, acao: r.acao, tipo: r.tipo, sobre: r.sobre, mudou: ACESSO.frase(r.mudou).slice(0, 5000), liberou: r.liberou, aparelho: r.aparelho,
      _id: r.id, _seq: x.seq, _data: r.data, _json: JSON.stringify(r) };
  };
}

/* ======================= leitura das abas editáveis ======================= */

/* Lê os produtos e completa o que a pessoa deixou em branco. Quem cola só nome e preço
   ganha código, unidade e identificação na primeira sincronização. */
function lerProdutos_(c) {
  const t = tabela_(c.ss, 'produtos');
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [], fuso: c.fuso };
  const semCodigo = [];
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const nome = texto_(v('nome'), 120);
    if (!nome) return;
    const linha = k + 2;
    const p = {
      id: texto_(v('_id'), 60), codigo: texto_(v('codigo'), 30), nome: nome, descricao: texto_(v('descricao'), 500), categoria: texto_(v('categoria'), 60),
      tipo: tipoProduto_(v('tipo')), unidade: unidade_(v('unidade')), preco: arred_(numero_(v('preco')) || 0, 2), custo: nulo_(numero_(v('custo')), 4),
      margemMinima: nulo_(porcento_(t, linha, 'margemMinima', 1), 2), minimo: arred_(numero_(v('minimo')) || 0, 3), perguntar: sim_(v('perguntar'), false),
      barras: texto_(v('barras'), 40), ativo: sim_(v('ativo'), true),
      promoPreco: promo_(v('promoPreco')), promoDe: data_(v('promoDe'), c.fuso), promoAte: data_(v('promoAte'), c.fuso), validade: validade_(v('validade')), receita: COMUM.textoReceita(String(v('_receita') || '')),
      contado: texto_(v('_contado'), 19), linha: linha,
    };
    const digitado = numero_(v('estoque')), gravado = numero_(v('_estoque'));
    /* saldo digitado pela primeira vez liga o controle; antes disso, em branco quer dizer "não controla" */
    p.controla = digitado != null && gravado == null ? true : sim_(v('controla'), false);
    p.estoque = arred_(digitado || 0, 3);
    if (!p.id || r.porId[p.id]) { // linha nova, ou copiada de outra com a identificação junto
      p.id = 'p-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      mudar_(t, linha, '_id', p.id);
    }
    if (texto_(v('unidade'), 12) !== p.unidade) mudar_(t, linha, 'unidade', p.unidade);
    if (texto_(v('tipo'), 30) !== p.tipo) mudar_(t, linha, 'tipo', p.tipo);
    if (!texto_(v('ativo'), 10)) mudar_(t, linha, 'ativo', 'Sim');
    if (!texto_(v('perguntar'), 10)) mudar_(t, linha, 'perguntar', 'Não');
    if (!texto_(v('controla'), 10) || sim_(v('controla'), false) !== p.controla) mudar_(t, linha, 'controla', p.controla ? 'Sim' : 'Não');
    const m = margem_(p.preco, p.custo), mAtual = numero_(v('margem'));
    if (m === '' ? mAtual != null : mAtual == null || Math.abs(m - mAtual) > 0.01) mudar_(t, linha, 'margem', m);
    if (p.controla && (gravado == null ? p.estoque !== 0 : Math.abs(p.estoque - gravado) > 0.0005)) {
      /* alguém mudou o saldo direto na planilha: vale como contagem, e fica registrado */
      c.movimentos.push({ doc: {
        id: 'm-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16), data: c.agora, tipo: gravado == null ? 'Saldo inicial' : 'Ajuste na planilha', p: p.id, codigo: p.codigo,
        nome: p.nome, un: p.unidade, insumo: p.tipo === 'Insumo', qtd: arred_(p.estoque - (gravado || 0), 3), custo: p.custo, saldo: p.estoque,
        fornecedor: '', motivo: 'Saldo digitado na aba Produtos', operador: '', aparelho: 'Planilha', lote: '',
      } });
      if (gravado != null) c.registros.push({ doc: { id: 'r-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16), data: c.agora, quem: '', nome: 'Planilha', acao: 'Acertou o saldo', tipo: 'Estoque', alvo: p.id, sobre: p.nome,
        mudou: [['Estoque', numeroBR_(gravado) + ' ' + p.unidade, numeroBR_(p.estoque) + ' ' + p.unidade]], liberou: '', aparelho: 'Planilha' } });
      p.contado = c.agora;
      mudar_(t, linha, '_contado', c.agora);
      mudar_(t, linha, '_estoque', p.estoque);
    }
    if (!p.codigo) semCodigo.push(p);
    r.lista.push(p);
    r.porId[p.id] = p;
  });
  semCodigo.forEach(function (p) {
    p.codigo = proximoCodigo_(r.lista);
    mudar_(t, p.linha, 'codigo', p.codigo);
  });
  return r;
}
/* É a unidade que faz o caixa pedir o peso, então "Quilo" e "Kg." precisam valer como kg */
const UNIDADES = {
  kg: 'kg', kgs: 'kg', quilo: 'kg', quilos: 'kg', kilo: 'kg', kilos: 'kg', quilograma: 'kg', g: 'g', gr: 'g', grama: 'g', gramas: 'g', l: 'L', lt: 'L', litro: 'L', litros: 'L', ml: 'ml',
  un: 'un', und: 'un', uni: 'un', unid: 'un', unidade: 'un', unidades: 'un', dz: 'dz', duzia: 'dz', 'dúzia': 'dz', pct: 'pct', pacote: 'pct', cx: 'cx', caixa: 'cx', fatia: 'fatia', fatias: 'fatia',
};
function unidade_(v) {
  const s = texto_(v, 12);
  const certa = UNIDADES[s.toLowerCase().replace(/\.$/, '')];
  return typeof certa === 'string' ? certa : s || 'un';
}
/**
 * "40" digitado fica 40, mas "40%" o Google guarda como 0,4. O formato da célula diz qual dos dois foi;
 * abaixo do piso, um valor tão pequeno não faria sentido. Volta escrito por extenso, para a pessoa ver.
 * @param {Tabela} t
 * @param {number} linha
 * @param {string} id
 * @param {number} piso
 */
function porcento_(t, linha, id, piso) {
  const n = numero_(t.linhas[linha - 2][t.pos[id]]);
  if (n == null || !(n > 0 && n <= 1)) return n;
  const formato = t.sh.getRange(linha, t.pos[id] + 1).getNumberFormat().replace(/"[^"]*"|\\./g, '');
  if (n >= piso && formato.indexOf('%') < 0) return n;
  const certo = arred_(n * 100, 2);
  mudar_(t, linha, id, certo);
  return certo;
}
function tipoProduto_(v) {
  const s = texto_(v, 30).toLowerCase();
  if (s.indexOf('prod') === 0 || s.indexOf('própria') >= 0 || s.indexOf('propria') >= 0) return 'Produção própria';
  return s.indexOf('ins') === 0 ? 'Insumo' : 'Revenda';
}
function proximoCodigo_(lista) {
  let maior = 0;
  lista.forEach(function (p) { if (/^\d{1,5}$/.test(p.codigo)) maior = Math.max(maior, Number(p.codigo)); });
  return String(maior + 1);
}
function produtoPublico_(p) {
  return {
    id: p.id, codigo: p.codigo, nome: p.nome, descricao: p.descricao, categoria: p.categoria, tipo: p.tipo, unidade: p.unidade, preco: p.preco, custo: p.custo,
    margemMinima: p.margemMinima, controla: p.controla, estoque: p.estoque, minimo: p.minimo, perguntar: !!p.perguntar, barras: p.barras, ativo: p.ativo, contado: p.contado || '',
    promoPreco: p.promoPreco, promoDe: p.promoDe, promoAte: p.promoAte, validade: p.validade, receita: p.receita,
  };
}

/* Linha nova só com o nome já vale: o limite em branco usa o geral */
function lerClientes_(c) {
  const t = tabela_(c.ss, 'clientes'), r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; }, nome = texto_(v('nome'), 60);
    if (!nome) return;
    const p = { id: texto_(v('_id'), 60), nome: nome, telefone: texto_(v('telefone'), 30), limite: limite_(v('limite')), obs: texto_(v('obs'), 300), linha: k + 2 };
    if (!p.id || r.porId[p.id]) { // linha nova, ou copiada de outra com a identificação junto
      p.id = 'k-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      mudar_(t, p.linha, '_id', p.id);
    }
    r.lista.push(p);
    r.porId[p.id] = p;
  });
  return r;
}

/* Despesa digitada direto na planilha: basta o valor. Número negativo vira saída. */
function lerFinanceiro_(c) {
  const t = tabela_(c.ss, 'financeiro');
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
  const tipos = Object.create(null);
  c.categorias.lista.forEach(function (g) { tipos[g.nome.toLowerCase()] = g.tipo; });
  const hoje = c.agora.slice(0, 10);
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const bruto = numero_(v('valor'));
    if (!bruto) return;
    const linha = k + 2;
    const x = {
      id: texto_(v('_id'), 60), categoria: texto_(v('categoria'), 60), descricao: texto_(v('descricao'), 200), valor: arred_(Math.abs(bruto), 2),
      forma: texto_(v('forma'), 40), obs: texto_(v('obs'), 300), origem: texto_(v('_origem'), 80), caixa: texto_(v('_caixa'), 60), hora: texto_(v('_hora'), 19), linha: linha,
    };
    const tipo = texto_(v('tipo'), 10).toLowerCase();
    x.tipo = tipo.indexOf('ent') === 0 || tipo.indexOf('rec') === 0 ? 'Entrada' : tipo ? 'Saída' : bruto < 0 ? 'Saída' : tipos[x.categoria.toLowerCase()] || 'Saída';
    const pagoEm = data_(v('pagoEm'), c.fuso), venc = data_(v('vencimento'), c.fuso);
    x.pago = !/^(pend|a pagar|a receber|aberto|n)/i.test(texto_(v('situacao'), 20));
    x.vencimento = venc || pagoEm || hoje;
    x.pagoEm = x.pago ? pagoEm || (x.vencimento < hoje ? x.vencimento : hoje) : '';
    if (!x.id || r.porId[x.id]) {
      x.id = 'f-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      mudar_(t, linha, '_id', x.id);
    }
    if (texto_(v('tipo'), 10) !== x.tipo) mudar_(t, linha, 'tipo', x.tipo);
    if (!texto_(v('situacao'), 20)) mudar_(t, linha, 'situacao', x.pago ? 'Pago' : 'Pendente');
    if (!venc) mudar_(t, linha, 'vencimento', paraData_(x.vencimento, c.fuso));
    if (x.pago && !pagoEm) mudar_(t, linha, 'pagoEm', paraData_(x.pagoEm, c.fuso));
    if (bruto < 0) mudar_(t, linha, 'valor', x.valor);
    r.lista.push(x);
    r.porId[x.id] = x;
  });
  return r;
}

function lerCaixas_(c) {
  const t = tabela_(c.ss, 'caixas');
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
  t.linhas.forEach(function (l, k) {
    try {
      const x = { id: texto_(l[t.pos._id], 60), doc: JSON.parse(l[t.pos._json]), linha: k + 2 };
      if (x.id) { r.lista.push(x); r.porId[x.id] = x; }
    } catch (x) { /* linha mexida à mão */ }
  });
  return r;
}

function lerLista_(ss, chave) {
  const t = tabela_(ss, chave);
  const lista = [];
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const nome = texto_(v('nome'), 60);
    if (!nome) return;
    if (chave === 'formas') lista.push({ nome: nome, tipo: texto_(v('tipo'), 20) || 'Outro', taxa: porcento_(t, k + 2, 'taxa', 0.1) || 0, prazo: Math.max(0, Math.round(numero_(v('prazo')) || 0)), ativa: sim_(v('ativa'), true) });
    else lista.push({ nome: nome, tipo: /^ent/i.test(texto_(v('tipo'), 10)) ? 'Entrada' : 'Saída', resultado: sim_(v('resultado'), true) });
  });
  return { t: t, lista: lista };
}

function lerConfig_(c) {
  const t = tabela_(c.ss, 'config');
  const r = { t: t, valores: {}, linhas: {} };
  const porTitulo = Object.create(null);
  ABAS.config.inicial.forEach(function (l) { porTitulo[l[0]] = l[2]; });
  t.linhas.forEach(function (l, k) {
    const chave = texto_(l[t.pos._chave], 40) || porTitulo[texto_(l[t.pos.item], 200)];
    if (!chave) return;
    const bruto = l[t.pos.valor];
    r.linhas[chave] = k + 2;
    r.valores[chave] = chave === 'margemMinima' ? porcento_(t, k + 2, 'valor', 1) || 0 : CONFIG_NUMERO[chave] ? numero_(bruto) || 0 : EM_BRANCO[chave] ? limiteGeral_(bruto) : chave === 'saldoData' ? data_(bruto, c.fuso) : chave === 'logo' ? logo_(bruto, false) : texto_(bruto, 300);
  });
  /* linha de configuração apagada volta com o valor padrão */
  const faltam = ABAS.config.inicial.filter(function (l) { return !(l[2] in r.linhas); });
  if (faltam.length) {
    acrescentar_(t, faltam.map(function (l) { return { item: l[0], valor: l[1], _chave: l[2] }; }));
    return lerConfig_(c);
  }
  return r;
}

/* ======================= gravação ======================= */

function gravar_(c, vendas, movs, notas) {
  const dh = dataHora_(c.fuso);
  const linhaItem = function (v, i, sinal, dono, quando) {
    const custo = i.custo == null ? '' : arred_(sinal * i.custo * i.qtd, 4), total = sinal * i.valor;
    return { quando: dh(quando), numero: v.numero, codigo: i.codigo, nome: i.nome, categoria: i.cat, qtd: sinal * i.qtd, un: i.un, preco: i.preco, desc: arred_(sinal * (arred_(i.qtd * i.preco, 2) - i.valor), 2),
      total: total, custo: custo, lucro: custo === '' ? '' : arred_(total - custo, 2), situacao: situacao_(v), _venda: dono };
  };
  /* cada devolução tem o seu "dono"; a que já está na aba não entra de novo */
  const devolvidas = function (v, donos) {
    let r = [];
    (v.devolvidos || []).forEach(function (d, k) { if (donos.indexOf(v.id + '/' + (k + 1)) < 0) r = r.concat(d.itens.map(function (i) { return linhaItem(v, i, -1, v.id + '/' + (k + 1), d.data); })); });
    return r;
  };

  if (vendas.length) {
    acrescentar_(cabecalho_(c.ss, 'vendas'), vendas.map(function (x) { return linhaVenda_(x, dh); }));
    let itens = [];
    vendas.forEach(function (x) { itens = itens.concat(comoSaiu_(x.doc).map(function (i) { return linhaItem(x.doc, i, 1, x.doc.id, x.doc.data); }), devolvidas(x.doc, [])); });
    acrescentar_(cabecalho_(c.ss, 'itens'), itens);
  }
  if (c.alteradas.length) {
    const t = cabecalho_(c.ss, 'vendas'), ti = cabecalho_(c.ss, 'itens');
    let novos = [];
    const ids = coluna_(t, '_id'), donos = coluna_(ti, '_venda');
    c.alteradas.forEach(function (x) {
      const linha = ids.indexOf(x.doc.id) + 2;
      if (linha > 1) reescrever_(t, linha, linhaVenda_(x, dh));
      donos.forEach(function (d, k) { if (daVenda_(d) === x.doc.id) ti.sh.getRange(k + 2, ti.pos.situacao + 1).setValue(situacao_(x.doc)); });
      novos = novos.concat(devolvidas(x.doc, donos));
    });
    acrescentar_(ti, novos);
  }
  if (c.encomendas.length) {
    const t = cabecalho_(c.ss, 'encomendas'), ids = coluna_(t, '_id'), novas = [];
    c.encomendas.forEach(function (x) {
      const linha = ids.indexOf(x.doc.id) + 2;
      if (linha > 1) reescrever_(t, linha, linhaEncomenda_(x, dh)); else novas.push(linhaEncomenda_(x, dh));
    });
    acrescentar_(t, novas);
  }
  acrescentar_(cabecalho_(c.ss, 'movimentos'), movs.map(function (x) {
    const m = x.doc;
    return { quando: dh(m.data), tipo: m.tipo, codigo: m.codigo, nome: m.nome, qtd: m.qtd, un: m.un, custo: m.custo, valor: m.custo == null ? '' : arred_(m.qtd * m.custo, 2),
      saldo: m.saldo, vence: m.vence ? paraData_(m.vence, c.fuso) : '', fornecedor: m.fornecedor, motivo: m.motivo, operador: m.operador, aparelho: m.aparelho, _id: m.id, _seq: x.seq, _data: m.data, _json: JSON.stringify(m) };
  }));

  const P = c.produtos;
  acrescentar_(P.t, P.lista.filter(function (p) { return !p.linha; }).map(function (p) {
    return { codigo: p.codigo, nome: p.nome, descricao: p.descricao, categoria: p.categoria, tipo: p.tipo, unidade: p.unidade, preco: p.preco, custo: p.custo,
      margem: margem_(p.preco, p.custo), margemMinima: p.margemMinima, controla: p.controla ? 'Sim' : 'Não', estoque: p.controla ? p.estoque : '', minimo: p.minimo, perguntar: p.perguntar ? 'Sim' : 'Não', barras: p.barras,
      promoPreco: p.promoPreco, promoDe: paraData_(p.promoDe, c.fuso), promoAte: paraData_(p.promoAte, c.fuso), validade: p.validade,
      ativo: p.ativo ? 'Sim' : 'Não', _id: p.id, _estoque: p.controla ? p.estoque : '', _contado: p.contado || '', _receita: p.receita };
  }));
  gravarMudancas_(P.t);

  const F = c.financeiro;
  const linhaF = function (l) { return linhaConta_(l, c.fuso); };
  F.lista.filter(function (l) { return l.linha && l.mudou; }).forEach(function (l) {
    const o = linhaF(l);
    Object.keys(o).forEach(function (id) { mudar_(F.t, l.linha, id, o[id]); });
  });
  acrescentar_(F.t, F.lista.filter(function (l) { return !l.linha; }).map(linhaF));
  gravarMudancas_(F.t);
  F.lista.forEach(function (l) { delete l.mudou; });

  const X = c.caixas;
  const linhaX = function (x) { return linhaCaixa_(x.doc, dh); };
  X.lista.filter(function (x) { return x.linha && x.mudou; }).forEach(function (x) {
    const o = linhaX(x);
    Object.keys(o).forEach(function (id) { mudar_(X.t, x.linha, id, o[id]); });
  });
  acrescentar_(X.t, X.lista.filter(function (x) { return !x.linha; }).map(linhaX));
  gravarMudancas_(X.t);

  gravarMudancas_(c.config.t);
  [[c.formas, function (f) { return { nome: f.nome, tipo: f.tipo, taxa: f.taxa, prazo: f.prazo, ativa: f.ativa ? 'Sim' : 'Não' }; }],
    [c.categorias, function (g) { return { nome: g.nome, tipo: g.tipo, resultado: g.resultado ? 'Sim' : 'Não' }; }]].forEach(function (par) {
    const tab = par[0];
    const t = /** @type {Tabela} */ (tab.t), n = tab.lista.length;
    if (!tab.trocada) { gravarMudancas_(t); return; }
    const sobra = t.sh.getLastRow() - 1 - n;
    acrescentar_(t, tab.lista.map(par[1]), 2);
    if ('taxa' in t.pos) t.sh.getRange(2, t.pos.taxa + 1, n, 1).setNumberFormat(FORMATOS.pct2);
    if (sobra > 0) t.sh.getRange(n + 2, 1, sobra, t.largura).clearContent();
  });

  const K = c.clientes;
  acrescentar_(K.t, K.lista.filter(function (p) { return !p.linha; }).map(function (p) { return { nome: p.nome, telefone: p.telefone, limite: p.limite, obs: p.obs, _id: p.id }; }));
  gravarMudancas_(K.t);

  const U = c.usuarios;
  acrescentar_(U.t, U.lista.filter(function (u) { return !u.linha; }).map(function (u) {
    return Object.assign({ nome: u.nome, funcao: u.funcao, telefone: u.telefone, admissao: paraData_(u.admissao, c.fuso), login: u.login, perfil: u.perfil, sangria: fazSangria_(u), ativo: u.ativo ? 'Sim' : 'Não', _id: u.id, _acesso: JSON.stringify(u.acesso), _segredo: JSON.stringify(u.segredo) }, linhaEscala_(c, u));
  }));
  gravarMudancas_(U.t);

  [P, F, K].forEach(function (tab) {
    if (!tab.excluidas.length) return;
    const t = /** @type {Tabela} */ (tab.t);
    t.ultima = t.sh.getLastRow();
    apagar_(t, linhasOnde_(coluna_(t, '_id'), function (id) { return tab.excluidas.indexOf(id) >= 0; }));
  });

  const V = c.vistos.t;
  acrescentar_(V, c.fotosNovas);
  gravarMudancas_(V);
  if (Object.keys(c.fotosFora).length) {
    V.ultima = V.sh.getLastRow();
    apagar_(V, linhasOnde_(coluna_(V, '_id'), function (id) { return !!c.fotosFora[id]; }));
  }
  if (notas.length) acrescentar_(cabecalho_(c.ss, 'alteracoes'), notas.map(linhaRegistro_(c)));
}

function linhaVenda_(x, dh) {
  const v = x.doc, base = v.total - (v.semCusto || 0);
  const pg = v.pagamentos || [];
  return {
    numero: v.numero, quando: dh(v.data), itens: itensPorExtenso_(v.itens),
    subtotal: v.subtotal, desconto: v.desconto, total: v.total, custo: arred_(v.custo, 2), lucro: arred_(base - v.custo, 2), margem: base > 0 ? arred_(((base - v.custo) / base) * 100, 2) : '',
    pagamento: pg.length === 1 ? pg[0].forma : pg.map(function (p) { return p.forma + ' ' + numeroBR_(p.valor, 2); }).join(' + '), cliente: v.cliente, operador: v.operador,
    aparelho: v.aparelho, situacao: situacao_(v),
    obs: observacao_(v),
    _id: v.id, _seq: x.seq, _data: v.data, _json: JSON.stringify(v),
  };
}
function itensPorExtenso_(itens) { return itens.map(function (i) { return numeroBR_(i.qtd) + (i.un === 'un' ? '' : ' ' + i.un) + ' ' + i.nome; }).join('; ').slice(0, 1000); }
function situacao_(v) { return v.situacao === 'cancelada' ? 'Cancelada' : 'Concluída'; }
function observacao_(v) {
  const quando = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7) + ' ' + d.slice(11, 16); }, x = v.cancelada, r = [];
  if (x) r.push('Cancelada em ' + quando(x.data) + (x.motivo ? ': ' + x.motivo : ''));
  if (v.liberada) r.push('Desconto abaixo da margem' + (v.liberadaPor ? ', liberado por ' + v.liberadaPor : ''));
  if (v.acimaDoLimite) r.push('Fiado acima do limite' + (v.liberadaPor ? ', liberado por ' + v.liberadaPor : ''));
  (v.devolvidos || []).forEach(function (d) { r.push('Devolução em ' + quando(d.data) + ': ' + itensPorExtenso_(d.itens) + ', R$ ' + numeroBR_(d.valor, 2)); });
  return r.join('. ').slice(0, 1000);
}
function linhaConta_(l, fuso) {
  return { vencimento: paraData_(l.vencimento, fuso), tipo: l.tipo, categoria: l.categoria, descricao: l.descricao, valor: l.valor, situacao: l.pago ? 'Pago' : 'Pendente',
    pagoEm: l.pagoEm ? paraData_(l.pagoEm, fuso) : '', forma: l.forma, obs: l.obs, _id: l.id, _origem: l.origem, _caixa: l.caixa, _hora: l.hora || '' };
}
function linhaCaixa_(d, dh) {
  const fechou = !!d.fechamento, r = d.resumo || {}, conta = function (v) { return fechou ? v : ''; };
  return { abertura: dh(d.abertura), operador: d.operador, aparelho: d.aparelho, fundo: d.fundo, vendas: conta(r.dinheiro || 0), entradas: conta(arred_((r.suprimentos || 0) + (r.recebidos || 0), 2)), saidas: conta(arred_((r.sangrias || 0) + (r.pagos || 0), 2)),
    esperado: conta(d.esperado), contado: conta(d.contado), diferenca: conta(d.diferenca), fechamento: fechou ? dh(d.fechamento) : '', fechou: d.fechou || '', ficou: fechou ? COMUM.naGaveta(d) : '',
    obs: d.obs, _id: d.id, _json: JSON.stringify(d) };
}
function linhaEncomenda_(x, dh) {
  const e = x.doc, f = e.fim;
  return { numero: e.numero, entrega: dh(e.entrega), cliente: e.cliente, telefone: e.telefone, itens: itensPorExtenso_(e.itens), total: e.total, sinal: e.sinal ? e.sinal.valor : '',
    situacao: e.situacao.charAt(0).toUpperCase() + e.situacao.slice(1), obs: e.obs, operador: e.operador, aparelho: e.aparelho, criada: dh(e.criada), fim: f && f.data ? dh(f.data) : '',
    _id: e.id, _seq: x.seq, _data: e.entrega, _json: JSON.stringify(e) };
}

/**
 * Cada aparelho ganha uma letra, para o número da venda não se repetir: A-0042, B-0007.
 * @param {GoogleAppsScript.Properties.Properties} props
 * @param {string} gravados
 * @param {{ id: string, nome: string }} ap
 * @param {string} agora
 */
function registrarAparelho_(props, gravados, ap, agora) {
  let lista;
  try { lista = JSON.parse(gravados || '[]'); } catch (x) { lista = []; }
  if (ap && ap.id) {
    let a = lista.filter(function (x) { return x.id === ap.id; })[0];
    if (!a) {
      const n = lista.reduce(function (m, x) { return Math.max(m, x.n); }, -1) + 1;
      a = { id: texto_(ap.id, 40), n: n, letra: (n >= 26 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + (n % 26)) };
      lista.push(a);
    }
    const nome = texto_(ap.nome, 40);
    if (a.nome !== nome || String(a.visto).slice(0, 15) !== agora.slice(0, 15)) { // a cada 10 minutos basta
      a.nome = nome;
      a.visto = agora;
      if (lista.length > 40) lista = lista.slice(-40); // tudo em uma propriedade, de até 9 KB
      props.setProperty('aparelhos', JSON.stringify(lista));
    }
  }
  return lista;
}

/* ======================= miudezas ======================= */

function chave_() {
  return CHAVE !== SEM_CHAVE ? CHAVE : PropertiesService.getScriptProperties().getProperty('chave') || Utilities.getUuid();
}
/** @param {string} id */
function planilha_(id) {
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw erro_('abas', 'Falta instalar: no Apps Script, escolha a função "instalar" e clique em Executar.');
  return ss;
}
function erro_(codigo, mensagem) {
  const e = new Error(mensagem);
  /** @type {any} */ (e).codigo = codigo;
  return e;
}
/* Contas de senha.js que a planilha também precisa fazer */
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function hmac_(chave, texto) { return hex_(Utilities.computeHmacSha256Signature(String(texto), String(chave), Utilities.Charset.UTF_8)); }
function prova_(k) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(k), Utilities.Charset.UTF_8)); }
/** Código sorteado, sem as letras que se confundem no papel. */
function codigo_(n) {
  const letras = '23456789abcdefghjkmnpqrstuvwxyz';
  let r = '';
  while (r.length < n) {
    prova_(Utilities.getUuid() + Utilities.getUuid()).match(/../g).forEach(function (h) { const b = parseInt(h, 16); if (b < 248 && r.length < n) r += letras.charAt(b % 31); });
  }
  return r;
}
function instante_(v) {
  const m = typeof v === 'string' ? /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.exec(v) : null;
  return !!m && data_(m[1]) === m[1];
}
function json_(v) {
  try { return v ? JSON.parse(v) : null; } catch (x) { return null; }
}
function texto_(v, max) {
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max || 300);
}
/* Texto que começa com "=" viraria fórmula ao ser gravado. Vale para tudo que vai para a aba. */
function seguro_(v) { return typeof v === 'string' && /^[=+]/.test(v) ? ' ' + v : v; }
function numero_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v == null || ehData_(v) || typeof v === 'boolean') return null;
  let s = String(v).replace(/[^\d.,\-]/g, '');
  if (!/\d/.test(s)) return null;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
}
function numeroBR_(v, casas) {
  return (casas ? Number(v).toFixed(casas) : String(arred_(v, 3))).replace('.', ',');
}
function arred_(x, casas) {
  const f = Math.pow(10, casas), v = Number(x) || 0;
  const r = Math.round(Number((Math.abs(v) * f).toPrecision(14))) / f;
  return v < 0 && r ? -r : r;
}
function nulo_(v, casas) { return v == null ? null : arred_(v, casas); }
function margem_(preco, custo) { return preco > 0 && custo != null ? arred_(((preco - custo) / preco) * 100, 2) : ''; }
function sim_(v, padrao) {
  if (typeof v === 'boolean') return v;
  const s = texto_(v, 20).toLowerCase();
  return s ? !/^(n|f|0)/.test(s) : padrao;
}
/* Data digitada como data, como "28/12/2026" ou como "2026-12-28". Dia que o mês não tem, como 31 de novembro,
   vira o último do mês. Mês 13 não é data nenhuma. */
/** @param {any} v @param {string} [fuso] */
function data_(v, fuso) {
  if (ehData_(v)) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, fuso, 'yyyy-MM-dd');
  const s = texto_(v, 20);
  let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
  if (m) return dia_(m[1], m[2], m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d)(?!\d)/.exec(s);
  return m ? dia_(m[3].length === 2 ? '20' + m[3] : m[3], m[2], m[1]) : '';
}
function dia_(ano, mes, dia) {
  const m = Number(mes), d = Number(dia);
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  return ano + '-' + ('0' + m).slice(-2) + '-' + ('0' + Math.min(d, new Date(Date.UTC(Number(ano), m, 0)).getUTCDate())).slice(-2);
}
/** @param {string} fuso @returns {(txt: string) => any} */
function dataHora_(fuso) { return function (txt) { return txt ? Utilities.parseDate(txt, fuso, "yyyy-MM-dd'T'HH:mm:ss") : ''; }; }
function paraData_(txt, fuso) {
  return txt ? Utilities.parseDate(txt + 'T12:00:00', fuso, "yyyy-MM-dd'T'HH:mm:ss") : '';
}
