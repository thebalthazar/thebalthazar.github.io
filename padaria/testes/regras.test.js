/* Contas conferidas com valores calculados à mão. Rodar, na pasta padaria: node --test "testes/*.test.js" */
"use strict";
const test = require("node:test");
const igual = require("node:assert/strict");
require("../assets/util.js");
require("../assets/regras.js");
const { util: U, regras: R } = globalThis.Padaria;

const perto = (a, b, tol) => igual.ok(Math.abs(a - b) < (tol || 1e-6), a + " deveria ser " + b);
const PAO = { p: "pao", nome: "Pão francês", un: "kg", cat: "Pães", preco: 20, custo: 8, qtd: 0.345 };
const LEITE = { p: "leite", nome: "Leite 1 L", un: "un", cat: "Mercearia", preco: 6, custo: 5.4, qtd: 1, min: 8 };
const FORMA = Object.fromEntries(R.FORMAS_PADRAO.map((f) => [f.nome, Object.assign({}, f)]));
FORMA["Crédito"].taxa = 3.5;
FORMA["Débito"].taxa = 1.5;

let seq = 0;
function venda(itens, data, op) {
  op = op || {};
  const f = R.fechar(itens, op.desconto);
  return R.montarVenda({ id: "v" + ++seq, data, itens, desconto: op.desconto, caixa: op.caixa, pagamentos: op.pagamentos || [R.pagamento(FORMA[op.forma || "Pix"], f.total, U.dia(data), op.cliente)] });
}

test("arredondamento não herda erro binário", () => {
  igual.equal(U.r2(1.005), 1.01);
  igual.equal(U.r2(8.575), 8.58);
  igual.equal(U.r2(-1.005), -1.01);
  igual.equal(U.r2(0.1 + 0.2), 0.3);
  igual.equal(Object.is(U.r2(-0.001), 0), true);
});

test("números digitados no padrão brasileiro", () => {
  igual.equal(U.lerNumero("R$ 1.234,56"), 1234.56);
  igual.equal(U.lerNumero("12,5"), 12.5);
  igual.equal(U.lerNumero("12.5"), 12.5);
  igual.equal(U.lerNumero("1.250"), 1250);
  igual.equal(U.lerNumero("1.250", { peso: true }), 1.25);
  igual.equal(U.lerNumero("0.345"), 0.345);
  igual.equal(U.lerNumero("-3"), -3);
  igual.equal(U.lerNumero("abc"), null);
  igual.equal(U.lerNumero(""), null);
});

test("peso digitado: gramas sem vírgula, quilos com vírgula", () => {
  igual.equal(U.lerPeso("512"), 0.512);
  igual.equal(U.lerPeso("1250"), 1.25);
  igual.equal(U.lerPeso("0,512"), 0.512);
  igual.equal(U.lerPeso("1.250"), 1.25);
  igual.equal(U.lerPeso("50"), 0.05);
  igual.equal(U.lerPeso("2"), 2);
  igual.equal(U.lerPeso("2,"), 2);
  igual.equal(U.lerPeso(""), null);
});

test("datas: virada de mês, ano bissexto e horário de verão não deslocam o dia", () => {
  igual.equal(U.somaDias("2026-12-31", 1), "2027-01-01");
  igual.equal(U.somaDias("2028-02-28", 1), "2028-02-29");
  igual.equal(U.somaMeses("2026-01-31", 1), "2026-02-28");
  igual.equal(U.fimMes("2026-02-10"), "2026-02-28");
  igual.equal(U.diasEntre("2026-01-01", "2026-12-31"), 364);
  igual.equal(U.semana("2026-12-28"), 1);
});

test("margem é sobre o preço de venda", () => {
  igual.equal(R.margem(10, 4), 60);
  igual.equal(R.margem(10, null), null);
  igual.equal(R.margem(0, 4), null);
  igual.equal(R.precoParaMargem(4, 60), 10);
});

test("rateio fecha no centavo", () => {
  igual.deepEqual(R.ratear(10, [1, 1, 1]), [3.34, 3.33, 3.33]);
  igual.deepEqual(R.ratear(0.01, [5, 5]), [0.01, 0]);
  for (let k = 0; k < 500; k++) {
    const pesos = Array.from({ length: 1 + (k % 9) }, (_, i) => U.r2(((k * 37 + i * 91) % 997) / 7 + 0.01));
    const total = U.r2(U.soma(pesos) * ((k % 100) / 100));
    const partes = R.ratear(total, pesos);
    igual.equal(U.r2(U.soma(partes)), total);
    partes.forEach((p, i) => igual.ok(p >= 0 && p <= pesos[i] + 1e-9, "parte maior que o item"));
  }
});

test("fechamento da venda: peso, desconto do item e desconto geral", () => {
  // 0,345 kg x 20 = 6,90; leite 6,00; desconto geral 1,29 (10%)
  const f = R.fechar([PAO, LEITE], 1.29);
  igual.equal(f.subtotal, 12.9);
  igual.equal(f.total, 11.61);
  igual.deepEqual(f.linhas.map((l) => l.desc), [0.69, 0.6]);
  perto(f.custo, 0.345 * 8 + 5.4); // 2,76 + 5,40 = 8,16
  igual.equal(f.lucro, 3.45);
  perto(f.margem, (3.45 / 11.61) * 100, 1e-6);
});

test("item sem custo fica fora da margem, e não vira lucro de 100%", () => {
  const f = R.fechar([PAO, { p: "x", nome: "Sem custo", un: "un", preco: 10, custo: null, qtd: 1 }], 0);
  igual.equal(f.semCusto, 10);
  igual.equal(f.base, 6.9);
  perto(f.margem, 60);
});

test("controle de margem: só trava quando há desconto abaixo do mínimo", () => {
  igual.equal(R.controleMargem([PAO], 0, 30).nivel, "ok"); // 60%
  // leite tem 10% e o mínimo dele é 8%: preço de tabela passa
  igual.equal(R.controleMargem([LEITE], 0, 30).nivel, "ok");
  // sem o mínimo próprio, 10% fica abaixo de 30%, mas sem desconto apenas avisa
  igual.equal(R.controleMargem([Object.assign({}, LEITE, { min: null })], 0, 30).nivel, "abaixo");
  // 0,20 de desconto: (5,80 - 5,40) / 5,80 = 6,9% < 8%
  igual.equal(R.controleMargem([LEITE], 0.2, 30).nivel, "bloqueia");
  igual.equal(R.controleMargem([Object.assign({}, LEITE, { desc: 0.2 })], 0, 30).nivel, "bloqueia");
  // desconto no pão não trava enquanto ele fica acima de 30%: (6,90-2,76)/... até 2,95
  igual.equal(R.controleMargem([Object.assign({}, PAO, { desc: 2.95 })], 0, 30).nivel, "ok"); // 3,95: 30,1%
  igual.equal(R.controleMargem([Object.assign({}, PAO, { desc: 2.97 })], 0, 30).nivel, "bloqueia"); // 3,93: 29,8%
  igual.equal(R.controleMargem([Object.assign({}, PAO, { desc: 6.9 })], 0, 30).nivel, "bloqueia"); // de graça
});

test("desconto máximo é o maior que ainda passa", () => {
  const carrinhos = [[PAO], [LEITE], [PAO, LEITE], [Object.assign({}, PAO, { qtd: 2 }), Object.assign({}, LEITE, { qtd: 3 }), { p: "x", nome: "x", preco: 9.9, custo: null, qtd: 1 }]];
  carrinhos.forEach((c) => {
    const d = R.descontoMaximo(c, 30);
    igual.notEqual(R.controleMargem(c, d, 30).nivel, "bloqueia");
    igual.equal(R.controleMargem(c, U.r2(d + 0.05), 30).nivel, "bloqueia", "havia mais espaço para desconto: " + d);
  });
  igual.equal(R.descontoMaximo([PAO], 30), 2.95); // 6,90 - 2,76/0,7 = 2,957
});

test("pagamento: taxa e dia em que o dinheiro cai", () => {
  const p = R.pagamento(FORMA["Crédito"], 200, "2026-12-15");
  igual.equal(p.taxa, 7);
  igual.equal(p.recebe, "2027-01-14");
});

test("custo médio ponderado", () => {
  igual.equal(R.custoMedio(10, 5, 10, 6), 5.5);
  igual.equal(R.custoMedio(0, 5, 10, 6), 6);
  igual.equal(R.custoMedio(-3, 5, 10, 6), 6);
  igual.equal(R.custoMedio(10, null, 10, 6), 6);
  igual.equal(R.custoMedio(10, 5, 10, null), 5);
});

function estado() {
  const e = R.estadoVazio();
  R.aplicar(e, { op: "produto", alvo: "pao", campos: { nome: "Pão francês", unidade: "kg", preco: 20, custo: 8, tipo: "Produção própria" } });
  R.aplicar(e, { op: "produto", alvo: "leite", campos: { nome: "Leite 1 L", preco: 6, custo: 5, minimo: 5 } });
  R.aplicar(e, { op: "produto", alvo: "cafe", campos: { nome: "Café", preco: 5, custo: 1, controla: false } });
  R.aplicar(e, { op: "estoque", id: "l0", tipo: "Saldo inicial", data: "2026-12-01T06:00:00", linhas: [{ id: "m1", p: "pao", contado: 10 }, { id: "m2", p: "leite", contado: 20 }] });
  return e;
}

test("estoque: venda baixa, cancelamento devolve, compra refaz o custo", () => {
  const e = estado();
  const v = venda([Object.assign({}, PAO, { qtd: 1.25 }), Object.assign({}, LEITE, { qtd: 2 })], "2026-12-01T08:00:00");
  R.aplicar(e, { op: "venda", venda: v });
  igual.equal(e.produtos.get("pao").estoque, 8.75);
  igual.equal(e.produtos.get("leite").estoque, 18);
  R.aplicar(e, { op: "cancelar", venda: v.id, data: "2026-12-01T08:05:00", itens: v.itens });
  igual.equal(e.produtos.get("pao").estoque, 10);
  const docs = R.aplicar(e, { op: "estoque", id: "l1", tipo: "Compra", data: "2026-12-01T09:00:00", fornecedor: "Laticínio", linhas: [{ id: "m3", p: "leite", qtd: 20, custo: 6 }] });
  igual.equal(e.produtos.get("leite").estoque, 40);
  igual.equal(e.produtos.get("leite").custo, 5.5);
  igual.equal(docs.movimentos[0].custo, 6);
  igual.equal(docs.movimentos[0].saldo, 40);
  R.aplicar(e, { op: "estoque", id: "l2", tipo: "Perda", data: "2026-12-01T20:00:00", motivo: "Sobra", linhas: [{ id: "m4", p: "pao", qtd: 1.5 }] });
  igual.equal(e.produtos.get("pao").estoque, 8.5);
});

test("produto que não controla estoque não tem saldo mexido", () => {
  const e = estado();
  R.aplicar(e, { op: "venda", venda: venda([{ p: "cafe", nome: "Café", un: "un", preco: 5, custo: 1, qtd: 3 }], "2026-12-01T08:00:00") });
  igual.equal(e.produtos.get("cafe").estoque, 0);
  igual.equal(R.situacaoEstoque(e.produtos.get("cafe")), "livre");
});

test("venda feita antes da contagem e recebida depois não desconta duas vezes", () => {
  const e = estado();
  R.aplicar(e, { op: "estoque", id: "c1", tipo: "Contagem", data: "2026-12-01T12:00:00", linhas: [{ id: "m5", p: "leite", contado: 15 }] });
  R.aplicar(e, { op: "venda", venda: venda([Object.assign({}, LEITE, { qtd: 3 })], "2026-12-01T11:00:00") });
  igual.equal(e.produtos.get("leite").estoque, 15);
  R.aplicar(e, { op: "venda", venda: venda([Object.assign({}, LEITE, { qtd: 3 })], "2026-12-01T12:30:00") });
  igual.equal(e.produtos.get("leite").estoque, 12);
});

test("resumo: formas de pagamento, taxa, ticket e canceladas", () => {
  const a = venda([LEITE], "2026-12-02T08:00:00", { forma: "Dinheiro" });
  const b = venda([PAO], "2026-12-02T09:00:00", { forma: "Crédito" });
  const c = venda([LEITE], "2026-12-02T10:00:00");
  c.situacao = "cancelada";
  const s = R.resumo([a, b, c]);
  igual.equal(s.n, 2);
  igual.equal(s.receita, 12.9);
  igual.equal(s.ticket, 6.45);
  igual.equal(s.taxas, 0.24); // 6,90 x 3,5% = 0,2415
  igual.equal(s.canceladas, 1);
  igual.equal(s.valorCancelado, 6);
  igual.deepEqual(s.formas.map((f) => [f.nome, f.valor]), [["Crédito", 6.9], ["Dinheiro", 6]]);
});

test("DRE: compra de mercadoria não conta duas vezes; fiado conta na venda, não no recebimento", () => {
  const vendas = [venda([Object.assign({}, PAO, { qtd: 10 })], "2026-12-05T08:00:00", { forma: "Crédito", desconto: 20 }), // 200-20=180, custo 80, taxa 6,30
    venda([Object.assign({}, LEITE, { qtd: 10 })], "2026-12-06T08:00:00", { forma: "Fiado", cliente: "Dona Maria" })]; // 60, custo 54
  const lanc = [
    { id: "1", tipo: "Saída", categoria: "Aluguel", valor: 30, vencimento: "2026-12-10", pago: false },
    { id: "2", tipo: "Saída", categoria: "Fornecedores", valor: 500, vencimento: "2026-12-10", pago: true, pagoEm: "2026-12-10" },
    { id: "3", tipo: "Entrada", categoria: "Fiado recebido", valor: 60, vencimento: "2026-12-20", pago: true, pagoEm: "2026-12-20", origem: "fiado:v2" },
    { id: "4", tipo: "Entrada", categoria: "Outras receitas", valor: 5, vencimento: "2026-12-20", pago: true, pagoEm: "2026-12-20" },
    { id: "5", tipo: "Saída", categoria: "Aluguel", valor: 99, vencimento: "2027-01-10", pago: false },
  ];
  const movs = [
    { id: "a", data: "2026-12-05T20:00:00", tipo: "Perda", p: "pao", qtd: -1, custo: 8 },
    { id: "b", data: "2026-12-05T20:00:00", tipo: "Contagem", p: "leite", qtd: -2, custo: 5.4 },
    { id: "c", data: "2026-12-05T20:00:00", tipo: "Contagem", p: "farinha", insumo: true, qtd: -30, custo: 4 },
    { id: "d", data: "2026-12-05T20:00:00", tipo: "Compra", p: "leite", qtd: 50, custo: 5 },
  ];
  const d = R.dre({ vendas, lancamentos: lanc, movimentos: movs, categorias: R.CATEGORIAS_PADRAO, de: "2026-12-01", ate: "2026-12-31" });
  igual.equal(d.bruto, 260);
  igual.equal(d.descontos, 20);
  igual.equal(d.receita, 240);
  igual.equal(d.cmv, 134);
  igual.equal(d.lucroBruto, 106);
  igual.equal(d.taxas, 6.3);
  igual.equal(d.perdas, 8);
  igual.equal(d.diferencas, 10.8);
  igual.equal(d.totalDespesas, 30);
  igual.equal(d.totalOutras, 5);
  igual.equal(d.resultado, U.r2(106 - 6.3 - 8 - 10.8 - 30 + 5)); // 55,90
});

test("fluxo de caixa: cartão cai depois, líquido de taxa; futuro é previsão; vencido fica à parte", () => {
  const vendas = [
    venda([Object.assign({}, LEITE, { qtd: 10 })], "2026-12-01T08:00:00", { forma: "Dinheiro" }), // 60 em 01/12
    venda([Object.assign({}, PAO, { qtd: 5 })], "2026-12-01T09:00:00", { forma: "Débito" }), // 100 - 1,50 em 02/12
    venda([Object.assign({}, PAO, { qtd: 10 })], "2026-12-02T09:00:00", { forma: "Crédito" }), // 200 - 7 em 01/01
    venda([LEITE], "2026-12-02T10:00:00", { forma: "Fiado", cliente: "Zé" }), // só quando pagar
  ];
  const lanc = [
    { id: "1", tipo: "Saída", categoria: "Aluguel", valor: 50, vencimento: "2026-12-02", pago: true, pagoEm: "2026-12-03" },
    { id: "2", tipo: "Saída", categoria: "Energia, água e gás", valor: 40, vencimento: "2026-12-01", pago: false },
    { id: "3", tipo: "Saída", categoria: "Fornecedores", valor: 25, vencimento: "2026-12-05", pago: false },
  ];
  const f = R.fluxo({ vendas, lancamentos: lanc, saldoInicial: 1000, dataSaldo: "2026-12-01", de: "2026-12-02", ate: "2027-01-02", hoje: "2026-12-03" });
  igual.equal(f.inicial, 1060);
  const em = (d) => f.linhas.find((l) => l.data === d);
  igual.equal(em("2026-12-02").entradas, 98.5);
  igual.equal(em("2026-12-02").final, 1158.5);
  igual.equal(em("2026-12-03").saidas, 50);
  igual.equal(em("2026-12-03").previsto, false);
  igual.equal(em("2026-12-05").saidas, 25);
  igual.equal(em("2026-12-05").previsto, true);
  igual.equal(em("2027-01-01").entradas, 193);
  igual.equal(f.final, 1000 + 60 + 98.5 - 50 - 25 + 193);
  igual.deepEqual(f.atrasados.map((l) => l.id), ["2"]);
  igual.equal(f.menor.final, 1083.5);
  const mes = R.agruparFluxo(f.linhas, "mes");
  igual.equal(mes.length, 2);
  igual.equal(mes[0].final, mes[1].inicial);
  igual.equal(mes[0].parcial && !mes[0].previsto, true);
  igual.equal(mes[1].previsto, true);
  R.agruparFluxo(f.linhas, "semana").forEach((s, k, t) => {
    if (k) { igual.equal(U.semana(s.data), 1); igual.equal(s.inicial, t[k - 1].final); }
  });
});

test("curva ABC, participação e tendência", () => {
  const item = (p, total, qtd) => ({ p, nome: p, un: "un", cat: "", preco: total / qtd, custo: total / qtd / 2, qtd });
  const agora = [venda([item("a", 800, 10), item("b", 150, 5), item("c", 50, 5)], "2026-12-10T08:00:00")];
  const antes = [venda([item("a", 400, 5), item("b", 300, 10)], "2026-12-03T08:00:00")];
  const r = R.ranking(agora, antes, "receita");
  igual.deepEqual(r.map((x) => x.p + x.classe), ["aA", "bB", "cC"]);
  igual.equal(r[0].parte, 80);
  igual.equal(r[0].tendencia, 100);
  igual.equal(r[1].tendencia, -50);
  igual.equal(r[2].tendencia, null);
  igual.equal(r[0].margem, 50);
  igual.equal(R.ranking(agora, antes, "qtd")[0].p, "a");
});

test("previsão usa os últimos dias iguais e desconta o que há em estoque", () => {
  const e = estado();
  const vendas = [["2026-11-30", 6], ["2026-12-07", 8], ["2026-12-14", 10], ["2026-12-21", 12], ["2026-11-23", 100], ["2026-12-22", 50]]
    .map(([d, q]) => venda([Object.assign({}, PAO, { qtd: q })], d + "T08:00:00"));
  const p = R.previsao(vendas, Array.from(e.produtos.values()), "2026-12-28");
  igual.deepEqual(p.datas, ["2026-12-21", "2026-12-14", "2026-12-07", "2026-11-30"]);
  igual.equal(p.itens.length, 1); // leite é revenda
  igual.equal(p.itens[0].media, 9);
  igual.equal(p.itens[0].saldo, 10);
  igual.equal(p.itens[0].produzir, 0);
  e.produtos.get("pao").estoque = 2.35;
  igual.equal(R.previsao(vendas, Array.from(e.produtos.values()), "2026-12-28").itens[0].produzir, 6.7); // 6,65
});

test("gaveta: fundo + dinheiro + suprimento - sangria - pago do caixa", () => {
  const caixa = { id: "cx", fundo: 100, movs: [{ tipo: "Sangria", valor: 50 }, { tipo: "Suprimento", valor: 20 }] };
  const a = venda([LEITE], "2026-12-02T08:00:00", { forma: "Dinheiro", caixa: "cx" });
  const b = venda([PAO], "2026-12-02T08:00:00", { forma: "Pix", caixa: "cx" });
  const c = venda([LEITE], "2026-12-02T08:00:00", { forma: "Dinheiro", caixa: "outro" });
  const mista = venda([LEITE], "2026-12-02T08:00:00", { caixa: "cx", pagamentos: [R.pagamento(FORMA.Dinheiro, 2, "2026-12-02"), R.pagamento(FORMA.Pix, 4, "2026-12-02")] });
  const s = R.resumoCaixa(caixa, [a, b, c, mista], [{ caixa: "cx", tipo: "Saída", pago: true, valor: 7.5 }, { caixa: "cx", tipo: "Entrada", pago: true, valor: 3 }]);
  igual.equal(s.dinheiro, 8);
  igual.equal(s.esperado, 100 + 8 + 20 + 3 - 50 - 7.5);
  igual.equal(s.total, 18.9);
});

test("saem juntos: força acima do acaso", () => {
  const cafe = { p: "cafe", nome: "Café", un: "un", preco: 5, custo: 1, qtd: 1 };
  const v = [];
  for (let k = 0; k < 20; k++) v.push(venda([PAO, cafe], "2026-12-02T08:00:00"));
  for (let k = 0; k < 20; k++) v.push(venda([LEITE], "2026-12-02T08:00:00"));
  const j = R.juntos(v);
  igual.equal(j.length, 1);
  igual.equal(j[0].n, 20);
  igual.equal(j[0].forca, 2);
});

test("Pix: exemplo do manual do BR Code (Banco Central)", () => {
  igual.equal(R.pix({ chave: "123e4567-e12b-12d1-a456-426655440000", nome: "Fulano de Tal", cidade: "BRASILIA" }),
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D");
  const p = R.pix({ chave: R.chavePix("Celular", "(11) 98888-7777"), nome: "Padaria São João do Pão Quentinho", cidade: "São Paulo", valor: 23.4, txid: "A-0042" });
  igual.ok(p.includes("0114+5511988887777"));
  igual.ok(p.includes("540523.40"));
  igual.ok(p.includes("5925Padaria Sao Joao do Pao Q"));
  igual.ok(p.includes("6009Sao Paulo"));
  igual.ok(p.includes("0505A0042"));
});

test("textos: lista resumida, dia da semana por extenso", () => {
  igual.equal(U.resumir([], 2), "");
  igual.equal(U.resumir(["Pão"], 2), "Pão");
  igual.equal(U.resumir(["Pão", "Café"], 2), "Pão e Café");
  igual.equal(U.resumir(["Pão", "Café", "Leite", "Bolo"], 2), "Pão, Café e mais\u00a02"); // o número não vai sozinho para a linha de baixo
  igual.deepEqual(["2026-12-27", "2026-12-28", "2027-01-02"].map(U.diaExtenso), ["domingo", "segunda-feira", "sábado"]);
});
