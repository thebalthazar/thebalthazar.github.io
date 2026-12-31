/* Aparelho sozinho: operações, efeitos cruzados e cópia de segurança */
"use strict";
const test = require("node:test");
const igual = require("node:assert/strict");
["util", "regras", "banco", "dados"].forEach((m) => require("../assets/" + m + ".js"));
const { util: U, regras: R, banco, criarDados } = globalThis.Padaria;

const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);
const paga = (nome, valor, cliente) => R.pagamento(forma(nome), valor, U.hoje(), cliente);
async function novo(bd) { const D = criarDados(bd || banco.memoria(), { nomeAparelho: "Balcão" }); await D.abrir(); return D; }
async function comProdutos() {
  const bd = banco.memoria(), D = await novo(bd);
  await D.salvarProduto(null, { nome: "Pão francês", unidade: "kg", preco: 20, custo: 8, tipo: "Produção própria", controla: true }, 10);
  await D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  const [pao, leite] = Array.from(D.est.produtos.values());
  const item = (p, qtd) => ({ p: p.id, nome: p.nome, un: p.unidade, cat: p.categoria, preco: p.preco, custo: p.custo, qtd });
  return { bd, D, pao: pao.id, leite: leite.id, item: (id, qtd) => item(D.est.produtos.get(id), qtd) };
}
const saldo = (D, id) => D.est.produtos.get(id).estoque;
const financeiro = (D) => Array.from(D.est.financeiro.values());

test("venda: número em sequência, baixa no estoque e tudo de volta ao reabrir", async () => {
  const { bd, D, pao, item } = await comProdutos();
  await D.abrirCaixa(50, "Ana");
  const v1 = await D.vender({ itens: [item(pao, 0.5)], pagamentos: [paga("Dinheiro", 10)], recebido: 20, troco: 10, operador: "Ana" });
  const v2 = await D.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] });
  igual.deepEqual([v1.numero, v2.numero], ["A-0001", "A-0002"]);
  igual.equal(v1.caixa, D.caixaAberto().id);
  igual.equal(saldo(D, pao), 8.5);
  const E = await novo(bd);
  igual.equal(E.est.produtos.get(pao).estoque, 8.5);
  igual.equal((await E.vendas(U.hoje(), U.hoje())).length, 2);
  igual.equal(E.fila.length, 0);
  igual.equal((await E.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] })).numero, "A-0003");
});

test("pagamento que não fecha é barrado e nada muda", async () => {
  const { D, pao, item } = await comProdutos();
  await igual.rejects(D.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 19.99)] }), /não fecha/);
  igual.equal(saldo(D, pao), 10);
  igual.equal((await D.ultimasVendas(10)).length, 0);
});

test("falha do disco não deixa a tela mostrando o que não foi gravado", async () => {
  const { bd, D, pao, item } = await comProdutos();
  const mudar = bd.mudar;
  bd.mudar = async () => { throw new Error("disco cheio"); };
  await igual.rejects(D.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] }), /disco cheio/);
  bd.mudar = mudar;
  igual.equal(saldo(D, pao), 10);
  igual.equal((await D.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] })).numero, "A-0001");
});

test("fiado abre conta a receber; cancelar a venda tira a conta e devolve o estoque", async () => {
  const { D, leite, item } = await comProdutos();
  const v = await D.vender({ itens: [item(leite, 2)], pagamentos: [paga("Fiado", 12, "Dona Lúcia")], cliente: "Dona Lúcia" });
  igual.equal(financeiro(D).length, 1);
  igual.equal(financeiro(D)[0].descricao, "Fiado de Dona Lúcia, venda A-0001");
  await D.cancelarVenda(v.id, { motivo: "Erro" });
  igual.equal(financeiro(D).length, 0);
  igual.equal(saldo(D, leite), 24);
  igual.equal((await D.venda(v.id)).situacao, "cancelada");
  await igual.rejects(D.cancelarVenda(v.id), /já foi cancelada/);
});

test("fiado já recebido: cancelar registra a devolução, e o caixa fecha certo", async () => {
  const { D, leite, item } = await comProdutos();
  await D.abrirCaixa(100);
  const v = await D.vender({ itens: [item(leite, 2)], pagamentos: [paga("Fiado", 12, "João")] });
  await D.quitar(financeiro(D)[0].id, { forma: "Dinheiro", doCaixa: true });
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 112);
  await D.cancelarVenda(v.id);
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 100);
  const f = R.fluxo({ vendas: await D.vendas(U.hoje(), U.hoje()), lancamentos: financeiro(D), saldoInicial: 0, de: U.hoje(), ate: U.hoje(), hoje: U.hoje() });
  igual.equal(f.final, 0);
  const d = R.dre({ vendas: await D.vendas(U.hoje(), U.hoje()), lancamentos: financeiro(D), movimentos: [], categorias: D.est.categorias, de: U.hoje(), ate: U.hoje() });
  igual.equal(d.resultado, 0);
});

test("fiado pago aos poucos: quita o mais antigo, divide o seguinte e o cancelamento devolve só o que entrou", async () => {
  const { D, leite, item } = await comProdutos();
  await D.abrirCaixa(0);
  const v1 = await D.vender({ itens: [item(leite, 2)], pagamentos: [paga("Fiado", 12, "Zé")] });
  const v2 = await D.vender({ itens: [item(leite, 5)], pagamentos: [paga("Fiado", 30, "Zé")] });
  const de = (v) => financeiro(D).filter((l) => l.origem === "fiado:" + v.id);
  await D.lancar(Object.assign({}, de(v2)[0], { vencimento: U.somaDias(U.hoje(), 40) }));
  const ids = financeiro(D).map((l) => l.id);
  await igual.rejects(D.receberFiado(ids, 42.01, { forma: "Pix" }), /maior que o fiado/);
  await igual.rejects(D.receberFiado(ids, 0, { forma: "Pix" }), /Informe/);
  await D.receberFiado(ids, 20.1, { forma: "Dinheiro", doCaixa: true });
  igual.deepEqual(de(v1).map((l) => [l.valor, l.pago]), [[12, true]]);
  igual.deepEqual(de(v2).map((l) => [l.valor, l.pago]).sort(), [[21.9, false], [8.1, true]].sort());
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 20.1);
  await D.cancelarVenda(v2.id);
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 12);
  igual.equal(U.r2(U.soma(financeiro(D).filter((l) => l.pago), (l) => (l.tipo === "Entrada" ? l.valor : -l.valor))), 12);
  igual.equal(financeiro(D).filter((l) => !l.pago).length, 0);
});

test("venda de caixa já fechado, cancelada depois, sai da gaveta de agora", async () => {
  const { D, leite, item } = await comProdutos();
  await D.abrirCaixa(50);
  const v = await D.vender({ itens: [item(leite, 5)], pagamentos: [paga("Dinheiro", 30)] });
  const c1 = D.caixaAberto().id;
  await D.fecharCaixa(c1, 79, "Faltou 1 real");
  const fechado = D.est.caixas.get(c1);
  igual.equal(fechado.esperado, 80);
  igual.equal(fechado.diferenca, -1);
  await D.abrirCaixa(50);
  await D.cancelarVenda(v.id, { motivo: "Devolvido" });
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 20);
  igual.equal(D.caixaAberto().movs[0].motivo, "Devolução da venda A-0001");
});

test("dinheiro com outro nome continua entrando e saindo da gaveta", async () => {
  const { D, leite, item } = await comProdutos();
  await D.trocarLista("formas", D.est.formas.map((f) => (f.tipo === "Dinheiro" ? Object.assign({}, f, { nome: "Espécie" }) : f)));
  await D.abrirCaixa(100);
  const na = async () => (await D.resumoCaixa(D.caixaAberto())).esperado;
  const v = await D.vender({ itens: [item(leite, 2)], pagamentos: [paga("Fiado", 12, "João")] });
  await D.quitar(financeiro(D)[0].id, { forma: "Espécie", doCaixa: true });
  igual.equal(await na(), 112);
  await D.cancelarVenda(v.id);
  igual.equal(await na(), 100);
  await D.vender({ itens: [item(leite, 1)], pagamentos: [paga("Fiado", 6, "Lia")] });
  await D.receberFiado(financeiro(D).filter((l) => !l.pago).map((l) => l.id), 6, { forma: "Espécie", doCaixa: true });
  igual.equal(await na(), 106);
  await D.lancar({ tipo: "Saída", descricao: "Gás", valor: 30, vencimento: U.hoje(), pago: false });
  await D.quitar(financeiro(D).find((l) => l.descricao === "Gás").id, { forma: "Pix", doCaixa: true });
  igual.equal(await na(), 106); // Pix não passa pela gaveta
});

test("conta que outro aparelho já resolveu e caixa já fechado não são mexidos de novo", async () => {
  const { D } = await comProdutos();
  await igual.rejects(D.quitar("f-sumiu", { forma: "Pix" }), /não existe mais/);
  igual.equal(financeiro(D).length, 0);
  await D.abrirCaixa(50);
  const c = D.caixaAberto().id;
  await D.fecharCaixa(c, 50);
  await igual.rejects(D.fecharCaixa(c, 40), /já foi fechado/);
  await D.mexerCaixa(c, "Sangria", 10, "Cofre"); // depois de fechar, ainda dá para levar o que ficou na gaveta
  igual.deepEqual([D.est.caixas.get(c).contado, D.est.caixas.get(c).diferenca, R.COMUM.naGaveta(D.est.caixas.get(c))], [50, 0, 40]);
  await D.abrirCaixa(40);
  await igual.rejects(D.mexerCaixa(c, "Sangria", 10), /já foi fechado/);
});

test("despesa paga com o dinheiro da gaveta aparece no caixa, no fluxo e no resultado", async () => {
  const { D } = await comProdutos();
  await D.abrirCaixa(200);
  const c = D.caixaAberto().id;
  await D.lancar({ tipo: "Saída", categoria: "Outras despesas", descricao: "Gelo", valor: 35, vencimento: U.hoje(), pago: true, pagoEm: U.hoje(), forma: "Dinheiro", caixa: c });
  const r = await D.resumoCaixa(D.caixaAberto());
  igual.equal(r.esperado, 165);
  igual.deepEqual(r.contas, [{ tipo: "Saída", descricao: "Gelo", valor: 35 }]);
  await D.fecharCaixa(c, 165);
  igual.deepEqual(D.est.caixas.get(c).resumo.contas, r.contas); // o fechamento guarda a relação
  const base = { vendas: [], lancamentos: financeiro(D), de: U.hoje(), ate: U.hoje() };
  igual.equal(R.fluxo(Object.assign({ saldoInicial: 0, hoje: U.hoje() }, base)).saidas, 35);
  igual.equal(R.dre(Object.assign({ movimentos: [], categorias: D.est.categorias }, base)).resultado, -35);
});

test("compra: estoque, custo médio e conta a pagar juntos", async () => {
  const { D, leite } = await comProdutos();
  await D.movimentar({ tipo: "Compra", fornecedor: "Laticínio", linhas: [{ p: leite, qtd: 24, custo: 6 }], conta: { valor: 144, pago: false, vencimento: "2030-01-10" } });
  igual.equal(saldo(D, leite), 48);
  igual.equal(D.est.produtos.get(leite).custo, 5.5);
  const l = financeiro(D)[0];
  igual.equal(l.pago, false);
  igual.equal(l.categoria, "Fornecedores");
  igual.equal(l.vencimento, "2030-01-10");
  igual.match(l.origem, /^compra:/);
  const m = await D.movimentosDe(leite);
  igual.equal(m.length, 2);
  igual.equal(l.origem, "compra:" + m.find((x) => x.tipo === "Compra").lote);
});

test("conta paga com o dinheiro da gaveta diminui o esperado", async () => {
  const { D, leite } = await comProdutos();
  await D.abrirCaixa(200);
  await D.movimentar({ tipo: "Compra", linhas: [{ p: leite, qtd: 10, custo: 5 }], conta: { valor: 50, pago: true, forma: "Dinheiro", doCaixa: true } });
  await D.mexerCaixa(D.caixaAberto().id, "Sangria", 100, "Banco");
  igual.equal((await D.resumoCaixa(D.caixaAberto())).esperado, 50);
});

test("conta que se repete todo mês respeita o fim do mês", async () => {
  const D = await novo();
  await D.lancar({ tipo: "Saída", categoria: "Aluguel", valor: 2500, vencimento: "2026-12-31", pago: true, pagoEm: "2026-12-30" }, 3);
  igual.deepEqual(financeiro(D).map((l) => [l.vencimento, l.pago]), [["2026-12-31", true], ["2027-01-31", false], ["2027-02-28", false]]);
});

test("ficha do produto: só o que mudou vira operação", async () => {
  const { D, leite } = await comProdutos();
  const p = D.est.produtos.get(leite);
  igual.equal((await D.salvarProduto(leite, Object.assign({}, p), p.estoque)).length, 0);
  const ops = await D.salvarProduto(leite, Object.assign({}, p, { preco: 6.5 }), 20);
  igual.deepEqual(ops[0].campos, { preco: 6.5 });
  igual.equal(ops[1].tipo, "Contagem");
  igual.equal(saldo(D, leite), 20);
});

test("cópia de segurança restaura em outro aparelho e a numeração continua", async () => {
  const { D, pao, item } = await comProdutos();
  await D.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] });
  const c = JSON.parse(JSON.stringify(await D.copia()));
  const E = await novo();
  await E.restaurar(c);
  igual.equal(E.est.produtos.get(pao).estoque, 9);
  igual.equal((await E.vender({ itens: [item(pao, 1)], pagamentos: [paga("Pix", 20)] })).numero, "A-0002");
  await igual.rejects(E.restaurar({ programa: "outra coisa" }), /não é uma cópia/);
});

test("zerar apaga tudo e mantém a identidade do aparelho", async () => {
  const { bd, D } = await comProdutos();
  const id = D.aparelho.id;
  await D.zerar();
  const E = await novo(bd);
  igual.equal(E.est.produtos.size, 0);
  igual.equal(E.aparelho.id, id);
  igual.equal(E.iniciado, false);
  igual.equal(E.est.formas.length, 6);
});
