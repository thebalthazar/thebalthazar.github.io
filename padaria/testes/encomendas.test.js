/* Encomendas: anotar, sinal, entregar, cancelar, e a planilha como ponto de encontro dos aparelhos */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra, recusa } = require("./mundo.js");
const { util: U, regras: R } = P;
const HOJE = "2026-12-28", AMANHA = "2026-12-29T09:00:00";

const pedido = (a, qtd, extra) => Object.assign({ cliente: "Dona Lúcia", telefone: "11 98888-0000", itens: [Object.assign(item(produto(a, "Pão"), qtd))], entrega: AMANHA, obs: "Bem assado" }, extra);
const contas = (a, id) => Array.from(a.D.est.financeiro.values()).filter((l) => l.id === id || l.origem === "encomenda:" + id).map((l) => [l.tipo, l.categoria, l.valor, l.forma]);
async function entrega(a, e, como, liberou) {
  const itens = e.itens.map((i) => Object.assign({ min: null }, i)), total = R.fechar(itens, 0).total, resta = U.r2(total - (e.sinal ? e.sinal.valor : 0));
  return a.D.vender({ itens, encomenda: e.id, cliente: e.cliente, pagamentos: (e.sinal ? [R.pagamentoSinal(e.sinal, HOJE)] : []).concat(resta > 0 ? [R.pagamento(forma(como || "Pix"), resta, HOJE)] : []) }, liberou);
}
const iguais = async (a, b) => igual.deepEqual(Array.from(a.D.est.encomendas.values()).sort((x, y) => (x.id < y.id ? -1 : 1)), Array.from(b.D.est.encomendas.values()).sort((x, y) => (x.id < y.id ? -1 : 1)));

test("encomenda com sinal: vai para a planilha, chega no outro aparelho e é entregue pela venda", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  await m.conectar(b);
  await a.D.abrirCaixa(50, "");
  const e = await a.D.salvarEncomenda(null, pedido(a, 100, { sinal: { valor: 30, forma: "Dinheiro" } }));
  igual.deepEqual([e.numero, e.total, e.situacao, e.operador, e.sinal.valor], ["EA-001", 80, "aberta", "Carlos", 30]);
  igual.deepEqual(contas(a, e.id), [["Entrada", "Sinal de encomenda", 30, "Dinheiro"]]);
  igual.equal((await a.D.resumoCaixa(a.D.caixaAberto())).esperado, 80); // o sinal está na gaveta
  await a.S.agora(); await b.S.agora();
  await iguais(a, b);
  const l = m.linhas("Encomendas")[0];
  igual.deepEqual([l["Número"], l.Cliente, l.Itens, l.Total, l.Sinal, l["Situação"], l.Atendente, l.Entrega instanceof Date], ["EA-001", "Dona Lúcia", "100 Pão", 80, 30, "Aberta", "Carlos", true]);
  igual.equal(produto(a, "Pão").estoque, 200); // o estoque só sai na entrega
  igual.deepEqual(m.historico().slice(-2).map((h) => [h[1], h[2], h[4]]), [["Criou", "Encomenda", "Cliente: Dona Lúcia; Entrega: 29/12/2026 09:00; Itens: 100 Pão; Total: R$ 80,00; Sinal: R$ 30,00 em Dinheiro"], ["Recebeu", "Conta", "Valor: R$ 30,00; Categoria: Sinal de encomenda; Forma: Dinheiro"]]);
  /* o outro aparelho numera com a letra dele e entrega a primeira */
  await b.C.entrar("carlos", "forno-quente");
  const e2 = await b.D.salvarEncomenda(null, pedido(b, 10, { cliente: "Bar do João" }));
  igual.match(e2.numero, /^E[B-Z]-001$/);
  const v = await entrega(b, b.D.est.encomendas.get(e.id));
  await b.S.agora(); await a.S.agora();
  await iguais(a, b);
  const pronta = a.D.est.encomendas.get(e.id);
  igual.deepEqual([pronta.situacao, pronta.venda, pronta.fim.quem, produto(a, "Pão").estoque], ["entregue", v.id, "Carlos", 100]);
  igual.deepEqual(m.linhas("Encomendas").map((x) => [x["Número"], x["Situação"]]), [["EA-001", "Entregue"], [e2.numero, "Aberta"]]);
  /* o sinal não conta duas vezes: nem na gaveta, nem no fluxo */
  igual.equal((await a.D.resumoCaixa(a.D.caixaAberto())).esperado, 80);
  const f = R.fluxo({ vendas: await a.D.vendas("2026-12-01", "2026-12-31"), lancamentos: Array.from(a.D.est.financeiro.values()), saldoInicial: 0, dataSaldo: "2026-12-01", de: "2026-12-01", ate: "2026-12-31", hoje: HOJE });
  igual.deepEqual([f.entradas, f.porEntrada], [80, [{ nome: "Pix", valor: 50 }, { nome: "Sinal de encomenda", valor: 30 }]]);
  await recusa(entrega(a, pronta), /já foi entregue/);
});

test("mudar a encomenda: só o que mudou, e nunca abaixo do sinal", async () => {
  const m = mundo(), a = await padaria(m), e = await a.D.salvarEncomenda(null, pedido(a, 100, { sinal: { valor: 30, forma: "Pix" } }));
  await a.D.salvarEncomenda(e.id, pedido(a, 100, { entrega: "2026-12-30T07:30:00" }));
  await a.S.agora();
  igual.deepEqual(m.historico().pop().slice(1), ["Mudou", "Encomenda", "EA-001", "Entrega: 29/12/2026 09:00 → 30/12/2026 07:30", ""]);
  const antes = a.D.fila.length;
  await a.D.salvarEncomenda(e.id, pedido(a, 100, { entrega: "2026-12-30T07:30:00" }));
  igual.equal(a.D.fila.length, antes); // salvar igual não registra nada
  await recusa(a.D.salvarEncomenda(e.id, pedido(a, 20)), /menor que o sinal/);
  await recusa(a.D.salvarEncomenda(null, pedido(a, 10, { sinal: { valor: 9, forma: "Pix" } })), /passa do total/);
  await recusa(a.D.salvarEncomenda(null, pedido(a, 10, { itens: [] })), /sem itens/);
});

test("cancelar a venda da entrega reabre a encomenda, com o sinal que já tinha", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular");
  await m.conectar(b);
  const e = await a.D.salvarEncomenda(null, pedido(a, 50, { sinal: { valor: 10, forma: "Pix" } })), v = await entrega(a, e);
  await a.S.agora();
  await a.D.cancelarVenda(v.id, { motivo: "Era para amanhã" });
  await a.S.agora(); await b.S.agora();
  await iguais(a, b);
  const x = b.D.est.encomendas.get(e.id);
  igual.deepEqual([x.situacao, x.venda, x.fim, x.sinal.valor, produto(b, "Pão").estoque, m.linhas("Encomendas")[0]["Situação"], m.linhas("Encomendas")[0]["Encerrada em"]], ["aberta", "", null, 10, 200, "Aberta", ""]);
  await entrega(b, x).catch((err) => igual.match(err.message, /Entre com/));
  await b.C.entrar("carlos", "forno-quente");
  await entrega(b, x);
  await b.S.agora(); await a.S.agora();
  igual.equal(a.D.est.encomendas.get(e.id).situacao, "entregue");
});

test("cancelar a encomenda: o sinal volta para a pessoa ou fica como receita", async () => {
  const m = mundo(), a = await padaria(m), de = async (extra) => a.D.salvarEncomenda(null, pedido(a, 50, extra));
  const x = await de({ sinal: { valor: 10, forma: "Pix" } }), y = await de({ sinal: { valor: 15, forma: "Pix" } }), z = await de();
  await a.D.cancelarEncomenda(x.id, { motivo: "Desistiu", sinal: "devolve", forma: "Pix" });
  await a.D.cancelarEncomenda(y.id, { motivo: "Não veio buscar", sinal: "fica" });
  await a.D.cancelarEncomenda(z.id, { motivo: "" });
  igual.deepEqual(contas(a, x.id), [["Entrada", "Sinal de encomenda", 10, "Pix"], ["Saída", "Sinal de encomenda", 10, "Pix"]]);
  igual.deepEqual(contas(a, y.sinal.conta), [["Entrada", "Outras receitas", 15, "Pix"]]);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.deepEqual(m.linhas("Encomendas").map((l) => l["Situação"]), ["Cancelada", "Cancelada", "Cancelada"]);
  const h = m.historico().filter((l) => l[1] === "Cancelou").map((l) => l[4]);
  igual.deepEqual(h, ["Cliente: Dona Lúcia; Total: R$ 40,00; Sinal: R$ 10,00 em Pix, devolvido; Motivo: Desistiu", "Cliente: Dona Lúcia; Total: R$ 40,00; Sinal: R$ 15,00 em Pix, ficou com a padaria; Motivo: Não veio buscar", "Cliente: Dona Lúcia; Total: R$ 40,00"]);
  /* só o sinal que ficou entra no lucro do mês */
  const dre = R.dre({ vendas: [], lancamentos: Array.from(a.D.est.financeiro.values()), categorias: a.D.est.categorias, movimentos: [], de: "2026-12-01", ate: "2026-12-31" });
  igual.deepEqual([dre.outras, dre.despesas, dre.resultado], [[{ nome: "Outras receitas", valor: 15 }], [], 15]);
  await recusa(a.D.cancelarEncomenda(x.id, { motivo: "" }), /já foi cancelada/);
  await recusa(a.D.salvarEncomenda(x.id, pedido(a, 60)), /já foi cancelada/);
});

test("usuário anota, recebe o sinal, muda e entrega; mexer no sinal, só com autorização", async () => {
  const m = mundo(), a = await padaria(m);
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  const e = await a.D.salvarEncomenda(null, pedido(a, 100, { sinal: { valor: 30, forma: "Pix" } })), f = await a.D.salvarEncomenda(null, pedido(a, 20));
  await a.D.salvarEncomenda(e.id, pedido(a, 120));
  await a.D.cancelarEncomenda(f.id, { motivo: "Desistiu" }); // sem sinal, pode
  await recusa(a.D.cancelarEncomenda(e.id, { motivo: "Desistiu", sinal: "devolve", forma: "Pix" }), /com sinal precisa de um administrador/);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(a.D.est.encomendas.get(e.id).total, 96);
  await a.D.cancelarEncomenda(e.id, { motivo: "Desistiu", sinal: "devolve", forma: "Pix" }, await a.C.liberar("carlos", "forno-quente"));
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.deepEqual(m.historico().filter((l) => l[1] === "Cancelou").map((l) => [l[0], l[3], l[5]]), [["Ana", "EA-002", ""], ["Ana", "EA-001", "Carlos"]]);
  /* uma conta qualquer com cara de sinal não passa */
  await recusa(a.D.lancar({ tipo: "Entrada", categoria: "Outras receitas", descricao: "Sinal", valor: 5, vencimento: HOJE, pago: true, pagoEm: HOJE, forma: "Pix", origem: "encomenda:" + e.id }), /administrador/);
});

test("preço prometido vale na entrega; preço abaixo da margem fica anotado", async () => {
  const m = mundo(), a = await padaria(m);
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  const e = await a.D.salvarEncomenda(null, pedido(a, 100)), barata = pedido(a, 100);
  barata.itens[0].preco = 0.35;
  const g = await a.D.salvarEncomenda(null, barata);
  await a.S.agora();
  igual.deepEqual(m.historico().filter((l) => /abaixo da margem/.test(l[4])).map((l) => l[3]), [g.numero]);
  /* o preço sobe antes da entrega */
  a.C.sair(); await a.C.entrar("carlos", "forno-quente");
  await a.D.salvarProduto(produto(a, "Pão").id, { preco: 1.5, custo: 0.7 });
  a.C.sair(); await a.C.entrar("ana", "pão na chapa");
  await entrega(a, e);
  await a.S.agora();
  igual.deepEqual(m.historico().filter((l) => l[1] === "Vendeu abaixo da margem"), []);
  igual.deepEqual(m.linhas("Vendas").pop().Total, 80);
});

test("dois aparelhos entregam a mesma encomenda sem internet: a segunda espera uma decisão", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular"), e = await a.D.salvarEncomenda(null, pedido(a, 100));
  await a.S.agora(); await m.conectar(b); await b.C.entrar("carlos", "forno-quente");
  a.rede = "fora"; b.rede = "fora";
  await entrega(a, a.D.est.encomendas.get(e.id));
  const itens = b.D.est.encomendas.get(e.id).itens, total = R.fechar(itens, 0).total; // e esta ficou no fiado
  await b.D.vender({ itens, encomenda: e.id, cliente: "Dona Lúcia", pagamentos: [R.pagamento(forma("Fiado"), total, HOJE, "Dona Lúcia")] });
  a.rede = "boa"; b.rede = "boa";
  await a.S.agora(); await b.S.agora(); await b.S.agora();
  igual.equal(b.D.problemas.length, 1);
  igual.match(b.D.problemas[0].motivo, /EA-001 já tinha sido entregue em outro aparelho/);
  igual.deepEqual(b.D.problemas[0].junto.map((o) => o.op), ["lancamento"]); // o fiado cai com a venda
  igual.equal(b.D.fiadoDe("Dona Lúcia").deve, 0);
  await b.D.resolverProblema(0);
  await b.S.agora();
  igual.deepEqual([m.linhas("Vendas").length, produto(b, "Pão").estoque, b.D.est.encomendas.get(e.id).situacao], [1, 100, "entregue"]);
});

test("registro recusado e autorizado depois: a venda entra com o fiado que ia junto", async () => {
  const m = mundo(), a = await padaria(m), b = await m.novo("Celular"), e = await a.D.salvarEncomenda(null, pedido(a, 100));
  await a.S.agora(); await m.conectar(b); await b.C.entrar("carlos", "forno-quente");
  a.rede = "fora"; b.rede = "fora";
  await entrega(a, a.D.est.encomendas.get(e.id));
  await b.D.vender({ itens: e.itens, encomenda: e.id, cliente: "Dona Lúcia", pagamentos: [R.pagamento(forma("Fiado"), 80, HOJE, "Dona Lúcia")] });
  a.rede = "boa"; b.rede = "boa";
  await a.S.agora(); await b.S.agora();
  await b.D.resolverProblema(0, true);
  await b.S.agora(); await a.S.agora();
  igual.deepEqual([b.D.problemas, m.linhas("Vendas").length, a.D.fiadoDe("dona lucia").deve, produto(a, "Pão").estoque], [[], 2, 80, 0]);
});

test("a gravação que para no meio não deixa entrega pela metade", async () => {
  for (let falha = 1; falha <= 70; falha++) {
    const m = mundo(), a = await padaria(m), e = await a.D.salvarEncomenda(null, pedido(a, 100, { sinal: { valor: 30, forma: "Pix" } }));
    if (falha % 2) await a.S.agora(); // metade das vezes, tudo junto em um envio só
    await entrega(a, a.D.est.encomendas.get(e.id));
    m.planilha.pararEm = falha;
    await a.S.agora();
    const parou = m.planilha.passos >= falha;
    m.planilha.pararEm = 0;
    await a.S.agora(); await a.S.agora();
    igual.deepEqual(a.D.problemas, [], "parada " + falha);
    igual.deepEqual(m.linhas("Encomendas").map((l) => [l["Número"], l["Situação"]]), [["EA-001", "Entregue"]], "parada " + falha);
    igual.deepEqual([m.linhas("Vendas").length, m.linhas("Itens vendidos").length, m.linhas("Produtos")[0].Estoque, m.linhas("Financeiro").length], [1, 1, 100, 1], "parada " + falha);
    igual.equal(a.D.est.encomendas.get(e.id).situacao, "entregue");
    if (!parou) break;
  }
});

test("encomendas que chegam ao aparelho: as abertas e as encerradas há pouco", async () => {
  const m = mundo(), a = await padaria(m), velha = await a.D.salvarEncomenda(null, pedido(a, 5)), aberta = await a.D.salvarEncomenda(null, pedido(a, 6));
  await entrega(a, velha);
  await a.S.agora();
  m.t += 100 * 864e5;
  const nova = await a.D.salvarEncomenda(null, pedido(a, 7, { entrega: "2027-04-10T09:00:00" }));
  await a.S.agora();
  igual.deepEqual(Array.from(a.D.est.encomendas.keys()).sort(), [aberta.id, nova.id].sort());
  igual.equal(nova.numero, "EA-003");
  const b = await m.novo("Celular");
  await m.conectar(b);
  igual.ok(b.D.est.encomendas.has(aberta.id) && b.D.est.encomendas.has(nova.id));
});

test("a previsão soma o que está encomendado", () => {
  const produtos = [{ id: "p", nome: "Pão", tipo: "Produção própria", ativo: true, controla: true, estoque: 0, unidade: "un" }], venda = (data, qtd, encomenda) => ({ id: data + qtd, data: data + "T08:00:00", situacao: "ok", itens: [{ p: "p", qtd }], encomenda });
  const vendas = ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"].map((d) => venda(d, 100)).concat(venda("2026-12-22", 500, "e0")); // encomenda entregue não é procura de balcão
  const x = R.previsao(vendas, produtos, "2026-12-29", [{ id: "e1", situacao: "aberta", entrega: AMANHA, itens: [{ p: "p", qtd: 80 }] }, { id: "e2", situacao: "cancelada", entrega: AMANHA, itens: [{ p: "p", qtd: 50 }] }, { id: "e3", situacao: "aberta", entrega: "2026-12-30T09:00:00", itens: [{ p: "p", qtd: 40 }] }]);
  const l = (x.itens || x).find((i) => i.p === "p");
  igual.deepEqual([l.pedido, l.media], [80, 100]);
});

test("a previsão não conta com o que já tem dono, e lembra do pão que vai no misto quente", () => {
  const receita = JSON.stringify({ rende: 1, itens: [{ p: "p", nome: "Pão", un: "un", qtd: 1 }] });
  const produtos = new Map([["p", { id: "p", nome: "Pão", tipo: "Produção própria", ativo: true, controla: true, estoque: 130, unidade: "un" }], ["m", { id: "m", nome: "Misto", tipo: "Produção própria", ativo: true, controla: false, estoque: 0, unidade: "un", receita }]]);
  const vendas = ["2026-12-08", "2026-12-15", "2026-12-22"].map((d) => ({ id: d, data: d + "T08:00:00", situacao: "ok", itens: [{ p: "p", qtd: 100 }, { p: "m", qtd: 20 }], consumo: [{ p: "p", qtd: 20 }] }));
  const pedido = (id, entrega, p, qtd) => ({ id, situacao: "aberta", entrega, itens: [{ p, nome: p, un: "un", qtd }] });
  const x = R.previsao(vendas, produtos, "2026-12-29", [pedido("e1", "2026-12-28T17:30:00", "p", 80), pedido("e2", AMANHA, "m", 30), pedido("e3", "2026-12-30T09:00:00", "p", 500)]).itens;
  const pao = x.find((i) => i.p === "p"), misto = x.find((i) => i.p === "m");
  igual.deepEqual([pao.media, pao.pedido, pao.saldo, pao.reservado, pao.produzir], [120, 30, 130, 80, 100]); // 120 do balcão e 30 da encomenda, com 50 dos 130 livres
  igual.deepEqual([misto.pedido, misto.produzir], [30, 50]);
});
