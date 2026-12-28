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
 * O que pode ser editado à mão: Produtos, Financeiro, Formas de pagamento, Categorias,
 * Configurações e, em Usuários, o nome, o perfil e se está ativo. As abas Vendas, Itens
 * vendidos, Movimentos, Caixa e Alterações são o registro do aplicativo: consulte e filtre
 * à vontade, mas não edite. O que for mudado à mão também entra em Alterações.
 */

const SEM_CHAVE = 'TROQUE-ESTA-CHAVE';
const CHAVE = 'TROQUE-ESTA-CHAVE';
const APLICATIVO = 'https://baltha.com.br/padaria/';
const FUSO = 'America/Sao_Paulo';
const VERSAO = 2;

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

/** Mostra o endereço e a chave, para conectar outro aparelho sem o primeiro por perto. */
function mostrarConexao() {
  /* o endereço que os aparelhos usam: o que o Google informa ao script nem sempre é o publicado */
  const url = PropertiesService.getScriptProperties().getProperty('endereco');
  SpreadsheetApp.getUi().alert('Conexão com o aplicativo', 'No outro aparelho, abra ' + APLICATIVO + '\ne, em Ajustes > Planilha, use:\n\nEndereço:\n'
    + (url || 'nenhum aparelho se ligou ainda. Copie em Extensões > Apps Script, no botão Implantar > Gerenciar implantações. Ele termina em /exec.')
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
    if (!adms.length) { ui.alert(titulo, 'Não há administrador ativo. Na aba Usuários, na linha de quem vai administrar, mude Perfil para Administrador e Ativo para Sim. Depois volte aqui.', ui.ButtonSet.OK); return; }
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
    aMao_(c, 'Deu código novo', 'Usuário', u.id, u.nome, []);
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
    r = { ok: false, erro: x.codigo || 'falha', mensagem: String((x && x.message) || x), versao: VERSAO };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

/* ======================= abas e colunas ======================= */

/* Colunas com "_" na frente são do sistema e ficam ocultas. O script acha cada coluna
   pelo título, então elas podem ser movidas de lugar e novas podem ser acrescentadas. */
const SIM_NAO = ['Sim', 'Não'], ADMINISTRADOR = 'Administrador', USUARIO = 'Usuário';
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
      col_('ativo', 'Ativo', 70, 'texto', { lista: SIM_NAO }),
      col_('_id', '_id', 60, 'texto'), col_('_estoque', '_estoque', 60, 'qtd'), col_('_contado', '_contado', 60, 'texto'),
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
      col_('_id', '_id', 60, 'texto'), col_('_origem', '_origem', 60, 'texto'), col_('_caixa', '_caixa', 60, 'texto'),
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
  movimentos: {
    nome: 'Movimentos', cor: '#3b2317', registro: true,
    colunas: [
      col_('quando', 'Data', 130, 'dataHora'), col_('tipo', 'Tipo', 130, 'texto'), col_('codigo', 'Código', 70, 'texto'), col_('nome', 'Produto', 230, 'texto'),
      col_('qtd', 'Quantidade', 100, 'qtd'), col_('un', 'Unidade', 80, 'texto'), col_('custo', 'Custo unitário', 110, 'custo'), col_('valor', 'Valor', 90, 'dinheiro'),
      col_('saldo', 'Saldo', 90, 'qtd'), col_('fornecedor', 'Fornecedor', 160, 'texto'), col_('motivo', 'Motivo', 180, 'texto'),
      col_('operador', 'Operador', 110, 'texto'), col_('aparelho', 'Aparelho', 110, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_seq', '_seq', 60, 'qtd'), col_('_data', '_data', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
    ],
  },
  caixas: {
    nome: 'Caixa', cor: '#3b2317', registro: true,
    colunas: [
      col_('abertura', 'Abertura', 130, 'dataHora'), col_('aparelho', 'Aparelho', 110, 'texto'), col_('operador', 'Operador', 110, 'texto'),
      col_('fundo', 'Fundo de troco', 110, 'dinheiro'), col_('sangrias', 'Sangrias', 90, 'dinheiro'), col_('suprimentos', 'Suprimentos', 100, 'dinheiro'),
      col_('esperado', 'Esperado na gaveta', 130, 'dinheiro'), col_('contado', 'Contado', 90, 'dinheiro'), col_('diferenca', 'Diferença', 90, 'dinheiro'),
      col_('fechamento', 'Fechamento', 130, 'dataHora'), col_('obs', 'Observação', 200, 'texto'),
      col_('_id', '_id', 60, 'texto'), col_('_json', '_json', 60, 'texto'),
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
      ['Equipamentos', 'Saída', 'Não'], ['Retirada dos sócios', 'Saída', 'Não'], ['Outras receitas', 'Entrada', 'Sim'], ['Fiado recebido', 'Entrada', 'Não'],
      ['Aporte dos sócios', 'Entrada', 'Não']],
  },
  config: {
    nome: 'Configurações', cor: '#c4620e',
    colunas: [col_('item', 'Item', 320, 'texto'), col_('valor', 'Valor', 340, 'texto', { corta: true }), col_('_chave', '_chave', 60, 'texto')],
    inicial: [['Nome da padaria', '', 'nome'], ['Endereço', '', 'endereco'], ['Telefone', '', 'telefone'], ['CNPJ', '', 'cnpj'],
      ['Mensagem no fim do cupom', 'Obrigado pela preferência!', 'rodape'], ['Margem mínima %', '30', 'margemMinima'],
      ['Tipo da chave Pix (CPF ou CNPJ, Celular, E-mail, Aleatória)', '', 'pixTipo'], ['Chave Pix', '', 'pixChave'], ['Nome de quem recebe o Pix', '', 'pixNome'],
      ['Cidade de quem recebe o Pix', '', 'pixCidade'], ['Saldo de partida do fluxo de caixa', '0', 'saldoInicial'], ['Data do saldo de partida', '', 'saldoData'],
      ['Logo (escolha a imagem pelo aplicativo; apague para tirar)', '', 'logo']],
  },
  usuarios: {
    nome: 'Usuários', cor: '#c4620e',
    colunas: [
      col_('nome', 'Nome', 200, 'texto'),
      col_('login', 'Usuário', 130, 'texto', { nota: 'O que a pessoa digita para entrar. Em branco, é criado a partir do nome.' }),
      col_('perfil', 'Perfil', 130, 'texto', { lista: [ADMINISTRADOR, USUARIO], nota: 'Administrador faz tudo. Usuário vende, recebe fiado, registra produção e perda e cuida do caixa do aparelho em que está.' }),
      col_('ativo', 'Ativo', 70, 'texto', { lista: SIM_NAO, nota: 'Mude para Não quando alguém sair da equipe. O que a pessoa fez continua registrado.' }),
      col_('_id', '_id', 60, 'texto'), col_('_acesso', '_acesso', 60, 'texto'), col_('_segredo', '_segredo', 60, 'texto'),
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
const EM_ORDEM = ['vendas', 'movimentos', 'alteracoes'];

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
  const onde = {};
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
    canceladas: c.alteradas.map(function (x) { return x.doc.id; }), tocados: c.tocados, mao: c.mao });
  const n = Math.ceil(nota.length / 8000); // cada propriedade guarda até 9 KB
  for (let k = 0; k < n; k++) props.setProperty('desfazer' + k, nota.slice(k * 8000, (k + 1) * 8000));
  props.setProperty('desfazer', String(n)); // por último: sem ele, os pedaços não valem
}

/**
 * Devolve o que o pedido interrompido tinha visto de mudança feita à mão ("mao") e os cadastros em que
 * ele ia mexer ("tocados"): sem isso, o que o aplicativo mudou pareceria digitado na planilha.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {GoogleAppsScript.Properties.Properties} props
 * @param {Object<string, string>} p
 * @returns {{ tocados: string[], mao: { doc: any, nasceu: string }[] }}
 */
function desfazer_(ss, props, p) {
  const n = Number(p.desfazer) || 0;
  if (!n) return { tocados: [], mao: [] };
  let texto = '';
  for (let k = 0; k < n; k++) texto += p['desfazer' + k] || '';
  const nota = JSON.parse(texto);
  const novo = function (s) { return Number(s) > nota.seq; };

  const v = cabecalho_(ss, 'vendas'), i = cabecalho_(ss, 'itens'), m = cabecalho_(ss, 'movimentos'), h = cabecalho_(ss, 'alteracoes'), t = cabecalho_(ss, 'produtos');
  const ids = coluna_(v, '_id'), seqs = coluna_(v, '_seq'), donos = coluna_(i, '_venda'), canceladas = dentro_(nota.canceladas), fora = {};
  ids.forEach(function (id, k) {
    if (!canceladas[id]) { if (novo(seqs[k])) fora[id] = k + 2; return; }
    const doc = JSON.parse(v.sh.getRange(k + 2, v.pos._json + 1).getValue());
    delete doc.cancelada;
    doc.situacao = 'ok';
    v.sh.getRange(k + 2, v.pos._json + 1).setValue(JSON.stringify(doc));
    v.sh.getRange(k + 2, v.pos.situacao + 1).setValue(situacao_(doc));
    v.sh.getRange(k + 2, v.pos.obs + 1).setValue(observacao_(doc));
  });
  donos.forEach(function (id, k) { if (canceladas[id]) i.sh.getRange(k + 2, i.pos.situacao + 1).setValue('Concluída'); });
  apagar_(i, linhasOnde_(donos, function (id) { return id in fora; }));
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
  const novos = dentro_(nota.novos);
  apagar_(t, linhasOnde_(pids, function (id) { return !!novos[id]; }));
  SpreadsheetApp.flush();
  props.deleteProperty('desfazer');
  return { tocados: nota.tocados || [], mao: nota.mao || [] };
}
function dentro_(lista) { const m = {}; lista.forEach(function (x) { m[x] = true; }); return m; }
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
    vendas: [], alteradas: [], movimentos: [], importadas: { vendas: [], movimentos: [] }, mao: [], registros: [], tocados: [], gravados: {}, achadas: Object.create(null),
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
  const caiu = desfazer_(ss, props, p);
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
  c.usuarios = lerUsuarios_(c);
  c.vistos = lerVistos_(c);
  conferirMao_(c, caiu);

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
      recusadas.push({ id: item.id, motivo: String((x && x.message) || x) });
    }
  });

  /* O que os outros aparelhos fizeram é lido antes de gravar o que veio agora */
  let cursor = Number(pedido.cursor) || 0;
  if (cursor > seqAntes) cursor = 0; // planilha trocada ou restaurada: o aparelho baixa tudo de novo
  const limite = Math.max(50, Math.min(2000, Number(pedido.limite) || 800));
  const antigas = cursor < seqAntes ? novidades_(c, cursor, texto_(pedido.desde, 10), limite) : { vendas: [], movimentos: [], alteracoes: [], mais: 0, cursor: seqAntes };

  /* Reserva a numeração antes de gravar: se algo falhar no meio, sobra um buraco, nunca uma repetição */
  let seq = seqAntes;
  const novas = c.vendas.concat(c.importadas.vendas), movs = c.movimentos.concat(c.importadas.movimentos), notas = c.mao.concat(c.registros);
  novas.concat(movs, c.alteradas, notas).forEach(function (x) { x.seq = ++seq; });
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
    vendas: antigas.vendas, movimentos: antigas.movimentos, alteracoes: antigas.alteracoes, cursor: antigas.cursor, mais: antigas.mais > 0, restam: antigas.mais,
    planilha: { nome: ss.getName(), url: ss.getUrl() }, aparelhos: registrarAparelho_(props, p.aparelhos, pedido.aparelho, c.agora), tabelas: {},
  };
  if (!r.mais) {
    r.vendas = r.vendas.concat(novas.map(doc_), c.alteradas.map(doc_));
    r.movimentos = r.movimentos.concat(movs.map(doc_));
    r.alteracoes = r.alteracoes.concat(notas.map(doc_));
    r.cursor = seq;
  }
  const desde = texto_(pedido.desde, 10);
  const recente = function (d) { return !desde || !d || d >= desde; };
  const publicar = {
    produtos: c.produtos.lista.map(produtoPublico_),
    financeiro: c.financeiro.lista.filter(function (l) { return !l.pago || recente(l.vencimento) || recente(l.pagoEm); }).map(semLinha_),
    caixas: c.caixas.lista.filter(function (x) { return !x.doc.fechamento || recente(x.doc.abertura); }).map(doc_),
    formas: c.formas.lista, categorias: c.categorias.lista, config: c.config.valores, usuarios: c.usuarios.lista.map(usuarioPublico_),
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
function semLinha_(l) { const o = Object.assign({}, l); delete o.linha; return o; }

/* Vendas, movimentos e alterações gravados depois do cursor do aparelho, dos mais antigos para os mais novos */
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
  const r = { vendas: [], movimentos: [], alteracoes: [], mais: cand.length - pagina.length, cursor: pagina.length ? pagina[pagina.length - 1].seq : 0 };
  if (!r.mais) r.cursor = Math.max(cursor, r.cursor);
  EM_ORDEM.forEach(function (k) {
    const doK = pagina.filter(function (x) { return x.k === k; }).sort(function (a, b) { return a.linha - b.linha; });
    for (let i = 0; i < doK.length;) {
      let j = i;
      while (j + 1 < doK.length && doK[j + 1].linha === doK[j].linha + 1) j++;
      const t = /** @type {Tabela} */ (doK[i].t);
      t.sh.getRange(doK[i].linha, t.pos._json + 1, j - i + 1, 1).getValues().forEach(function (l) {
        try { r[k].push(JSON.parse(l[0])); } catch (x) { /* linha mexida à mão: ignora e segue */ }
      });
      i = j + 1;
    }
  });
  return r;
}

/* >>> acesso
   Este trecho é idêntico em assets/regras.js e em planilha/Codigo.gs. O aparelho responde na hora, e a
   planilha, que é quem manda, confere de novo. testes/acesso.test.js não deixa os dois se afastarem.
   "g" mostra como está tudo antes da operação: produto(id), conta(id), caixa(id), venda(id), usuario(id),
   config, formas, categorias, aparelho (a identificação dele) e administradores(). */
const ACESSO = (function () {
  const ADMIN = 'Administrador', USUARIO = 'Usuário';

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

  /* ---- o que se compara em cada cadastro: [campo, nome para quem lê, como escrever] ---- */
  const CAMPOS = {
    produto: [['nome', 'Nome', texto], ['codigo', 'Código', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['tipo', 'Tipo', texto], ['unidade', 'Unidade', texto],
      ['preco', 'Preço', reais], ['custo', 'Custo', custo], ['margemMinima', 'Margem mínima', pct], ['controla', 'Controla estoque', simNao], ['minimo', 'Estoque mínimo', num],
      ['barras', 'Código de barras', texto], ['perguntar', 'Pergunta a quantidade', simNao], ['ativo', 'À venda', simNao]],
    conta: [['tipo', 'Tipo', texto], ['descricao', 'Descrição', texto], ['categoria', 'Categoria', texto], ['valor', 'Valor', reais], ['vencimento', 'Vencimento', dia], ['pago', 'Situação', pago],
      ['pagoEm', 'Pago em', dia], ['forma', 'Forma', texto], ['obs', 'Observação', texto]],
    config: [['nome', 'Nome da padaria', texto], ['endereco', 'Endereço', texto], ['telefone', 'Telefone', texto], ['cnpj', 'CNPJ', texto], ['logo', 'Logo', imagem], ['rodape', 'Frase do cupom', texto],
      ['margemMinima', 'Margem mínima', pct], ['pixTipo', 'Tipo da chave Pix', texto], ['pixChave', 'Chave Pix', texto], ['pixNome', 'Nome no Pix', texto], ['pixCidade', 'Cidade no Pix', texto],
      ['saldoInicial', 'Saldo de partida', reais], ['saldoData', 'Data do saldo', dia]],
    usuario: [['nome', 'Nome', texto], ['login', 'Usuário', texto], ['perfil', 'Perfil', texto], ['ativo', 'Ativo', simNao]],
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
    const r = [], por = {}, fica = {};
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
  function mesmoCaixa(x, c) { return x.fechamento === c.fechamento && x.contado === c.contado && (x.movs || []).length === (c.movs || []).length; }
  function so(pares) { return pares.filter(function (p) { return !nada(p[1]); }).map(function (p) { return [p[0], '', String(p[1])]; }); }

  /* ---- o que fica no histórico ---- */
  /* Uma lista, quase sempre com um registro: { acao, tipo, alvo, sobre, mudou: [[o que, antes, depois]] }.
     A venda comum não entra: ela já leva o nome de quem vendeu. */
  function notar(op, g, liberou) {
    const r = [];
    const por = function (acao, tipo, alvo, sobre, mudou) { r.push({ acao: acao, tipo: tipo, alvo: alvo || '', sobre: String(sobre || '').slice(0, 120), mudou: mudou || [] }); };
    switch (op.op) {
      case 'venda': {
        const v = op.venda || {}, acao = v.liberada || v.semAutorizacao ? 'Vendeu abaixo da margem' : liberou ? 'Vendeu' : ''; // venda comum não entra no histórico, só a que alguém precisou autorizar
        if (acao) por(acao, 'Venda', v.id, v.numero, so([['Desconto', v.desconto ? reais(v.desconto) : ''], ['Total', reais(v.total)], ['Autorização', v.semAutorizacao ? 'não houve' : '']]));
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
        por(op.tipo, 'Estoque', varios ? '' : linhas[0].p, varios ? linhas.length + ' itens' : mudou[0][0], mudou.concat(so([['Fornecedor', op.fornecedor], ['Motivo', op.motivo || linhas[0].motivo]])));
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
        const c = op.caixa || {}, x = g.caixa(c.id), movs = c.movs || [], refeita = !!x && mesmoCaixa(x, c);
        if (!x || (refeita && op.faz === 'abrir')) por('Abriu', 'Caixa', c.id, c.aparelho, so([['Fundo de troco', reais(c.fundo)]]));
        (refeita ? (op.faz === 'mexer' ? movs.slice(-1) : []) : movs.slice(x ? (x.movs || []).length : 0)).forEach(function (m) {
          por(m.tipo, 'Caixa', c.id, c.aparelho, so([['Valor', reais(m.valor)], ['Motivo', m.motivo]]));
        });
        if (c.fechamento && ((x && !x.fechamento) || (refeita && op.faz === 'fechar'))) {
          por('Fechou', 'Caixa', c.id, c.aparelho, so([['Devia haver', reais(c.esperado)], ['Contado', reais(c.contado)], ['Diferença', reais(c.diferenca)], ['Observação', c.obs]]));
        }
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
        if (!u || (op.novo && !d.length)) por('Criou', 'Usuário', op.alvo, x.nome, so([['Usuário', x.login], ['Perfil', x.perfil]]));
        else if (d.length) por('Mudou', 'Usuário', op.alvo, (op.de && op.de.nome) || u.nome, d);
        break;
      }
      case 'usuario.senha': {
        const u = g.usuario(op.alvo);
        if (u) por(op.kr ? 'Recuperou o acesso' : (op.acesso || {}).trocar ? 'Deu código novo' : op.so === 'rec' && u.acesso && u.acesso.prova === (op.acesso || {}).prova ? 'Gerou código de recuperação' : 'Trocou a senha', 'Usuário', op.alvo, u.nome);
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
     é o primeiro acesso. "liberou": um administrador autorizou esta operação com a senha dele. */
  function permitido(op, u, liberou, g) {
    if (op.op === 'caixa') {
      const c = op.caixa || {}, x = g.caixa(c.id);
      if (x && x.fechamento && !mesmoCaixa(x, c)) return 'Esse caixa já foi fechado, em ' + dia(x.fechamento) + '.';
    }
    if (op.op === 'usuario') {
      const x = g.usuario(op.alvo), c = op.campos || {}, sai = ('ativo' in c && !c.ativo) || ('perfil' in c && c.perfil !== ADMIN);
      if (x && x.ativo && x.perfil === ADMIN && sai && g.administradores() < 2) return 'Precisa ficar pelo menos um administrador ativo.';
    }
    if (!u || u.perfil === ADMIN || liberou) return '';
    switch (op.op) {
      case 'venda': return (op.venda || {}).liberada ? 'Desconto abaixo da margem precisa de um administrador.' : '';
      case 'cancelar': return 'Cancelar venda precisa de um administrador.';
      case 'estoque':
        if (op.tipo !== 'Produção' && op.tipo !== 'Perda') return op.tipo + ' de estoque precisa de um administrador.';
        return (op.linhas || []).some(function (l) { return l.custo != null; }) ? 'Mudar o custo precisa de um administrador.' : '';
      case 'caixa': {
        const c = op.caixa || {}, x = g.caixa(c.id), movs = c.movs || [];
        if (c.aparelhoId !== g.aparelho) return 'O caixa de outro aparelho é com um administrador.';
        const intacto = !x || (x.fundo === c.fundo && x.abertura === c.abertura && (x.movs || []).every(function (m, k) { return movs[k] && movs[k].tipo === m.tipo && movs[k].valor === m.valor && movs[k].data === m.data; }));
        return intacto ? '' : 'O que já foi registrado no caixa não muda.';
      }
      case 'lancamento': {
        const l = op.lancamento || {}, igual = g.conta(l.id), x = igual && op.novo && mesmaConta(igual, l) ? null : igual;
        /* fiado: nasce com a venda e é recebido no balcão, inteiro ou aos poucos */
        if (/^fiado:/.test(l.origem || '') && l.tipo === 'Entrada' && (!x || (x.origem === l.origem && !x.pago && l.valor <= x.valor))) return '';
        /* despesa miúda paga com o dinheiro da gaveta deste aparelho */
        const c = !x && l.tipo === 'Saída' && l.pago && l.caixa ? g.caixa(l.caixa) : null;
        return c && c.aparelhoId === g.aparelho ? '' : 'Contas a pagar e a receber são com um administrador.';
      }
      case 'usuario.senha': return op.alvo === u.id && !(op.acesso || {}).trocar ? '' : 'Só um administrador dá senha nova a outra pessoa.';
      default: return 'Só um administrador pode fazer isso.';
    }
  }
  return { ADMIN: ADMIN, USUARIO: USUARIO, CAMPOS: CAMPOS, LISTAS: LISTAS, foto: foto, fotoLista: fotoLista, comparar: comparar, compararListas: compararListas, notar: notar, frase: frase, permitido: permitido };
})();
/* <<< acesso */

/* O que o trecho acima pergunta sobre a planilha */
function olhar_(c) {
  return {
    produto: function (id) { return c.produtos.porId[id]; }, conta: function (id) { return c.financeiro.porId[id]; }, caixa: function (id) { return (c.caixas.porId[id] || {}).doc; },
    venda: function (id) { return (acharVenda_(c, id) || {}).doc; }, usuario: function (id) { return c.usuarios.porId[id]; },
    config: c.config.valores, formas: c.formas.lista, categorias: c.categorias.lista, aparelho: c.aparelhoId,
    administradores: function () { return c.usuarios.lista.filter(function (u) { return u.ativo && u.perfil === ACESSO.ADMIN; }).length; },
  };
}

/* ======================= operações vindas do aplicativo ======================= */

/* Confere quem assinou e se pode, aplica, e deixa no histórico quem mudou o quê */
function atender_(c, item) {
  const x = abrir_(c, item), op = x.op, g = olhar_(c);
  conferirRegistro_(op);
  c.reenvio = !!item.reenvio || op.op === 'importar' || !(op.em > c.ontem);
  if (jaFeita_(c, op)) return;
  const recusa = recusar_(x, g);
  if (recusa) throw new Error(recusa);
  if (op.op === 'venda') conferirMargem_(c, op.venda, x.quem, x.liberou);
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
const NO_BALCAO = { venda: true, cancelar: true, estoque: true };
function recusar_(x, g) {
  const op = x.op, recusa = ACESSO.permitido(op, x.quem, x.liberou, g), velha = x.antes || x.admAntes;
  if (recusa || !velha || (x.liberou && !x.admAntes)) return recusa;
  if (NO_BALCAO[op.op] === true && !(x.quem && !x.quem.ativo)) return '';
  /* a senha que ela traz já é a de hoje: é o pedido refeito depois de uma queda, e falta só o histórico */
  if (x.antes && op.op === 'usuario.senha') return (g.usuario(op.alvo) || { segredo: {} }).segredo.k === op.k ? '' : velha;
  return ACESSO.permitido(op, x.antes ? { id: x.quem.id, perfil: ACESSO.USUARIO } : x.quem, null, g) ? velha : '';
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
  if (!quem || (quem.perfil === ACESSO.ADMIN && quem.ativo) || liberou) return;
  const geral = Number(c.config.valores.margemMinima) || 0, parte = v.total / (v.itens.reduce(function (s, i) { return s + i.total; }, 0) || 1);
  let tabela = 0, liquido = 0, custo = 0, minimo = 0;
  v.itens.forEach(function (i) {
    const p = c.produtos.porId[i.p];
    if (!p || p.custo == null) return;
    const cheio = p.preco * i.qtd;
    tabela += cheio;
    liquido += i.total * parte;
    custo += p.custo * i.qtd;
    minimo += (p.margemMinima == null ? geral : p.margemMinima) * cheio;
  });
  if (!(tabela > 0) || liquido > tabela - 0.05) return; // cobrou o preço do cadastro
  if (!(liquido > 0) || ((liquido - custo) / liquido) * 100 < minimo / tabela - 2) v.semAutorizacao = true;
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
  if (!u) throw new Error('Quem fez este registro não está na aba Usuários.');
  const certa = function (k) { return !!k && hmac_(k, texto) === a.s; };
  const atual = certa(u.segredo.k), antiga = atual ? null : (u.segredo.antigas || []).filter(function (x) { return certa(x.k); })[0];
  if (!atual && !antiga) throw new Error(u.segredo.k ? 'A senha de ' + u.nome + ' mudou, e este registro ficou com a anterior.' : 'A planilha ainda não tem a senha de ' + u.nome + '.');
  const ate = antiga ? antiga.ate : u.ativo ? '' : u.segredo.ate || c.agora;
  const antes = !u.ativo ? u.nome + ' não tem mais acesso.' : antiga ? 'A senha de ' + u.nome + ' mudou, e este registro ficou com a anterior.' : '';
  if (ate && !liberado && !(em && em <= ate && ate >= c.antigo)) throw new Error(antes);
  return { u: u, antes: antes };
}

function executar_(c, op, quem, liberou) {
  switch (op.op) {
    case 'venda': return venda_(c, op, quem, liberou);
    case 'cancelar': return cancelar_(c, op, quem, liberou);
    case 'estoque': return estoque_(c, op, quem);
    case 'produto': return produto_(c, op);
    case 'produto.excluir': return excluir_(c.produtos, op.alvo);
    case 'lancamento': return lancamento_(c, op.lancamento);
    case 'lancamento.excluir': return excluir_(c.financeiro, op.alvo);
    case 'caixa': return caixa_(c, op.caixa, quem);
    case 'usuario': return usuario_(c, op);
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
  if (typeof op.op !== 'string' || !objeto(op.campos) || !objeto(op.era) || !objeto(op.acesso) || !objeto(op.config) || !objeto(op.chaves) || !(deLista ? lista : objeto)(op.de)
    || ![op.lista, op.linhas, op.produtos, op.vendas, op.movimentos, op.financeiro, op.caixas, op.usuarios, op.alteracoes].concat(deLista ? [op.formas, op.categorias] : []).every(lista)) throw new Error('Registro incompleto.');
  if (op.op === 'venda') conferirVenda_(op.venda);
  else if (op.op === 'caixa') conferirCaixa_(op.caixa);
  else if (op.op === 'estoque') conferirEstoque_(op);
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
  const itens = v.itens.every(function (i) { return letras_(i, ['p', 'codigo', 'nome', 'un', 'cat']) && !!i.nome && valor_(i.qtd) && valor_(i.preco) && valor_(i.total) && talvez_(i.desc) && talvez_(i.custo); });
  const pagos = Array.isArray(v.pagamentos) && v.pagamentos.every(function (p) { return letras_(p, ['forma', 'tipo', 'recebe', 'cliente']) && !!p.forma && valor_(p.valor) && talvez_(p.taxa) && (!p.recebe || data_(p.recebe) === p.recebe); });
  if (!itens || !pagos || !valor_(v.total) || ![v.subtotal, v.desconto, v.custo, v.semCusto, v.recebido, v.troco].every(talvez_)
    || !letras_(v, ['id', 'numero', 'data', 'aparelho', 'operador', 'caixa', 'cliente', 'obs', 'quem', 'liberadaPor', 'situacao'])) throw new Error('Venda com valor inválido.');
  conferirTamanho_(v, 'Venda');
}
function venda_(c, op, quem, liberou) {
  const v = op.venda;
  /* cancelar e autorizar são registros à parte, com a assinatura de quem fez: aqui não se aceita pronto */
  v.situacao = 'ok';
  delete v.cancelada;
  if (!v.liberada) delete v.liberadaPor;
  if (quem) { v.quem = quem.id; v.operador = quem.nome; }
  if (v.liberada && (liberou || quem)) v.liberadaPor = (liberou || quem).nome;
  v.itens.forEach(function (i) { moverSaldo_(c, i.p, -i.qtd, v.data); });
  c.vendas.push({ doc: v });
}

function acharVenda_(c, id) {
  const aqui = c.vendas.concat(c.alteradas).filter(function (x) { return x.doc.id === id; })[0];
  if (aqui) return aqui;
  if (!(id in c.achadas)) {
    const t = cabecalho_(c.ss, 'vendas'), k = coluna_(t, '_id').indexOf(id);
    c.achadas[id] = k < 0 ? null : { doc: JSON.parse(t.sh.getRange(k + 2, t.pos._json + 1).getValue()) };
  }
  return c.achadas[id];
}
function cancelar_(c, op, quem, liberou) {
  if (!instante_(op.data)) throw new Error('Cancelamento sem data.');
  const dados = { data: op.data, motivo: texto_(op.motivo, 200), operador: quem ? quem.nome : texto_(op.operador, 60) };
  if (liberou) dados.liberou = liberou.nome;
  const alvo = acharVenda_(c, op.venda);
  if (!alvo) throw new Error('A venda a cancelar não está na planilha.');
  if (alvo.doc.situacao === 'cancelada') return;
  if (c.vendas.indexOf(alvo) < 0) c.alteradas.push(alvo);
  alvo.doc.situacao = 'cancelada';
  alvo.doc.cancelada = dados;
  alvo.doc.itens.forEach(function (i) { moverSaldo_(c, i.p, i.qtd, op.data); });
}

function conferirEstoque_(op) {
  const linhas = op.linhas;
  if (!op.tipo || typeof op.tipo !== 'string' || !Array.isArray(linhas) || !linhas.length || !instante_(op.data) || !linhas.every(function (l) { return letras_(l, ['id', 'p']) && l.id && l.p && talvez_(l.custo) && valor_(op.tipo === 'Contagem' || op.tipo === 'Saldo inicial' ? l.contado : l.qtd); })) {
    throw new Error('Movimento de estoque incompleto.');
  }
}
/* A mesma conta de regras.js (aplicarEstoque), agora sobre o saldo que vale: o da planilha */
function estoque_(c, op, quem) {
  const linhas = op.linhas;
  if (linhas.map(function (l) { return jaExiste_(c, 'movimentos', l.id); }).some(Boolean)) return;
  linhas.forEach(function (l) {
    const p = c.produtos.porId[l.p];
    if (!p) return;
    let delta;
    if (op.tipo === 'Contagem' || op.tipo === 'Saldo inicial') {
      delta = arred_(l.contado - (p.estoque || 0), 3);
      if (!p.controla) alterar_(c.produtos, p, 'controla', true);
      if (l.custo != null) alterar_(c.produtos, p, 'custo', arred_(l.custo, 4));
      saldo_(c, p, arred_(l.contado, 3));
      alterar_(c.produtos, p, 'contado', op.data);
    } else {
      delta = op.tipo === 'Perda' ? -arred_(l.qtd, 3) : arred_(l.qtd, 3);
      if (delta > 0 && l.custo != null) alterar_(c.produtos, p, 'custo', custoMedio_(p.controla ? p.estoque : 0, p.custo, l.qtd, l.custo));
      moverSaldo_(c, p.id, delta, op.data);
    }
    c.movimentos.push({ doc: {
      id: l.id, data: op.data, tipo: texto_(op.tipo, 30), p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, insumo: p.tipo === 'Insumo',
      qtd: delta, custo: l.custo != null && op.tipo === 'Compra' ? arred_(l.custo, 4) : p.custo, saldo: p.controla ? p.estoque : null,
      fornecedor: texto_(op.fornecedor, 100), motivo: texto_(l.motivo || op.motivo, 200), operador: quem ? quem.nome : texto_(op.operador, 60), aparelho: texto_(op.aparelho, 40), lote: op.id,
    } });
  });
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
      controla: true, estoque: 0, minimo: 0, perguntar: false, barras: '', ativo: true, contado: '' };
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
};

function conferirLancamento_(l) {
  if (!l || !l.id || typeof l.id !== 'string' || !valor_(l.valor) || !l.valor) throw new Error('Lançamento sem valor.');
}
function lancamento_(c, l) {
  conferirLancamento_(l);
  const vence = data_(l.vencimento, c.fuso) || c.agora.slice(0, 10);
  const novo = {
    id: l.id, tipo: l.tipo === 'Entrada' ? 'Entrada' : 'Saída', categoria: texto_(l.categoria, 60), descricao: texto_(l.descricao, 200), valor: arred_(l.valor, 2),
    vencimento: vence, pago: !!l.pago, pagoEm: l.pago ? data_(l.pagoEm, c.fuso) || vence : '', forma: texto_(l.forma, 40), obs: texto_(l.obs, 300),
    origem: texto_(l.origem, 80), caixa: texto_(l.caixa, 60),
  };
  upsert_(c.financeiro, novo);
}
function conferirCaixa_(x) {
  if (!x || !x.id || !instante_(x.abertura) || (x.fechamento && !instante_(x.fechamento))) throw new Error('Caixa sem abertura.');
  const conta = function (n) { return typeof n === 'number' && Math.abs(n) < 1e9; }, movs = x.movs == null ? [] : x.movs, r = x.resumo, somas = function (l) { return Array.isArray(l) && l.every(function (o) { return letras_(o, ['nome', 'tipo', 'descricao']) && conta(o.valor) && (o.n == null || conta(o.n)); }); };
  if (!letras_(x, ['id', 'aparelho', 'aparelhoId', 'operador', 'obs', 'fechou', 'fechamento']) || !valor_(x.fundo) || !Array.isArray(movs)
    || !movs.every(function (m) { return letras_(m, ['data', 'motivo', 'por']) && (m.tipo === 'Sangria' || m.tipo === 'Suprimento') && valor_(m.valor); })
    || (x.fechamento && (!valor_(x.contado) || (x.esperado != null && !conta(x.esperado)) || (x.diferenca != null && !conta(x.diferenca))))
    || (r != null && (!somas(r.formas) || !somas(r.contas) || ![r.n, r.total, r.dinheiro, r.suprimentos, r.sangrias, r.recebidos, r.pagos].every(function (n) { return n == null || conta(n); })))) throw new Error('Caixa com valor inválido.');
  conferirTamanho_(x, 'Caixa');
}
function caixa_(c, x, quem) {
  const atual = c.caixas.porId[x.id];
  if (quem) {
    const antes = atual ? atual.doc : null;
    x.operador = antes ? antes.operador : quem.nome;
    (x.movs || []).slice(antes ? (antes.movs || []).length : 0).forEach(function (m) { m.por = quem.nome; });
    if (x.fechamento && !(antes && antes.fechamento)) x.fechou = quem.nome;
  }
  if (atual) { atual.doc = x; atual.mudou = true; return; }
  const novo = { id: x.id, doc: x };
  c.caixas.lista.push(novo);
  c.caixas.porId[x.id] = novo;
}
function config_(c, campos) {
  Object.keys(campos || {}).forEach(function (k) {
    if (!(k in c.config.linhas)) return;
    c.config.valores[k] = CONFIG_NUMERO[k] ? numero_(campos[k]) || 0 : k === 'logo' ? logo_(campos[k], true) : texto_(campos[k], 300);
    mudar_(c.config.t, c.config.linhas[k], 'valor', CONFIG_NUMERO[k] ? String(c.config.valores[k]).replace('.', ',') : c.config.valores[k]);
  });
}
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
  (op.caixas || []).forEach(function (x) { caixa_(c, x); });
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
  const s = { controla: 1, ativo: 1, perguntar: 1 };
  mudar_(tab.t, p.linha, campo === 'contado' ? '_contado' : campo, s[campo] ? (valor ? 'Sim' : 'Não') : valor);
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

/* ======================= usuários ======================= */

/* A senha não chega aqui. "_acesso" guarda com que conferir a senha, e vai para os aparelhos; "_segredo"
   guarda a chave que confere a assinatura, e não sai da planilha. */
function usuario_(c, op, carga) {
  const x = op.campos || {}, nome = texto_(x.nome, 60);
  let u = c.usuarios.porId[op.alvo];
  if (!u && (!nome || !op.alvo)) throw new Error('Usuário sem nome.');
  if (!u && !carga && !c.usuarios.lista.length && perfil_(x.perfil) !== ACESSO.ADMIN) throw new Error('O primeiro usuário precisa ser administrador.');
  const login = 'login' in x ? login_(x.login) : u ? u.login : '';
  if (login && c.usuarios.lista.some(function (o) { return o !== u && o.login === login; })) throw new Error('Já existe alguém com o usuário "' + login + '".');
  if (op.k) conferirChave_(op.acesso, op.k);
  if (!u) {
    u = { id: texto_(op.alvo, 60), nome: nome, login: login || loginLivre_(c.usuarios.lista, nome), perfil: perfil_(x.perfil), ativo: x.ativo !== false, acesso: acesso_(op.acesso), segredo: op.k ? { k: op.k } : {} };
    if (!u.ativo) u.segredo.ate = c.agora;
    c.usuarios.lista.push(u);
    c.usuarios.porId[u.id] = u;
    return;
  }
  if (nome) alterar_(c.usuarios, u, 'nome', nome);
  if (login) alterar_(c.usuarios, u, 'login', login);
  if ('perfil' in x) alterar_(c.usuarios, u, 'perfil', perfil_(x.perfil));
  if ('ativo' in x && u.ativo !== (x.ativo !== false)) {
    alterar_(c.usuarios, u, 'ativo', x.ativo !== false);
    if (u.ativo) delete u.segredo.ate; else u.segredo.ate = c.agora;
    guardarAcesso_(c, u);
  }
}

function senha_(c, op, quem) {
  const u = c.usuarios.porId[op.alvo];
  if (!u) throw new Error('Essa pessoa não está mais na aba Usuários.');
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
  if (!u) throw new Error('Essa pessoa não está mais na aba Usuários.');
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
  return { id: u.id, nome: u.nome, login: u.login, perfil: u.perfil, ativo: u.ativo, acesso: u.acesso, temChave: !!u.segredo.k };
}
function perfil_(v) { return /^adm/i.test(texto_(v, 20)) ? ACESSO.ADMIN : ACESSO.USUARIO; }
function login_(v) { return texto_(v, 60).toLowerCase().normalize('NFD').replace(/[^0-9a-z._-]/g, '').slice(0, 30); }
function loginLivre_(lista, nome) {
  const base = login_(nome.split(' ')[0]) || 'usuario', tem = function (l) { return lista.some(function (u) { return u.login === l; }); };
  let r = base;
  for (let n = 2; tem(r); n++) r = base + n;
  return r;
}

/* Nome, perfil e "ativo" podem ser mudados à mão. Linha nova só com o nome também vale: a pessoa aparece
   no aplicativo, e um administrador gera o código do primeiro acesso. */
function lerUsuarios_(c) {
  const t = tabela_(c.ss, 'usuarios');
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const nome = texto_(v('nome'), 60);
    if (!nome) return;
    const linha = k + 2, u = { id: texto_(v('_id'), 60), nome: nome, login: login_(v('login')), perfil: perfil_(v('perfil')), ativo: sim_(v('ativo'), true),
      acesso: json_(v('_acesso')), segredo: json_(v('_segredo')) || {}, linha: linha };
    if (!u.id || r.porId[u.id]) { // linha nova, ou copiada de outra: não herda a senha
      u.id = 'u-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      u.acesso = null;
      u.segredo = {};
      mudar_(t, linha, '_id', u.id);
      guardarAcesso_({ usuarios: r }, u);
    }
    if (!u.login || r.lista.some(function (o) { return o.login === u.login; })) u.login = loginLivre_(r.lista, u.login || nome);
    if (texto_(v('login'), 60) !== u.login) mudar_(t, linha, 'login', u.login);
    if (texto_(v('perfil'), 20) !== u.perfil) mudar_(t, linha, 'perfil', u.perfil);
    if (!texto_(v('ativo'), 10)) mudar_(t, linha, 'ativo', 'Sim');
    if (u.ativo === !!u.segredo.ate) { // desligado ou religado à mão
      if (u.ativo) delete u.segredo.ate; else u.segredo.ate = c.agora;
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
  usuarios: { um: 'Usuário', varios: 'usuários', campos: ACESSO.CAMPOS.usuario, criou: 'Criou', mostra: ['Usuário', 'Perfil'], nome: function (f) { return f[0]; } },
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
  const r = { t: t, lista: [], porId: Object.create(null), excluidas: [] };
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
  };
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
      forma: texto_(v('forma'), 40), obs: texto_(v('obs'), 300), origem: texto_(v('_origem'), 80), caixa: texto_(v('_caixa'), 60), linha: linha,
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
  const porTitulo = {};
  ABAS.config.inicial.forEach(function (l) { porTitulo[l[0]] = l[2]; });
  t.linhas.forEach(function (l, k) {
    const chave = texto_(l[t.pos._chave], 40) || porTitulo[texto_(l[t.pos.item], 200)];
    if (!chave) return;
    const bruto = l[t.pos.valor];
    r.linhas[chave] = k + 2;
    r.valores[chave] = chave === 'margemMinima' ? porcento_(t, k + 2, 'valor', 1) || 0 : CONFIG_NUMERO[chave] ? numero_(bruto) || 0 : chave === 'saldoData' ? data_(bruto, c.fuso) : chave === 'logo' ? logo_(bruto, false) : texto_(bruto, 300);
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
  const dh = function (txt) { return txt ? Utilities.parseDate(txt, c.fuso, "yyyy-MM-dd'T'HH:mm:ss") : ''; };

  if (vendas.length) {
    acrescentar_(cabecalho_(c.ss, 'vendas'), vendas.map(function (x) { return linhaVenda_(x, dh); }));
    const itens = [];
    vendas.forEach(function (x) {
      x.doc.itens.forEach(function (i) {
        const custo = i.custo == null ? '' : arred_(i.custo * i.qtd, 4);
        itens.push({ quando: dh(x.doc.data), numero: x.doc.numero, codigo: i.codigo, nome: i.nome, categoria: i.cat, qtd: i.qtd, un: i.un, preco: i.preco, desc: i.desc,
          total: i.total, custo: custo, lucro: custo === '' ? '' : arred_(i.total - custo, 2), situacao: situacao_(x.doc), _venda: x.doc.id });
      });
    });
    acrescentar_(cabecalho_(c.ss, 'itens'), itens);
  }
  if (c.alteradas.length) {
    const t = cabecalho_(c.ss, 'vendas'), ti = cabecalho_(c.ss, 'itens');
    const ids = coluna_(t, '_id'), donos = coluna_(ti, '_venda');
    c.alteradas.forEach(function (x) {
      const l = linhaVenda_(x, dh), linha = ids.indexOf(x.doc.id) + 2;
      if (linha > 1) ['situacao', 'obs', '_seq', '_json'].forEach(function (id) { t.sh.getRange(linha, t.pos[id] + 1).setValue(seguro_(l[id])); });
      donos.forEach(function (d, k) { if (d === x.doc.id) ti.sh.getRange(k + 2, ti.pos.situacao + 1).setValue(situacao_(x.doc)); });
    });
  }
  acrescentar_(cabecalho_(c.ss, 'movimentos'), movs.map(function (x) {
    const m = x.doc;
    return { quando: dh(m.data), tipo: m.tipo, codigo: m.codigo, nome: m.nome, qtd: m.qtd, un: m.un, custo: m.custo, valor: m.custo == null ? '' : arred_(m.qtd * m.custo, 2),
      saldo: m.saldo, fornecedor: m.fornecedor, motivo: m.motivo, operador: m.operador, aparelho: m.aparelho, _id: m.id, _seq: x.seq, _data: m.data, _json: JSON.stringify(m) };
  }));

  const P = c.produtos;
  acrescentar_(P.t, P.lista.filter(function (p) { return !p.linha; }).map(function (p) {
    return { codigo: p.codigo, nome: p.nome, descricao: p.descricao, categoria: p.categoria, tipo: p.tipo, unidade: p.unidade, preco: p.preco, custo: p.custo,
      margem: margem_(p.preco, p.custo), margemMinima: p.margemMinima, controla: p.controla ? 'Sim' : 'Não', estoque: p.controla ? p.estoque : '', minimo: p.minimo, perguntar: p.perguntar ? 'Sim' : 'Não', barras: p.barras,
      ativo: p.ativo ? 'Sim' : 'Não', _id: p.id, _estoque: p.controla ? p.estoque : '', _contado: p.contado || '' };
  }));
  gravarMudancas_(P.t);

  const F = c.financeiro;
  const linhaF = function (l) {
    return { vencimento: paraData_(l.vencimento, c.fuso), tipo: l.tipo, categoria: l.categoria, descricao: l.descricao, valor: l.valor, situacao: l.pago ? 'Pago' : 'Pendente',
      pagoEm: l.pagoEm ? paraData_(l.pagoEm, c.fuso) : '', forma: l.forma, obs: l.obs, _id: l.id, _origem: l.origem, _caixa: l.caixa };
  };
  F.lista.filter(function (l) { return l.linha && l.mudou; }).forEach(function (l) {
    const o = linhaF(l);
    Object.keys(o).forEach(function (id) { mudar_(F.t, l.linha, id, o[id]); });
  });
  acrescentar_(F.t, F.lista.filter(function (l) { return !l.linha; }).map(linhaF));
  gravarMudancas_(F.t);
  F.lista.forEach(function (l) { delete l.mudou; });

  const X = c.caixas;
  const linhaX = function (x) {
    const d = x.doc, soma = function (tipo) { return arred_((d.movs || []).filter(function (m) { return m.tipo === tipo; }).reduce(function (s, m) { return s + m.valor; }, 0), 2); };
    return { abertura: dh(d.abertura), aparelho: d.aparelho, operador: d.operador, fundo: d.fundo, sangrias: soma('Sangria'), suprimentos: soma('Suprimento'),
      esperado: d.fechamento ? d.esperado : '', contado: d.fechamento ? d.contado : '', diferenca: d.fechamento ? d.diferenca : '', fechamento: d.fechamento ? dh(d.fechamento) : '',
      obs: d.obs, _id: d.id, _json: JSON.stringify(d) };
  };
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

  const U = c.usuarios;
  acrescentar_(U.t, U.lista.filter(function (u) { return !u.linha; }).map(function (u) {
    return { nome: u.nome, login: u.login, perfil: u.perfil, ativo: u.ativo ? 'Sim' : 'Não', _id: u.id, _acesso: JSON.stringify(u.acesso), _segredo: JSON.stringify(u.segredo) };
  }));
  gravarMudancas_(U.t);

  [P, F].forEach(function (tab) {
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
    numero: v.numero, quando: dh(v.data), itens: v.itens.map(function (i) { return numeroBR_(i.qtd) + (i.un === 'un' ? '' : ' ' + i.un) + ' ' + i.nome; }).join('; ').slice(0, 1000),
    subtotal: v.subtotal, desconto: v.desconto, total: v.total, custo: arred_(v.custo, 2), lucro: arred_(base - v.custo, 2), margem: base > 0 ? arred_(((base - v.custo) / base) * 100, 2) : '',
    pagamento: pg.length === 1 ? pg[0].forma : pg.map(function (p) { return p.forma + ' ' + numeroBR_(p.valor, 2); }).join(' + '), cliente: v.cliente, operador: v.operador,
    aparelho: v.aparelho, situacao: situacao_(v),
    obs: observacao_(v),
    _id: v.id, _seq: x.seq, _data: v.data, _json: JSON.stringify(v),
  };
}
function situacao_(v) { return v.situacao === 'cancelada' ? 'Cancelada' : 'Concluída'; }
function observacao_(v) {
  const x = v.cancelada;
  if (x) return 'Cancelada em ' + x.data.slice(8, 10) + '/' + x.data.slice(5, 7) + ' ' + x.data.slice(11, 16) + (x.motivo ? ': ' + x.motivo : '');
  return v.liberada ? 'Desconto abaixo da margem' + (v.liberadaPor ? ', liberado por ' + v.liberadaPor : '') : '';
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
function paraData_(txt, fuso) {
  return txt ? Utilities.parseDate(txt + 'T12:00:00', fuso, "yyyy-MM-dd'T'HH:mm:ss") : '';
}
