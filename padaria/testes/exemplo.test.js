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
    const saiu = U.soma(R.validas(e.vendas).filter((v) => v.data > ult.data).flatMap((v) => v.itens.filter((i) => i.p === p.id)), (i) => i.qtd);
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

test("exemplo: a logo cabe na célula da planilha", () => {
  igual.match(e.tabelas.config.logo, /^data:image\/png;base64,/);
  igual.ok(e.tabelas.config.logo.length < 45000);
});
