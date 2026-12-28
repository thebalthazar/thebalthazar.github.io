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
 * O que pode ser editado à mão: Produtos, Financeiro, Formas de pagamento, Categorias
 * e Configurações. As abas Vendas, Itens vendidos, Movimentos e Caixa são o registro
 * do aplicativo: consulte e filtre à vontade, mas não edite.
 */

const SEM_CHAVE = 'TROQUE-ESTA-CHAVE';
const CHAVE = 'TROQUE-ESTA-CHAVE';
const APLICATIVO = 'https://baltha.com.br/padaria/';
const FUSO = 'America/Sao_Paulo';
const VERSAO = 1;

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
  ['vendas', 'movimentos'].forEach(function (k) {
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
    .addToUi();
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
const SIM_NAO = ['Sim', 'Não'];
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
    colunas: [col_('item', 'Item', 320, 'texto'), col_('valor', 'Valor', 340, 'texto'), col_('_chave', '_chave', 60, 'texto')],
    inicial: [['Nome da padaria', '', 'nome'], ['Endereço', '', 'endereco'], ['Telefone', '', 'telefone'], ['CNPJ', '', 'cnpj'],
      ['Mensagem no fim do cupom', 'Obrigado pela preferência!', 'rodape'], ['Margem mínima %', '30', 'margemMinima'],
      ['Tipo da chave Pix (CPF ou CNPJ, Celular, E-mail, Aleatória)', '', 'pixTipo'], ['Chave Pix', '', 'pixChave'], ['Nome de quem recebe o Pix', '', 'pixNome'],
      ['Cidade de quem recebe o Pix', '', 'pixCidade'], ['Saldo de partida do fluxo de caixa', '0', 'saldoInicial'], ['Data do saldo de partida', '', 'saldoData'],
      ['PIN da gerência (codificado; apague para remover)', '', 'pin']],
  },
};
const CONFIG_NUMERO = { margemMinima: true, saldoInicial: true };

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
      if (c.sistema) sh.hideColumns(k + 1);
    }
  });
  if (!nova) return;
  sh.setFrozenRows(1);
  if (def.inicial) sh.getRange(2, 1, def.inicial.length, n).setValues(def.inicial);
  if (def.registro) sh.protect().setDescription('Registro do aplicativo: consulte, mas não edite').setWarningOnly(true);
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
    canceladas: c.alteradas.map(function (x) { return x.doc.id; }) });
  const n = Math.ceil(nota.length / 8000); // cada propriedade guarda até 9 KB
  for (let k = 0; k < n; k++) props.setProperty('desfazer' + k, nota.slice(k * 8000, (k + 1) * 8000));
  props.setProperty('desfazer', String(n)); // por último: sem ele, os pedaços não valem
}

/**
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {GoogleAppsScript.Properties.Properties} props
 * @param {Object<string, string>} p
 */
function desfazer_(ss, props, p) {
  const n = Number(p.desfazer) || 0;
  if (!n) return;
  let texto = '';
  for (let k = 0; k < n; k++) texto += p['desfazer' + k] || '';
  const nota = JSON.parse(texto), dentro = function (lista) { const m = {}; lista.forEach(function (x) { m[x] = true; }); return m; };
  const novo = function (s) { return Number(s) > nota.seq; };

  const v = cabecalho_(ss, 'vendas'), i = cabecalho_(ss, 'itens'), m = cabecalho_(ss, 'movimentos'), t = cabecalho_(ss, 'produtos');
  const ids = coluna_(v, '_id'), seqs = coluna_(v, '_seq'), donos = coluna_(i, '_venda'), canceladas = dentro(nota.canceladas), fora = {};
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
  apagar_(v, Object.keys(fora).map(function (id) { return fora[id]; })); // a venda sai por último: é ela que aponta os itens

  const pids = coluna_(t, '_id');
  nota.celulas.forEach(function (x) {
    const linha = pids.indexOf(x[0]) + 2;
    if (linha < 2) return;
    const cel = t.sh.getRange(linha, t.pos[x[1]] + 1);
    if (mesmo_(cel.getValue(), x[3])) cel.setValue(x[2]);
  });
  const novos = dentro(nota.novos);
  apagar_(t, linhasOnde_(pids, function (id) { return !!novos[id]; }));
  SpreadsheetApp.flush();
  props.deleteProperty('desfazer');
}
function linhasOnde_(valores, f) {
  const r = [];
  valores.forEach(function (x, k) { if (f(x)) r.push(k + 2); });
  return r;
}

/* ======================= sincronização ======================= */

function sincronizar_(pedido) {
  const props = PropertiesService.getScriptProperties(), p = props.getProperties();
  const ss = planilha_(p.planilha);
  desfazer_(ss, props, p);
  const endereco = texto_(pedido.endereco, 300);
  if (endereco !== p.endereco && /^https:\/\/script\.google\.com\/\S+\/exec$/.test(endereco)) props.setProperty('endereco', endereco);
  const c = {
    ss: ss, fuso: ss.getSpreadsheetTimeZone(), aparelho: texto_((pedido.aparelho || {}).nome, 40),
    vendas: [], alteradas: [], movimentos: [], importadas: { vendas: [], movimentos: [] }, vistos: {},
  };
  c.agora = Utilities.formatDate(new Date(), c.fuso, "yyyy-MM-dd'T'HH:mm:ss");
  const seqAntes = Number(p.seq) || 0;

  c.categorias = lerLista_(ss, 'categorias');
  c.formas = lerLista_(ss, 'formas');
  c.config = lerConfig_(c);
  c.produtos = lerProdutos_(c);
  c.financeiro = lerFinanceiro_(c);
  c.caixas = lerCaixas_(c);

  const feitas = [], recusadas = [];
  (pedido.ops || []).forEach(function (op) {
    try {
      executar_(c, op);
      feitas.push(op.id);
    } catch (x) {
      if (x.codigo === 'abas') throw x; // problema da planilha, não da operação
      recusadas.push({ id: op.id, motivo: String((x && x.message) || x) });
    }
  });

  /* O que os outros aparelhos fizeram é lido antes de gravar o que veio agora */
  let cursor = Number(pedido.cursor) || 0;
  if (cursor > seqAntes) cursor = 0; // planilha trocada ou restaurada: o aparelho baixa tudo de novo
  const limite = Math.max(50, Math.min(2000, Number(pedido.limite) || 800));
  const antigas = cursor < seqAntes ? novidades_(c, cursor, texto_(pedido.desde, 10), limite) : { vendas: [], movimentos: [], mais: 0, cursor: seqAntes };

  /* Reserva a numeração antes de gravar: se algo falhar no meio, sobra um buraco, nunca uma repetição */
  let seq = seqAntes;
  const novas = c.vendas.concat(c.importadas.vendas), movs = c.movimentos.concat(c.importadas.movimentos);
  novas.concat(movs, c.alteradas).forEach(function (x) { x.seq = ++seq; });
  if (seq !== seqAntes) {
    anotar_(c, props, seqAntes);
    props.setProperty('seq', String(seq));
  }
  gravar_(c, novas, movs);
  SpreadsheetApp.flush();
  if (seq !== seqAntes) props.deleteProperty('desfazer');

  const r = {
    ok: true, versao: VERSAO, agora: c.agora, feitas: feitas, recusadas: recusadas,
    vendas: antigas.vendas, movimentos: antigas.movimentos, cursor: antigas.cursor, mais: antigas.mais > 0, restam: antigas.mais,
    planilha: { nome: ss.getName(), url: ss.getUrl() }, aparelhos: registrarAparelho_(props, p.aparelhos, pedido.aparelho, c.agora), tabelas: {},
  };
  if (!r.mais) {
    r.vendas = r.vendas.concat(novas.map(doc_), c.alteradas.map(doc_));
    r.movimentos = r.movimentos.concat(movs.map(doc_));
    r.cursor = seq;
  }
  const desde = texto_(pedido.desde, 10);
  const recente = function (d) { return !desde || !d || d >= desde; };
  const publicar = {
    produtos: c.produtos.lista.map(produtoPublico_),
    financeiro: c.financeiro.lista.filter(function (l) { return !l.pago || recente(l.vencimento) || recente(l.pagoEm); }).map(semLinha_),
    caixas: c.caixas.lista.filter(function (x) { return !x.doc.fechamento || recente(x.doc.abertura); }).map(doc_),
    formas: c.formas.lista, categorias: c.categorias.lista, config: c.config.valores,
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

/* Vendas e movimentos gravados depois do cursor do aparelho, dos mais antigos para os mais novos */
function novidades_(c, cursor, desde, limite) {
  let cand = [];
  ['vendas', 'movimentos'].forEach(function (k) {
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
  const r = { vendas: [], movimentos: [], mais: cand.length - pagina.length, cursor: pagina.length ? pagina[pagina.length - 1].seq : 0 };
  if (!r.mais) r.cursor = Math.max(cursor, r.cursor);
  ['vendas', 'movimentos'].forEach(function (k) {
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

/* ======================= operações vindas do aplicativo ======================= */

function executar_(c, op) {
  switch (op.op) {
    case 'venda': return venda_(c, op);
    case 'cancelar': return cancelar_(c, op);
    case 'estoque': return estoque_(c, op);
    case 'produto': return produto_(c, op);
    case 'produto.excluir': return excluir_(c.produtos, op.alvo);
    case 'lancamento': return lancamento_(c, op.lancamento);
    case 'lancamento.excluir': return excluir_(c.financeiro, op.alvo);
    case 'caixa': return caixa_(c, op.caixa);
    case 'config': return config_(c, op.campos);
    case 'formas': return lista_(c.formas, op.lista, function (f) {
      return { nome: texto_(f.nome, 40), tipo: texto_(f.tipo, 20), taxa: numero_(f.taxa) || 0, prazo: numero_(f.prazo) || 0, ativa: f.ativa !== false };
    });
    case 'categorias': return lista_(c.categorias, op.lista, function (g) {
      return { nome: texto_(g.nome, 60), tipo: g.tipo === 'Entrada' ? 'Entrada' : 'Saída', resultado: g.resultado !== false };
    });
    case 'importar': return importar_(c, op);
    default: throw new Error('Operação desconhecida: ' + op.op + '. Atualize o código da planilha.');
  }
}

/* O Google aceita até 50 mil letras por célula. Passou disso, só este registro é recusado. */
function conferirTamanho_(doc, nome) {
  if (JSON.stringify(doc).length > 49000) throw new Error(nome + ' com registros demais: não cabe na planilha.');
}
function conferirVenda_(v) {
  if (!v || !v.id || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(v.data)) throw new Error('Venda sem identificação ou data.');
  if (!Array.isArray(v.itens) || !v.itens.length || v.itens.length > 300) throw new Error('Venda sem itens.');
  if (!isFinite(v.total) || !v.itens.every(function (i) { return isFinite(i.qtd) && isFinite(i.preco) && isFinite(i.total); })) throw new Error('Venda com valor inválido.');
  conferirTamanho_(v, 'Venda');
}
function venda_(c, op) {
  const v = op.venda;
  conferirVenda_(v);
  if (jaExiste_(c, 'vendas', v.id, op.reenvio)) return;
  v.itens.forEach(function (i) { moverSaldo_(c, i.p, -i.qtd, v.data); });
  c.vendas.push({ doc: v });
}

function cancelar_(c, op) {
  const dados = { data: op.data, motivo: texto_(op.motivo, 200), operador: texto_(op.operador, 60) };
  let alvo = c.vendas.concat(c.alteradas).filter(function (x) { return x.doc.id === op.venda; })[0];
  if (!alvo) {
    const t = cabecalho_(c.ss, 'vendas');
    const k = coluna_(t, '_id').indexOf(op.venda);
    if (k < 0) throw new Error('A venda a cancelar não está na planilha.');
    alvo = { doc: JSON.parse(t.sh.getRange(k + 2, t.pos._json + 1).getValue()) };
    if (alvo.doc.situacao === 'cancelada') return;
    c.alteradas.push(alvo);
  }
  if (alvo.doc.situacao === 'cancelada') return;
  alvo.doc.situacao = 'cancelada';
  alvo.doc.cancelada = dados;
  alvo.doc.itens.forEach(function (i) { moverSaldo_(c, i.p, i.qtd, op.data); });
}

/* A mesma conta de regras.js (aplicarEstoque), agora sobre o saldo que vale: o da planilha */
function estoque_(c, op) {
  const linhas = op.linhas || [];
  if (!linhas.length || !linhas.every(function (l) { return l.id && l.p && isFinite(op.tipo === 'Contagem' || op.tipo === 'Saldo inicial' ? l.contado : l.qtd); })) {
    throw new Error('Movimento de estoque incompleto.');
  }
  if (linhas.map(function (l) { return jaExiste_(c, 'movimentos', l.id, op.reenvio); }).some(Boolean)) return;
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
      fornecedor: texto_(op.fornecedor, 100), motivo: texto_(l.motivo || op.motivo, 200), operador: texto_(op.operador, 60), aparelho: texto_(op.aparelho, 40), lote: op.id,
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
  const id = op.alvo, x = Object.assign({}, op.campos);
  let p = c.produtos.porId[id];
  if (!p) {
    if (!texto_(x.nome, 120)) throw new Error('Produto sem nome.');
    p = { id: id, codigo: '', nome: '', descricao: '', categoria: '', tipo: 'Revenda', unidade: 'un', preco: 0, custo: null, margemMinima: null,
      controla: true, estoque: 0, minimo: 0, barras: '', ativo: true, contado: '' };
    c.produtos.lista.push(p);
    c.produtos.porId[id] = p;
    if (!x.codigo || c.produtos.lista.some(function (o) { return o !== p && o.codigo === String(x.codigo); })) x.codigo = proximoCodigo_(c.produtos.lista);
  }
  const conv = {
    codigo: function (v) { return texto_(v, 30); }, nome: function (v) { return texto_(v, 120) || p.nome; }, descricao: function (v) { return texto_(v, 500); },
    categoria: function (v) { return texto_(v, 60); }, tipo: function (v) { return texto_(v, 30); }, unidade: function (v) { return texto_(v, 12); },
    preco: function (v) { return arred_(v, 2); }, custo: function (v) { return v == null || v === '' ? null : arred_(v, 4); },
    margemMinima: function (v) { return v == null || v === '' ? null : Number(v); }, controla: function (v) { return v !== false; },
    minimo: function (v) { return arred_(v, 3); }, barras: function (v) { return texto_(v, 40); }, ativo: function (v) { return v !== false; },
  };
  Object.keys(x).forEach(function (k) { if (conv[k]) alterar_(c.produtos, p, k, conv[k](x[k])); });
}

function lancamento_(c, l) {
  if (!l || !l.id || !(l.valor > 0)) throw new Error('Lançamento sem valor.');
  const novo = {
    id: l.id, tipo: l.tipo === 'Entrada' ? 'Entrada' : 'Saída', categoria: texto_(l.categoria, 60), descricao: texto_(l.descricao, 200), valor: arred_(l.valor, 2),
    vencimento: texto_(l.vencimento, 10), pago: !!l.pago, pagoEm: l.pago ? texto_(l.pagoEm || l.vencimento, 10) : '', forma: texto_(l.forma, 40), obs: texto_(l.obs, 300),
    origem: texto_(l.origem, 80), caixa: texto_(l.caixa, 60),
  };
  upsert_(c.financeiro, novo);
}
function caixa_(c, x) {
  if (!x || !x.id || !x.abertura) throw new Error('Caixa sem abertura.');
  conferirTamanho_(x, 'Caixa');
  const atual = c.caixas.porId[x.id];
  if (atual) { atual.doc = x; atual.mudou = true; return; }
  const novo = { id: x.id, doc: x };
  c.caixas.lista.push(novo);
  c.caixas.porId[x.id] = novo;
}
function config_(c, campos) {
  Object.keys(campos || {}).forEach(function (k) {
    if (!(k in c.config.linhas)) return;
    c.config.valores[k] = CONFIG_NUMERO[k] ? numero_(campos[k]) || 0 : texto_(campos[k], 300);
    mudar_(c.config.t, c.config.linhas[k], 'valor', CONFIG_NUMERO[k] ? String(c.config.valores[k]).replace('.', ',') : c.config.valores[k]);
  });
}
function lista_(tab, lista, conv) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('Lista vazia.');
  tab.lista = lista.map(conv).filter(function (x) { return x.nome; });
  tab.trocada = true;
}

/* Carga inicial: um aparelho que já vinha sendo usado sozinho manda tudo o que tem.
   Os saldos vêm prontos, então nada aqui mexe no estoque. */
function importar_(c, op) {
  (op.produtos || []).forEach(function (p) {
    if (c.produtos.porId[p.id] || !texto_(p.nome, 120)) return;
    const novo = Object.assign({}, p, { nome: texto_(p.nome, 120) });
    delete novo.linha;
    c.produtos.lista.push(novo);
    c.produtos.porId[p.id] = novo;
  });
  (op.vendas || []).forEach(function (v) {
    conferirVenda_(v);
    if (!jaExiste_(c, 'vendas', v.id, true)) c.importadas.vendas.push({ doc: v });
  });
  (op.movimentos || []).forEach(function (m) { if (m.id && !jaExiste_(c, 'movimentos', m.id, true)) c.importadas.movimentos.push({ doc: m }); });
  (op.financeiro || []).forEach(function (l) { lancamento_(c, l); });
  (op.caixas || []).forEach(function (x) { caixa_(c, x); });
  if (op.formas) executar_(c, { op: 'formas', lista: op.formas });
  if (op.categorias) executar_(c, { op: 'categorias', lista: op.categorias });
  if (op.config) config_(c, op.config);
}

/* Evita gravar a mesma venda duas vezes quando a resposta anterior se perdeu no caminho */
function jaExiste_(c, aba, id, reenvio) {
  if (!c.vistos[aba]) {
    const t = cabecalho_(c.ss, aba);
    const n = Math.min(300, Math.max(0, t.ultima - 1));
    c.vistos[aba] = { t: t, tudo: n === t.ultima - 1, ids: {} };
    if (n) t.sh.getRange(t.ultima - n + 1, t.pos._id + 1, n, 1).getValues().forEach(function (l) { c.vistos[aba].ids[l[0]] = true; });
  }
  const v = c.vistos[aba];
  if (reenvio && !v.tudo) {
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
  const s = { controla: 1, ativo: 1 };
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

/* ======================= leitura das abas editáveis ======================= */

/* Lê os produtos e completa o que a pessoa deixou em branco. Quem cola só nome e preço
   ganha código, unidade e identificação na primeira sincronização. */
function lerProdutos_(c) {
  const t = tabela_(c.ss, 'produtos');
  const r = { t: t, lista: [], porId: {}, excluidas: [] };
  const semCodigo = [];
  t.linhas.forEach(function (l, k) {
    const v = function (id) { return l[t.pos[id]]; };
    const nome = texto_(v('nome'), 120);
    if (!nome) return;
    const linha = k + 2;
    const p = {
      id: texto_(v('_id'), 60), codigo: texto_(v('codigo'), 30), nome: nome, descricao: texto_(v('descricao'), 500), categoria: texto_(v('categoria'), 60),
      tipo: tipoProduto_(v('tipo')), unidade: unidade_(v('unidade')), preco: arred_(numero_(v('preco')) || 0, 2), custo: nulo_(numero_(v('custo')), 4),
      margemMinima: nulo_(porcento_(t, linha, 'margemMinima', 1), 2), minimo: arred_(numero_(v('minimo')) || 0, 3), barras: texto_(v('barras'), 40), ativo: sim_(v('ativo'), true),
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
  return UNIDADES[s.toLowerCase().replace(/\.$/, '')] || s || 'un';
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
    margemMinima: p.margemMinima, controla: p.controla, estoque: p.estoque, minimo: p.minimo, barras: p.barras, ativo: p.ativo, contado: p.contado || '',
  };
}

/* Despesa digitada direto na planilha: basta o valor. Número negativo vira saída. */
function lerFinanceiro_(c) {
  const t = tabela_(c.ss, 'financeiro');
  const r = { t: t, lista: [], porId: {}, excluidas: [] };
  const tipos = {};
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
  const r = { t: t, lista: [], porId: {}, excluidas: [] };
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
    r.valores[chave] = chave === 'margemMinima' ? porcento_(t, k + 2, 'valor', 1) || 0 : CONFIG_NUMERO[chave] ? numero_(bruto) || 0 : chave === 'saldoData' ? data_(bruto, c.fuso) : texto_(bruto, 300);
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

function gravar_(c, vendas, movs) {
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
      margem: margem_(p.preco, p.custo), margemMinima: p.margemMinima, controla: p.controla ? 'Sim' : 'Não', estoque: p.controla ? p.estoque : '', minimo: p.minimo, barras: p.barras,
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

  [P, F].forEach(function (tab) {
    if (!tab.excluidas.length) return;
    const t = /** @type {Tabela} */ (tab.t);
    t.ultima = t.sh.getLastRow();
    apagar_(t, linhasOnde_(coluna_(t, '_id'), function (id) { return tab.excluidas.indexOf(id) >= 0; }));
  });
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
  return v.liberada ? 'Desconto abaixo da margem, liberado pela gerência' : '';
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
/* Data digitada como data, como "28/12/2026" ou como "2026-12-28" */
function data_(v, fuso) {
  if (ehData_(v)) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, fuso, 'yyyy-MM-dd');
  const s = texto_(v, 20);
  let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
  if (m) return m[0];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function paraData_(txt, fuso) {
  return txt ? Utilities.parseDate(txt + 'T12:00:00', fuso, "yyyy-MM-dd'T'HH:mm:ss") : '';
}
