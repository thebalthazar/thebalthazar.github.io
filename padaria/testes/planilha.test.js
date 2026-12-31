/* Testa o script da planilha (planilha/Codigo.gs) no simulador */
"use strict";
const test = require("node:test");
const igual = require("node:assert/strict");
const { criarPlanilha } = require("./planilha-simulada.js");
require("../assets/util.js");
require("../assets/regras.js");
require("../assets/sincronia.js");
const R = globalThis.Padaria.regras;

const CHAVE = "chave-de-teste";
let n = 0;
const op = (o) => Object.assign({ id: "op" + ++n }, o);
const pedir = (s, ops, extra) => s.enviar(Object.assign({ chave: CHAVE, aparelho: { id: "a1", nome: "Balcão" }, ops: ops || [], cursor: 0 }, extra));
function pronta(op) { const s = criarPlanilha(op); s.instalar(); return s; }
const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);
function venda(itens, data, op) {
  const f = R.fechar(itens, (op || {}).desconto);
  return R.montarVenda(Object.assign({ id: "v" + ++n, numero: "A-" + n, data, itens, pagamentos: [R.pagamento(forma("Pix"), f.total, data.slice(0, 10))] }, op));
}
const prod = (s, id) => pedir(s).tabelas.produtos.dados.find((p) => p.id === id);

test("instalar cria as abas, remove a aba vazia e pode rodar de novo", () => {
  const s = criarPlanilha();
  s.instalar();
  const nomes = s.pasta.getSheets().map((a) => a.nome);
  igual.deepEqual(nomes, ["Produtos", "Financeiro", "Vendas", "Itens vendidos", "Encomendas", "Movimentos", "Caixa", "Alterações", "Clientes", "Formas de pagamento", "Categorias", "Configurações", "Funcionários", "Conferência"]);
  igual.equal(s.pasta.local, "pt_BR");
  const antes = JSON.stringify(s.pasta.abas.map((a) => a.dados));
  s.instalar();
  igual.equal(JSON.stringify(s.pasta.abas.map((a) => a.dados)), antes);
  igual.ok(s.pasta.getSheetByName("Vendas").protegida && s.pasta.getSheetByName("Alterações").protegida);
  igual.deepEqual(s.pasta.getSheets().filter((a) => a.oculta).map((a) => a.nome), ["Conferência"]);
  igual.equal(s.linhas("Formas de pagamento").length, 6);
});

test("as listas iniciais da planilha são as mesmas do aplicativo", () => {
  const r = pedir(pronta());
  igual.deepEqual(r.tabelas.formas.dados, R.FORMAS_PADRAO);
  igual.deepEqual(r.tabelas.categorias.dados, R.CATEGORIAS_PADRAO);
  igual.deepEqual(r.tabelas.config.dados, R.CONFIG_PADRAO);
});

test("chave errada não lê nem grava", () => {
  const s = pronta();
  const r = s.enviar({ chave: "outra", ops: [op({ op: "produto", alvo: "p1", campos: { nome: "X" } })] });
  igual.equal(r.ok, false);
  igual.equal(r.erro, "chave");
  igual.equal(r.tabelas, undefined);
  igual.equal(s.linhas("Produtos").length, 0);
  igual.equal(s.enviar("isto não é json").ok, false);
});

test("sem chave no código, instalar cria uma e só ela serve", () => {
  const s = criarPlanilha({ chave: null });
  igual.equal(s.enviar({ chave: "TROQUE-ESTA-CHAVE", ops: [] }).erro, "chave");
  s.instalar();
  igual.equal(s.enviar({ chave: "TROQUE-ESTA-CHAVE", ops: [] }).erro, "chave");
  igual.equal(s.enviar({ chave: s.propriedades.chave, ops: [] }).ok, true);
});

test("lista colada à mão: só produto, descrição e preço já funciona", () => {
  const s = pronta();
  s.digitar("Produtos", 2, { Produto: "Pão francês", "Descrição": "Assado a cada hora", "Preço": "19,90", Unidade: "kg" });
  s.digitar("Produtos", 3, { Produto: "Leite 1 L", "Preço": "6,50", Custo: "5,20", Estoque: "24" });
  s.digitar("Produtos", 5, { Produto: "Farinha", Tipo: "insumo", Custo: "4,1", Unidade: "kg" });
  const r = pedir(s);
  const [pao, leite, farinha] = r.tabelas.produtos.dados;
  igual.equal(pao.preco, 19.9);
  igual.equal(pao.descricao, "Assado a cada hora");
  igual.equal(pao.codigo, "1");
  igual.equal(pao.controla, false); // sem saldo digitado, não controla
  igual.equal(pao.custo, null);
  igual.equal(leite.controla, true);
  igual.equal(leite.estoque, 24);
  igual.equal(farinha.tipo, "Insumo");
  igual.equal(new Set(r.tabelas.produtos.dados.map((p) => p.id)).size, 3);
  igual.equal(s.linhas("Produtos")[1]["Margem %"], 20);
  igual.deepEqual(r.movimentos.map((m) => [m.tipo, m.nome, m.qtd]), [["Saldo inicial", "Leite 1 L", 24]]);
  /* nada muda na segunda leitura */
  const r2 = pedir(s, [], { cursor: r.cursor, marcas: Object.fromEntries(Object.entries(r.tabelas).map(([k, v]) => [k, v.marca])) });
  igual.deepEqual(r2.tabelas, {});
  igual.deepEqual(r2.movimentos, []);
});

test("300 produtos colados de uma vez", () => {
  const s = pronta();
  for (let k = 0; k < 300; k++) s.digitar("Produtos", k + 2, { Produto: "Produto " + k, "Preço": String(k + 1) + ",50" });
  const antes = s.chamadas;
  const r = pedir(s);
  igual.equal(r.tabelas.produtos.dados.length, 300);
  igual.equal(new Set(r.tabelas.produtos.dados.map((p) => p.codigo)).size, 300);
  igual.ok(s.chamadas - antes < 80, "gravou célula por célula: " + (s.chamadas - antes) + " chamadas");
});

test("preço mudado na planilha chega ao aplicativo e a margem se recalcula na hora", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Sonho", preco: 8, custo: 3 } })]);
  igual.equal(s.linhas("Produtos")[0]["Margem %"], 62.5);
  s.digitar("Produtos", 2, { "Preço": "10" });
  igual.equal(s.linhas("Produtos")[0]["Margem %"], 70);
  igual.equal(prod(s, "p1").preco, 10);
});

test("linha de produto copiada com a identificação junto ganha identificação própria", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Sonho", preco: 8, codigo: "7" } })]);
  s.digitar("Produtos", 3, Object.assign({}, s.linhas("Produtos")[0], { Produto: "Sonho recheado" }));
  const l = pedir(s).tabelas.produtos.dados;
  igual.equal(l.length, 2);
  igual.equal(l[0].id, "p1");
  igual.notEqual(l[1].id, "p1");
});

test("venda baixa o estoque, aparece nas abas e não se repete no reenvio", () => {
  const s = pronta();
  pedir(s, [
    op({ op: "produto", alvo: "p1", campos: { nome: "Pão francês", unidade: "kg", preco: 20, custo: 8 } }),
    op({ op: "estoque", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "p1", contado: 10 }] }),
  ]);
  const v = venda([{ p: "p1", nome: "Pão francês", un: "kg", preco: 20, custo: 8, qtd: 1.255 }], "2026-12-01T23:30:00", { operador: "Ana", desconto: 0.1 });
  const o = op({ op: "venda", venda: v });
  let r = pedir(s, [o]);
  igual.deepEqual(r.feitas, [o.id]);
  igual.equal(prod(s, "p1").estoque, 8.745);
  r = pedir(s, [Object.assign({ reenvio: true }, o)]);
  igual.deepEqual(r.feitas, [o.id]);
  igual.equal(prod(s, "p1").estoque, 8.745);
  const linha = s.linhas("Vendas");
  igual.equal(linha.length, 1);
  igual.equal(linha[0].Total, 25);
  igual.equal(linha[0]["Margem R$"], 14.96);
  igual.equal(linha[0].Pagamento, "Pix");
  igual.equal(linha[0].Itens, "1,255 kg Pão francês");
  /* 23h30 em São Paulo continua sendo dia 1, mesmo com o computador em outro fuso */
  igual.equal(s.script.Utilities.formatDate(linha[0].Data, "America/Sao_Paulo", "yyyy-MM-dd'T'HH:mm:ss"), "2026-12-01T23:30:00");
  igual.equal(s.linhas("Itens vendidos").length, 1);
});

test("cancelar devolve o estoque uma única vez e marca venda e itens", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Leite", preco: 6, custo: 5 } }), op({ op: "estoque", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "p1", contado: 10 }] })]);
  const v = venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 4 }], "2026-12-01T08:00:00");
  const r1 = pedir(s, [op({ op: "venda", venda: v })]);
  const c = op({ op: "cancelar", venda: v.id, data: "2026-12-01T08:10:00", motivo: "Cliente desistiu", operador: "Ana", itens: v.itens });
  const r2 = pedir(s, [c], { cursor: r1.cursor });
  igual.equal(r2.vendas.length, 1);
  igual.equal(r2.vendas[0].situacao, "cancelada");
  igual.equal(prod(s, "p1").estoque, 10);
  pedir(s, [Object.assign({ reenvio: true }, c)]);
  igual.equal(prod(s, "p1").estoque, 10);
  igual.equal(s.linhas("Vendas")[0]["Situação"], "Cancelada");
  igual.equal(s.linhas("Vendas")[0]["Observação"], "Cancelada em 01/12 08:10: Cliente desistiu");
  igual.equal(s.linhas("Itens vendidos")[0]["Situação"], "Cancelada");
  /* venda e cancelamento no mesmo envio */
  const w = venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 1 }], "2026-12-01T09:00:00");
  pedir(s, [op({ op: "venda", venda: w }), op({ op: "cancelar", venda: w.id, data: "2026-12-01T09:01:00", itens: w.itens })]);
  igual.equal(prod(s, "p1").estoque, 10);
  igual.equal(s.linhas("Vendas")[1]["Situação"], "Cancelada");
});

test("compra refaz o custo médio; perda e contagem ficam registradas", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Farinha", tipo: "Insumo", unidade: "kg", custo: 4 } }), op({ op: "estoque", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "p1", contado: 50 }] })]);
  pedir(s, [op({ op: "estoque", tipo: "Compra", data: "2026-12-02T06:00:00", fornecedor: "Moinho", linhas: [{ id: "m2", p: "p1", qtd: 50, custo: 5 }] })]);
  igual.equal(prod(s, "p1").custo, 4.5);
  pedir(s, [op({ op: "estoque", tipo: "Perda", data: "2026-12-03T06:00:00", motivo: "Vencido", linhas: [{ id: "m3", p: "p1", qtd: 2.5 }] })]);
  pedir(s, [op({ op: "estoque", tipo: "Contagem", data: "2026-12-04T06:00:00", linhas: [{ id: "m4", p: "p1", contado: 90 }] })]);
  igual.equal(prod(s, "p1").estoque, 90);
  igual.deepEqual(s.linhas("Movimentos").map((m) => [m.Tipo, m.Quantidade, m.Saldo]), [["Saldo inicial", 50, 50], ["Compra", 50, 100], ["Perda", -2.5, 97.5], ["Contagem", -7.5, 90]]);
});

test("saldo digitado na planilha vira ajuste registrado, e venda anterior não desconta de novo", () => {
  const s = pronta({ relogio: () => Date.parse("2026-12-05T15:00:00Z") }); // 12h em São Paulo
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Leite", preco: 6, custo: 5 } }), op({ op: "estoque", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "p1", contado: 10 }] })]);
  s.digitar("Produtos", 2, { Estoque: "30" });
  const r = pedir(s);
  igual.equal(r.movimentos[r.movimentos.length - 1].tipo, "Ajuste na planilha");
  igual.equal(r.movimentos[r.movimentos.length - 1].qtd, 20);
  const antiga = venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 3 }], "2026-12-05T11:00:00");
  const nova = venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 2 }], "2026-12-05T13:00:00");
  pedir(s, [op({ op: "venda", venda: antiga }), op({ op: "venda", venda: nova })]);
  igual.equal(prod(s, "p1").estoque, 28);
  igual.equal(pedir(s).movimentos.length, 2);
});

test("despesa digitada à mão é completada", () => {
  const s = pronta({ relogio: () => Date.parse("2026-12-05T15:00:00Z") });
  s.digitar("Financeiro", 2, { Categoria: "Aluguel", Valor: "2.500,00", Vencimento: "10/12/2026", "Situação": "Pendente" });
  s.digitar("Financeiro", 3, { "Descrição": "Gás", Valor: "-120" });
  s.digitar("Financeiro", 4, { Categoria: "Outras receitas", Valor: "80,5", Vencimento: "01/12/2026" });
  const f = pedir(s).tabelas.financeiro.dados;
  igual.deepEqual(f.map((l) => [l.tipo, l.valor, l.vencimento, l.pago, l.pagoEm]), [
    ["Saída", 2500, "2026-12-10", false, ""], ["Saída", 120, "2026-12-05", true, "2026-12-05"], ["Entrada", 80.5, "2026-12-01", true, "2026-12-01"]]);
  igual.equal(new Set(f.map((l) => l.id)).size, 3);
  const id = f[0].id;
  pedir(s, [op({ op: "lancamento", lancamento: Object.assign({}, f[0], { pago: true, pagoEm: "2026-12-09" }) })]);
  igual.equal(s.linhas("Financeiro")[0]["Situação"], "Pago");
  pedir(s, [op({ op: "lancamento.excluir", alvo: id })]);
  igual.equal(pedir(s).tabelas.financeiro.dados.length, 2);
  igual.equal(s.linhas("Financeiro")[0]["Descrição"], "Gás");
});

test("data que não existe, digitada à mão: dia a mais vira o último do mês, e mês 13 não conta como data", () => {
  const s = pronta({ relogio: () => Date.parse("2026-12-05T15:00:00Z") });
  ["31/11/2026", "10/13/2026", "amanhã", "29/02/28", "5/1/2027", "2026-02-31"].forEach((v, k) => s.digitar("Financeiro", k + 2, { "Descrição": "Conta " + k, Valor: "10", Vencimento: v, "Situação": "Pendente" }));
  igual.deepEqual(pedir(s).tabelas.financeiro.dados.map((l) => l.vencimento), ["2026-11-30", "2026-12-05", "2026-12-05", "2028-02-29", "2027-01-05", "2026-02-28"]);
  /* vinda de um aparelho, é recusada sozinha: o resto da fila passa */
  const r = pedir(s, [op({ op: "caixa", caixa: { id: "c1", abertura: "2026-13-45T10:00:00", fundo: 10, movs: [] } }), op({ op: "caixa", caixa: { id: "c2", abertura: "2026-12-05T10:00:00", fundo: 10, movs: [] } })]);
  igual.deepEqual([r.ok, r.recusadas.length, r.feitas.length], [true, 1, 1]);
});

test("texto que começa com = não vira fórmula", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "=IMPORTXML(\"http://x\")", preco: 1, custo: 1, codigo: "0012", barras: "0789100010010" } }),
    op({ op: "lancamento", lancamento: { id: "f1", tipo: "Saída", valor: 1, descricao: "=1+1", vencimento: "2026-12-01", pago: true } }),
    op({ op: "venda", venda: venda([{ p: "p1", nome: "=2+2", un: "un", preco: 1, custo: 1, qtd: 1 }], "2026-12-01T08:00:00", { cliente: "=3" }) })]);
  igual.equal(s.formulas, 0);
  igual.equal(prod(s, "p1").codigo, "0012");
  igual.equal(prod(s, "p1").barras, "0789100010010");
});

test("operação defeituosa é recusada sem travar as outras", () => {
  const s = pronta();
  const boa = op({ op: "produto", alvo: "p1", campos: { nome: "Bolo", preco: 5 } });
  const r = pedir(s, [op({ op: "venda", venda: { id: "x" } }), op({ op: "nada" }), op({ op: "produto", alvo: "p2", campos: {} }), boa]);
  igual.equal(r.recusadas.length, 3);
  igual.deepEqual(r.feitas, [boa.id]);
});

test("cada aparelho recebe só o que é novo, em páginas", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Leite", preco: 6, custo: 5 } })]);
  const ops = [];
  for (let k = 0; k < 130; k++) ops.push(op({ op: "venda", venda: venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 1 }], "2026-12-0" + (1 + (k % 9)) + "T08:00:00") }));
  pedir(s, ops);
  s.ordenar("Vendas", "Total", false); // a pessoa ordenou a aba à mão
  s.ordenar("Vendas", "Data", false);
  const vistos = new Set();
  let cursor = 0, voltas = 0, r;
  do { r = pedir(s, [], { cursor, limite: 50, aparelho: { id: "a2", nome: "Celular" } }); r.vendas.forEach((v) => { igual.ok(!vistos.has(v.id)); vistos.add(v.id); }); cursor = r.cursor; voltas++; } while (r.mais && voltas < 10);
  igual.equal(vistos.size, 130);
  igual.equal(voltas, 3);
  igual.equal(pedir(s, [], { cursor }).vendas.length, 0);
  igual.deepEqual(r.aparelhos.map((a) => a.letra), ["A", "B"]);
  /* histórico limitado: só a partir de 5/12 */
  let q = 0; cursor = 0;
  do { r = pedir(s, [], { cursor, limite: 50, desde: "2026-12-05" }); q += r.vendas.filter((v) => v.data >= "2026-12-05").length; igual.equal(r.vendas.filter((v) => v.data < "2026-12-05").length === 0 || !r.mais, true); cursor = r.cursor; } while (r.mais);
  igual.equal(q, ops.filter((o) => o.venda.data >= "2026-12-05").length);
});

test("coluna movida ou acrescentada pela pessoa não atrapalha", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Bolo", preco: 5, custo: 2 } })]);
  const a = s.pasta.getSheetByName("Produtos");
  a.insertColumnsAfter(2, 1);
  a.dados[0][2] = "Prateleira";
  a.dados[1][2] = "B3";
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { preco: 6 } }), op({ op: "produto", alvo: "p2", campos: { nome: "Torta", preco: 9 } })]);
  const l = s.linhas("Produtos");
  igual.equal(l[0].Prateleira, "B3");
  igual.equal(l[0]["Preço"], 6);
  igual.equal(l[1].Produto, "Torta");
  igual.equal(l[1].Prateleira, "");
});

test("coluna apagada é avisada e o instalar repõe", () => {
  const s = pronta();
  const a = s.pasta.getSheetByName("Produtos");
  a.deleteColumns(s.titulos("Produtos").indexOf("Custo") + 1, 1);
  const r = pedir(s);
  igual.equal(r.erro, "abas");
  igual.match(r.mensagem, /Custo/);
  s.instalar();
  igual.equal(pedir(s).ok, true);
});

test("carga inicial de um aparelho que já era usado sozinho não mexe no saldo", () => {
  const s = pronta();
  const v = venda([{ p: "p1", nome: "Leite", un: "un", preco: 6, custo: 5, qtd: 2 }], "2026-11-01T08:00:00");
  const carga = op({ op: "importar", produtos: [Object.assign(R.produtoVazio("p1"), { nome: "Leite", codigo: "10", preco: 6, custo: 5, estoque: 17, contado: "2026-10-01T06:00:00" })], vendas: [v],
    movimentos: [{ id: "m1", data: "2026-10-01T06:00:00", tipo: "Saldo inicial", p: "p1", nome: "Leite", un: "un", qtd: 19, custo: 5, saldo: 19 }], config: { nome: "Padaria do Zé", margemMinima: 25.5 } });
  igual.deepEqual(pedir(s, [carga]).recusadas, []);
  pedir(s, [Object.assign({ reenvio: true }, carga)]);
  const r = pedir(s);
  igual.equal(r.tabelas.produtos.dados.length, 1);
  igual.equal(r.tabelas.produtos.dados[0].estoque, 17);
  igual.equal(r.tabelas.config.dados.nome, "Padaria do Zé");
  igual.equal(r.tabelas.config.dados.margemMinima, 25.5);
  igual.equal(r.vendas.length, 1);
  igual.equal(r.movimentos.length, 1);
});

/* ---- a pessoa mexe na planilha no meio de uma sincronização ---- */
function comTresProdutos() {
  const s = pronta();
  pedir(s, ["p1", "p2", "p3"].map((id, k) => op({ op: "produto", alvo: id, campos: { nome: ["Pão", "Leite", "Bolo"][k], preco: 10, custo: 4 } })));
  pedir(s, [op({ op: "estoque", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "p1", contado: 100 }, { id: "m2", p: "p2", contado: 200 }, { id: "m3", p: "p3", contado: 300 }] })]);
  return s;
}
const saldos = (s) => Object.fromEntries(pedir(s).tabelas.produtos.dados.map((p) => [p.nome, p.estoque]));
const vende = (id, qtd) => op({ op: "venda", venda: venda([{ p: id, nome: "x", un: "un", preco: 10, custo: 4, qtd }], "2026-12-01T08:00:00") });

test("ordenar a aba no meio da sincronização não troca o saldo de produto", () => {
  const s = comTresProdutos();
  s.entre = () => s.ordenar("Produtos", "Produto");
  pedir(s, [vende("p1", 1)]);
  igual.deepEqual(s.linhas("Produtos").map((l) => [l.Produto, l.Estoque]), [["Bolo", 300], ["Leite", 200], ["Pão", 99]]);
  igual.deepEqual(saldos(s), { "Pão": 99, Leite: 200, Bolo: 300 });
});

test("linha inserida no meio da sincronização também não", () => {
  const s = comTresProdutos();
  s.entre = () => { s.pasta.getSheetByName("Produtos").insertRowsAfter(1, 1); s.digitar("Produtos", 2, { Produto: "Sonho", "Preço": "7" }); };
  pedir(s, [vende("p2", 5), op({ op: "produto.excluir", alvo: "p3" })]);
  igual.deepEqual(saldos(s), { Sonho: 0, "Pão": 100, Leite: 195 });
});

test("preço digitado no mesmo instante da venda fica como a pessoa deixou", () => {
  const s = comTresProdutos();
  s.entre = () => s.digitar("Produtos", 2, { "Preço": "12", Estoque: "50" });
  pedir(s, [vende("p1", 1), op({ op: "produto", alvo: "p1", campos: { preco: 11, categoria: "Pães" } })]);
  const p = prod(s, "p1");
  igual.equal(p.preco, 12);
  igual.equal(p.categoria, "Pães");
  igual.equal(p.estoque, 50);
  igual.equal(s.linhas("Produtos")[0].Preço, 12);
});

test("produto novo digitado enquanto o aplicativo cria outro não é sobrescrito", () => {
  const s = comTresProdutos();
  s.entre = () => s.digitar("Produtos", 5, { Produto: "Torta", "Preço": "9" });
  pedir(s, [op({ op: "produto", alvo: "p9", campos: { nome: "Sonho", preco: 8 } })]);
  igual.deepEqual(pedir(s).tabelas.produtos.dados.map((p) => p.nome), ["Pão", "Leite", "Bolo", "Torta", "Sonho"]);
});

test("só as células mudadas são gravadas: fórmula em outra linha fica intacta", () => {
  const s = pronta();
  const ids = Array.from({ length: 60 }, (_, k) => "p" + k);
  pedir(s, ids.map((id) => op({ op: "produto", alvo: id, campos: { nome: "Item " + id, preco: 10, custo: 4 } })));
  s.tocadas = [];
  pedir(s, ids.filter((_, k) => k % 3 === 0).map((id) => op({ op: "produto", alvo: id, campos: { preco: 12 } })));
  const precos = s.tocadas.filter((x) => /^Produtos!\d+:Preço$/.test(x)).map((x) => +/!(\d+)/.exec(x)[1]);
  igual.deepEqual(precos.sort((a, b) => a - b), ids.map((_, k) => k).filter((k) => k % 3 === 0).map((k) => k + 2));
});

/* Um lote com tudo que mexe em saldo, para derrubar o Google em cada passo dele */
function lote() {
  const antiga = venda([{ p: "p1", nome: "Pão", un: "un", preco: 10, custo: 4, qtd: 7 }], "2026-12-01T07:00:00");
  const nova = venda([{ p: "p1", nome: "Pão", un: "un", preco: 10, custo: 4, qtd: 3 }, { p: "p2", nome: "Leite", un: "un", preco: 10, custo: 4, qtd: 2 }], "2026-12-01T08:00:00");
  return {
    antes: [op({ op: "venda", venda: antiga })],
    ops: [
      op({ op: "venda", venda: nova }),
      op({ op: "cancelar", venda: antiga.id, data: "2026-12-01T08:05:00", motivo: "Troca", itens: antiga.itens }),
      op({ op: "produto", alvo: "p7", campos: { codigo: "50", nome: "Sonho", preco: 8, custo: 3 } }), // o aplicativo sempre manda o código
      op({ op: "estoque", tipo: "Compra", data: "2026-12-01T09:00:00", linhas: [{ id: "c1", p: "p2", qtd: 200, custo: 5 }, { id: "c2", p: "p7", qtd: 40, custo: 2.5 }] }),
      op({ op: "estoque", tipo: "Contagem", data: "2026-12-01T10:00:00", linhas: [{ id: "c3", p: "p3", contado: 290 }] }),
      op({ op: "produto.excluir", alvo: "p4" }),
      op({ op: "lancamento", lancamento: { id: "f1", tipo: "Saída", valor: 1200, categoria: "Fornecedores", vencimento: "2026-12-10", pago: false } }),
      op({ op: "formas", lista: [{ nome: "Dinheiro", tipo: "Dinheiro", taxa: 0, prazo: 0, ativa: true }] }),
    ],
  };
}
function comLote(l, falhas) {
  n = 5000; // mesmos identificadores em todas as voltas, para poder comparar
  const s = comTresProdutos();
  pedir(s, [op({ op: "produto", alvo: "p4", campos: { nome: "Velho", preco: 1 } })].concat(l.antes));
  let reenvio = false, tentativas = 0, r;
  do {
    s.passos = 0;
    s.pararEm = falhas[tentativas] || 0;
    r = pedir(s, l.ops.map((o) => Object.assign({}, o, reenvio ? { reenvio: true } : {})));
    reenvio = true;
  } while (!r.ok && ++tentativas < 5);
  igual.equal(r.ok, true, r.mensagem);
  igual.deepEqual(r.recusadas, []);
  s.pararEm = 0;
  return s;
}
/* o que importa comparar: tudo que se lê nas abas, menos a numeração interna */
function retrato(s) {
  const semSeq = (nome) => s.linhas(nome).map((l) => { const o = Object.assign({}, l); delete o._seq; return o; });
  return ["Produtos", "Financeiro", "Vendas", "Itens vendidos", "Movimentos", "Formas de pagamento"].flatMap((aba) => semSeq(aba).map((l, k) => aba + "!" + (k + 2) + " " + JSON.stringify(l)));
}
function mesmoRetrato(s, esperado, quando) {
  const r = retrato(s);
  const k = Array.from({ length: Math.max(r.length, esperado.length) }, (_, i) => i).find((i) => r[i] !== esperado[i]);
  if (k !== undefined) igual.fail(quando + "\n  veio:     " + r[k] + "\n  esperado: " + esperado[k]);
}

test("queda do Google em qualquer ponto da gravação: o reenvio chega ao mesmo resultado", () => {
  const l = lote();
  const certo = comLote(l, []);
  const passos = certo.passos;
  igual.ok(passos > 20, "passos: " + passos);
  igual.deepEqual(saldos(certo), { "Pão": 97, Leite: 398, Bolo: 290, Sonho: 40 });
  const esperado = retrato(certo);
  for (let k = 1; k <= passos; k++) {
    const s = comLote(l, [k]);
    mesmoRetrato(s, esperado, "queda no passo " + k);
    igual.equal(s.propriedades.desfazer, "0");
  }
});

test("duas quedas seguidas, a segunda durante o desfazer", () => {
  const l = lote();
  const certo = comLote(l, []);
  const esperado = retrato(certo);
  for (let k = 3; k <= certo.passos; k++) for (let j = 1; j <= 30; j++) mesmoRetrato(comLote(l, [k, j]), esperado, "quedas em " + k + " e " + j);
});

test("gravação interrompida que não dá para desfazer não prende a planilha: ela avisa em Alterações e segue", () => {
  const l = lote(), certo = comLote(l, []), ruins = [(x) => { x.antes.vendas = [["v1", "{}"]]; x.antes.vendas[0][0] = l.antes[0].venda.id; }, (x) => { x.antes.vendas = [[l.antes[0].venda.id, "{"]]; }, () => "{", (x) => { delete x.novos; }];
  ruins.forEach((estraga, caso) => {
    n = 5000;
    const s = comTresProdutos();
    pedir(s, [op({ op: "produto", alvo: "p4", campos: { nome: "Velho", preco: 1 } })].concat(l.antes));
    s.passos = 0;
    s.pararEm = Math.round(certo.passos / 2);
    igual.equal(pedir(s, l.ops).ok, false);
    s.pararEm = 0;
    const pedacos = Number(s.propriedades.desfazer);
    igual.ok(pedacos > 0);
    const nota = JSON.parse(Array.from({ length: pedacos }, (_, k) => s.propriedades["desfazer" + k]).join("")), texto = estraga(nota) || JSON.stringify(nota);
    Object.assign(s.propriedades, { desfazer: "1", desfazer0: texto });
    const outro = pedir(s, [], { aparelho: { id: "a2", nome: "Cozinha" } });
    igual.equal(outro.ok, true, "caso " + caso + ": " + outro.mensagem);
    igual.equal(s.propriedades.desfazer, "0");
    const avisos = () => s.linhas("Alterações").filter((x) => x["Ação"] === "Avisou").map((x) => [x.Quem, x["O que"], x.Qual]);
    igual.deepEqual(avisos(), [["Planilha", "Estoque", "Uma gravação parou no meio e não pôde ser desfeita"]]);
    /* o aparelho que caiu reenvia, e nada entra duas vezes */
    const r = pedir(s, l.ops.map((o) => Object.assign({}, o, { reenvio: true })));
    igual.equal(r.ok, true, r.mensagem);
    const ids = s.linhas("Vendas").map((x) => x._id);
    igual.equal(new Set(ids).size, ids.length);
    igual.equal(avisos().length, 1);
  });
});

test("última linha de produto pode ser excluída", () => {
  const s = pronta();
  pedir(s, [op({ op: "produto", alvo: "p1", campos: { nome: "Bolo", preco: 5 } })]);
  s.pasta.getSheetByName("Produtos").maxL = 2;
  pedir(s, [op({ op: "produto.excluir", alvo: "p1" })]);
  igual.equal(pedir(s).tabelas.produtos.dados.length, 0);
});

test("lista de formas trocada pelo aplicativo substitui a da planilha", () => {
  const s = pronta();
  const lista = [{ nome: "Dinheiro", tipo: "Dinheiro", taxa: 0, prazo: 0, ativa: true }, { nome: "Crédito", tipo: "Cartão", taxa: 3.49, prazo: 30, ativa: true }];
  pedir(s, [op({ op: "formas", lista })]);
  igual.deepEqual(pedir(s).tabelas.formas.dados, lista);
  igual.equal(s.linhas("Formas de pagamento").length, 2);
});

test("linha de configuração apagada volta com o padrão, sem perder as outras", () => {
  const s = pronta();
  pedir(s, [op({ op: "config", campos: { nome: "Padaria do Zé", margemMinima: 42.5 } })]);
  s.pasta.getSheetByName("Configurações").deleteRow(5); // CNPJ
  const c = pedir(s, [op({ op: "config", campos: { cnpj: "12.345.678/0001-90" } })]).tabelas.config.dados;
  igual.equal(c.nome, "Padaria do Zé");
  igual.equal(c.margemMinima, 42.5);
  igual.equal(pedir(s).tabelas.config.dados.cnpj, "12.345.678/0001-90");
});

test("planilha ocupada pede para tentar de novo", () => {
  const s = pronta();
  s.ocupada = true;
  igual.equal(pedir(s).erro, "ocupada");
});

for (const porcento of ["muda", "fica"]) {
  test("porcentagem digitada com ou sem o sinal vale o mesmo (formato da célula " + porcento + ")", () => {
    const s = pronta({ porcento });
    pedir(s, ["Sonho", "Torta", "Bolo"].map((nome, k) => op({ op: "produto", alvo: "p" + k, campos: { nome, preco: 10, custo: 4 } })));
    s.digitar("Produtos", 2, { "Margem mínima %": "40%" });
    s.digitar("Produtos", 3, { "Margem mínima %": "35,5" });
    s.digitar("Produtos", 4, { "Margem mínima %": "7,5%" });
    s.digitar("Formas de pagamento", 3, { "Taxa %": "0,99%" });
    s.digitar("Formas de pagamento", 4, { "Taxa %": "0,99" });
    s.digitar("Formas de pagamento", 5, { "Taxa %": "4,98%" });
    s.digitar("Configurações", 7, { Valor: "42%" });
    for (let k = 0; k < 2; k++) { // na segunda leitura já está escrito por extenso
      const t = pedir(s).tabelas;
      igual.deepEqual(t.produtos.dados.map((p) => p.margemMinima), [40, 35.5, 7.5]);
      igual.deepEqual(t.formas.dados.slice(1, 4).map((f) => f.taxa), [0.99, 0.99, 4.98]);
      igual.equal(t.config.dados.margemMinima, 42);
    }
    igual.deepEqual(s.linhas("Produtos").map((p) => p["Margem mínima %"]), [40, 35.5, 7.5]);
    igual.deepEqual(s.linhas("Formas de pagamento").slice(1, 4).map((f) => f["Taxa %"]), [0.99, 0.99, 4.98]);
    const f = (aba, l, titulo) => s.pasta.getSheetByName(aba).getRange(l, s.titulos(aba).indexOf(titulo) + 1).getNumberFormat();
    igual.equal(f("Produtos", 2, "Margem mínima %"), '0.0"%"');
    igual.equal(f("Formas de pagamento", 5, "Taxa %"), '0.00"%"');
    /* a margem calculada não herda o formato de quem digitou por cima dela */
    s.digitar("Produtos", 2, { "Margem %": "60%" });
    s.digitar("Produtos", 2, { "Preço": "8" });
    pedir(s);
    igual.equal(s.linhas("Produtos")[0]["Margem %"], 50);
    igual.equal(f("Produtos", 2, "Margem %"), '0.0"%"');
    /* lista trocada pelo aplicativo também volta ao formato da aba */
    s.digitar("Formas de pagamento", 6, { "Taxa %": "8%" });
    pedir(s, [op({ op: "formas", lista: [{ nome: "Pix", tipo: "Pix", taxa: 1.5, prazo: 0, ativa: true }, { nome: "Vale", tipo: "Vale", taxa: 6, prazo: 30, ativa: true }] })]);
    igual.deepEqual(pedir(s).tabelas.formas.dados.map((x) => x.taxa), [1.5, 6]);
    igual.equal(f("Formas de pagamento", 3, "Taxa %"), '0.00"%"');
  });
}

test("unidade escrita por extenso vira a do aplicativo, que pede o peso em quilo", () => {
  const s = pronta();
  ["Quilo", "Kg.", "LITROS", "und", "Dúzia", "bandeja", ""].forEach((u, k) => s.digitar("Produtos", k + 2, { Produto: "Item " + k, "Preço": "10", Unidade: u }));
  const certas = ["kg", "kg", "L", "un", "dz", "bandeja", "un"];
  igual.deepEqual(pedir(s).tabelas.produtos.dados.map((p) => p.unidade), certas);
  igual.deepEqual(s.linhas("Produtos").map((p) => p.Unidade), certas);
});

test("o menu da planilha mostra o endereço que o aplicativo usa de verdade", () => {
  const s = pronta(), certo = "https://script.google.com/macros/s/AKfycb_1-x/exec";
  s.script.mostrarConexao();
  igual.match(s.avisos.at(-1), /Gerenciar implantações/);
  igual.ok(!s.avisos.at(-1).includes("ERRADO"));
  pedir(s, [], { endereco: "https://exemplo.com/exec" });
  igual.equal(s.propriedades.endereco, undefined);
  pedir(s, [], { endereco: certo });
  s.script.mostrarConexao();
  igual.ok([certo, CHAVE, "Já tenho a planilha"].every((x) => s.avisos.at(-1).includes(x)));
  igual.ok(!s.avisos.at(-1).includes("#conectar=")); // código colado à mão, sem o endereço do aplicativo: não há como montar o convite
});

test("com o endereço do aplicativo no código, o menu dá o convite que o aplicativo entende", () => {
  const s = pronta({ aplicativo: "https://padaria-do-ze.netlify.app/" }), certo = "https://script.google.com/macros/s/AKfycb_1-x/exec";
  pedir(s, [], { endereco: certo });
  s.script.mostrarConexao();
  const convite = /https:\/\/padaria-do-ze\.netlify\.app\/#conectar=[\w-]+/.exec(s.avisos.at(-1));
  igual.ok(convite, s.avisos.at(-1));
  igual.deepEqual(globalThis.Padaria.lerConvite(convite[0]), { url: certo, chave: CHAVE });
});

test("registro que não cabe em uma célula é recusado sozinho, e o resto passa", () => {
  const s = pronta();
  const itens = Array.from({ length: 299 }, (_, k) => ({ p: "p" + k, nome: "Produto de nome bem comprido, com recheio e cobertura " + k, un: "un", preco: 2, custo: 1, qtd: 1, codigo: String(k), cat: "Confeitaria" }));
  const grande = op({ op: "venda", venda: venda(itens, "2026-12-01T10:00:00") }), normal = op({ op: "venda", venda: venda(itens.slice(0, 3), "2026-12-01T10:01:00") });
  const caixa = op({ op: "caixa", caixa: { id: "c1", abertura: "2026-12-01T06:00:00", aparelho: "Balcão", fundo: 0, movs: Array.from({ length: 900 }, () => ({ tipo: "Sangria", valor: 1, data: "2026-12-01T07:00:00", motivo: "Troco" })) } });
  const r = pedir(s, [grande, caixa, normal]);
  igual.equal(r.ok, true);
  igual.deepEqual(r.feitas, [normal.id]);
  igual.deepEqual(r.recusadas.map((x) => x.id), [grande.id, caixa.id]);
  igual.match(r.recusadas[0].motivo, /não cabe/);
  igual.equal(s.linhas("Vendas").length, 1);
});
