/* Dados de exemplo: precisam contar uma história que fecha, porque é por eles que a pessoa conhece o sistema */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
["util", "regras", "senha", "exemplo"].forEach((m) => require("../assets/" + m + ".js"));
const { util: U, regras: R, senha: S, exemplo } = globalThis.Padaria;

const AGORA = "2026-12-28T15:40:00";
const e = exemplo({ agora: AGORA, aparelho: { id: "a1", nome: "Balcão" } });

test("exemplo: um administrador e dois usuários, com a senha que a tela informa", async () => {
  igual.deepEqual(e.tabelas.usuarios.map((u) => [u.login, u.perfil]), [["helena", "Administrador"], ["ana", "Usuário"], ["rafael", "Usuário"]]);
  for (const u of e.tabelas.usuarios) igual.ok(await S.conferir("padaria", u.acesso), u.login);
  igual.ok(!JSON.stringify(e.tabelas.usuarios).includes("_segredo"));
});

test("exemplo: toda alteração tem dono da equipe, data que já passou e número próprio", () => {
  const equipe = new Map(e.tabelas.usuarios.map((u) => [u.id, u])), admins = e.tabelas.usuarios.filter((u) => u.perfil === "Administrador").map((u) => u.nome);
  igual.ok(e.alteracoes.length > 100);
  igual.equal(new Set(e.alteracoes.map((r) => r.id)).size, e.alteracoes.length);
  e.alteracoes.forEach((r) => {
    igual.equal(equipe.get(r.quem).nome, r.nome);
    igual.ok(r.data <= AGORA, r.id);
    igual.ok(!r.liberou || admins.includes(r.liberou));
    if (r.tipo === "Venda" && r.acao === "Cancelou" && equipe.get(r.quem).perfil === "Usuário") igual.ok(r.liberou, "cancelamento de usuário sem autorização");
    if (r.tipo === "Produto" && r.acao === "Mudou") igual.equal(equipe.get(r.quem).perfil, "Administrador");
  });
});

test("exemplo: o estoque de cada produto é o do último lançamento menos o que saiu depois, e nada fica negativo", () => {
  let conferidos = 0;
  e.tabelas.produtos.filter((p) => p.controla).forEach((p) => {
    igual.ok(p.estoque >= 0, p.nome + " " + p.estoque);
    const ult = e.movimentos.filter((m) => m.p === p.id).reduce((a, m) => (!a || m.data >= a.data ? m : a), null);
    if (!ult) return;
    const saiu = U.soma(R.validas(e.vendas).filter((v) => v.data > ult.data).flatMap((v) => v.itens.concat(v.consumo || []).filter((i) => i.p === p.id)), (i) => i.qtd); // o pão do misto quente sai do estoque junto com a venda
    igual.equal(U.r3(ult.saldo - saiu), U.r3(p.estoque), p.nome);
    conferidos++;
  });
  igual.ok(conferidos > 20);
});

test("exemplo: o pão sai por unidade, com a quantidade perguntada, e a padaria tem lucro", () => {
  const pao = e.tabelas.produtos.find((p) => p.nome === "Pão francês");
  igual.deepEqual([pao.unidade, pao.perguntar], ["un", true]);
  R.validas(e.vendas).forEach((v) => v.itens.forEach((i) => { if (i.un === "un") igual.equal(i.qtd, Math.round(i.qtd), i.nome); }));
  igual.ok(e.vendas.every((v) => v.quem && v.operador));
});

test("exemplo: em nenhum momento um saldo fica negativo, nem o dos ingredientes que a produção gasta", () => {
  igual.deepEqual(e.movimentos.filter((m) => m.saldo < 0).map((m) => m.nome + " " + m.data), []);
  igual.ok(e.movimentos.some((m) => m.tipo === "Consumo"), "a fornada precisa gastar farinha");
  igual.ok(e.vendas.some((v) => (v.consumo || []).length), "o misto quente precisa gastar pão");
});

test("exemplo: cada encomenda entregue tem a venda dela, com o sinal descontado, e as abertas são para depois de agora", () => {
  const vendas = new Map(e.vendas.map((v) => [v.id, v])), entradas = new Map(e.tabelas.financeiro.map((l) => [l.id, l]));
  igual.deepEqual(Array.from(new Set(e.tabelas.encomendas.map((x) => x.situacao))).sort(), ["aberta", "cancelada", "entregue"]);
  e.tabelas.encomendas.forEach((x) => {
    igual.equal(x.total, R.totalEncomenda(x.itens));
    if (x.sinal) igual.deepEqual([entradas.get(x.sinal.conta).valor, entradas.get(x.sinal.conta).pago], [x.sinal.valor, true]);
    if (x.situacao === "aberta") igual.ok(x.entrega > AGORA, x.numero);
    if (x.situacao !== "entregue") return;
    const v = vendas.get(x.venda);
    igual.deepEqual([v.encomenda, v.cliente, v.total], [x.id, x.cliente, x.total]);
    igual.equal(U.soma(v.pagamentos.filter((p) => p.tipo === "Sinal"), (p) => p.valor), x.sinal ? x.sinal.valor : 0);
    igual.ok(R.pagoCerto(v));
  });
});

test("exemplo: tem promoção, devolução de parte e fiado dentro do limite de cada um", () => {
  const s = R.resumo(e.vendas), contas = e.tabelas.financeiro, t = e.tabelas;
  igual.ok(s.promocao.n > 5);
  igual.equal(s.devolvidas, 1);
  igual.ok(e.vendas.every(R.pagoCerto));
  igual.ok(t.produtos.some((p) => R.COMUM.emPromocao(p, U.dia(AGORA))), "uma promoção valendo hoje");
  t.clientes.forEach((c) => igual.ok(R.COMUM.devendo(contas, c.nome) <= (R.COMUM.limiteDe(t.clientes, t.config, c.nome)), c.nome));
  igual.ok(U.soma(t.clientes, (c) => R.COMUM.devendo(contas, c.nome)) > 0);
});

test("exemplo: aberto a qualquer hora do dia, nada fica negativo e a encomenda de hoje ainda está por vir", () => {
  ["T05:10:00", "T09:00:00", "T19:50:00", "T23:30:00"].forEach((hora) => {
    const agora = "2027-03-31" + hora, x = exemplo({ agora, aparelho: { id: "a1", nome: "Balcão" } });
    igual.deepEqual(x.movimentos.filter((m) => m.saldo < 0).concat(x.tabelas.produtos.filter((p) => p.controla && p.estoque < 0)).map((m) => m.nome), [], hora);
    x.tabelas.encomendas.filter((y) => y.situacao === "aberta").forEach((y) => igual.ok(y.entrega > agora, hora + " " + y.numero + " " + y.entrega));
    igual.ok(x.tabelas.encomendas.every((y) => y.criada <= agora), hora);
  });
});

test("exemplo: a logo cabe na célula da planilha", () => {
  igual.match(e.tabelas.config.logo, /^data:image\/png;base64,/);
  igual.ok(e.tabelas.config.logo.length < 45000);
});
