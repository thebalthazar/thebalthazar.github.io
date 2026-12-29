/* Limite de fiado, geral e por cliente, e o cadastro de clientes */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra, recusa } = require("./mundo.js");
const { regras: R } = P, { COMUM } = R;
const HOJE = "2026-12-28";

const fiado = (a, nome, qtd, extra, liberou) => {
  const itens = [item(produto(a, "Pão"), qtd)], f = R.fechar(itens, 0);
  return a.D.vender(Object.assign({ itens, cliente: nome, pagamentos: [R.pagamento(forma("Fiado"), f.total, HOJE, nome)] }, extra), liberou);
};
const cliente = (a, nome) => Array.from(a.D.est.clientes.values()).find((c) => c.nome === nome);

test("quem deve quanto: o mesmo nome escrito de outro jeito é a mesma pessoa", () => {
  const l = (nome, valor, extra) => Object.assign({ tipo: "Entrada", pago: false, origem: "fiado:x", descricao: "Fiado de " + nome + ", venda A-1", valor }, extra);
  const contas = [l("Dona Lúcia", 10), l("dona  lucia", 5.5), l("Dona Lúcia", 7, { pago: true }), l("Zé", 3), l("Dona Lúcia", 9, { origem: "" }), l("Dona Lúcia", 4, { tipo: "Saída" })];
  igual.equal(COMUM.devendo(contas, "DONA LÚCIA"), 15.5);
  igual.equal(COMUM.devendo(contas, ""), 0);
  igual.equal(COMUM.devendo([l("Maria, da venda da esquina", 2)], "maria, da venda da esquina"), 2);
});

test("vale o limite da pessoa; sem um, o geral; sem nenhum, não há limite", () => {
  const c = [{ nome: "Zé", limite: 20 }, { nome: "Ana", limite: null }, { nome: "Bia", limite: 0 }];
  igual.deepEqual(["ze", "Ana", "Bia", "Outro"].map((n) => COMUM.limiteDe(c, { limiteFiado: 50 }, n)), [20, 50, 0, 50]);
  igual.deepEqual(["ze", "Ana", "Bia", "Outro"].map((n) => COMUM.limiteDe(c, { limiteFiado: "" }, n)), [20, null, 0, null]);
});

test("cadastro de clientes: vai e volta da planilha, inclusive digitado lá", async () => {
  const m = mundo(), a = await padaria(m);
  await a.D.salvarCliente(null, { nome: " Dona Lúcia ", telefone: "11 98888-0000", limite: 40 });
  await recusa(a.D.salvarCliente(null, { nome: "dona lucia" }), /Já existe/);
  await recusa(a.D.salvarCliente(null, { nome: " " }), /Informe o nome/);
  await a.D.configurar({ limiteFiado: 100 });
  await a.S.agora();
  igual.deepEqual(m.linhas("Clientes").map((l) => [l.Nome, l.Telefone, l["Limite de fiado"]]), [["Dona Lúcia", "11 98888-0000", 40]]);
  igual.deepEqual(m.historico().slice(-2).map((h) => h.slice(1, 5)), [["Criou", "Cliente", "Dona Lúcia", "Telefone: 11 98888-0000; Limite de fiado: R$ 40,00"], ["Mudou", "Ajustes", "", "Limite de fiado: R$ 100,00"]]);
  /* na planilha: muda um, cria outro só com o nome */
  m.planilha.digitar("Clientes", 2, { "Limite de fiado": 60 });
  m.planilha.digitar("Clientes", 3, { Nome: "Zé do Bar" });
  await a.S.agora();
  igual.deepEqual([cliente(a, "Dona Lúcia").limite, cliente(a, "Zé do Bar").limite, a.D.fiadoDe("ze do bar").limite], [60, null, 100]);
  igual.deepEqual(m.historico().slice(-2).map((h) => h.slice(1, 5)), [["Mudou", "Cliente", "Dona Lúcia", "Limite de fiado: R$ 40,00 → R$ 60,00"], ["Criou", "Cliente", "Zé do Bar", ""]]);
  await a.D.salvarCliente(cliente(a, "Zé do Bar").id, { nome: "Zé do Bar", limite: 0 });
  await a.D.excluirCliente(cliente(a, "Dona Lúcia").id);
  await a.S.agora();
  igual.deepEqual(m.linhas("Clientes").filter((l) => l.Nome).map((l) => [l.Nome, l["Limite de fiado"]]), [["Zé do Bar", 0]]);
  igual.deepEqual(m.historico().slice(-1)[0].slice(1, 5), ["Excluiu", "Cliente", "Dona Lúcia", "Limite de fiado: R$ 60,00"]);
  /* tirar o limite geral volta a "sem limite", e não a zero */
  await a.D.configurar({ limiteFiado: "" });
  await a.S.agora();
  igual.deepEqual([a.D.est.config.limiteFiado, a.D.fiadoDe("Qualquer").limite], ["", null]);
});

test("venda e encomenda levam o nome como está no cadastro, mesmo digitado sem acento", async () => {
  const m = mundo(), a = await padaria(m);
  await a.D.salvarCliente(null, { nome: "Dona Lúcia" });
  const v = await fiado(a, "dona  lucia", 10), solta = await fiado(a, "zé novo", 10);
  igual.deepEqual([v.cliente, v.pagamentos[0].cliente, solta.cliente], ["Dona Lúcia", "Dona Lúcia", "zé novo"]);
  const e = await a.D.salvarEncomenda(null, { cliente: "DONA LUCIA", telefone: "", itens: [item(produto(a, "Pão"), 50)], entrega: HOJE + "T18:00:00", obs: "" });
  igual.equal(a.D.est.encomendas.get(e.id || e).cliente, "Dona Lúcia");
  await a.S.agora();
  igual.deepEqual([m.linhas("Vendas").map((l) => l.Cliente), m.linhas("Encomendas").map((l) => l.Cliente), a.D.fiadoDe("dona lucia").deve], [["Dona Lúcia", "zé novo"], ["Dona Lúcia"], v.total]);
});

test("acima do limite, só com autorização; quem é administrador responde por si", async () => {
  const m = mundo(), a = await padaria(m);
  await a.D.salvarCliente(null, { nome: "Zé", limite: 20 });
  await fiado(a, "Zé", 20); // 16,00
  igual.deepEqual(a.D.fiadoDe("ZE"), { deve: 16, limite: 20 });
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  await recusa(fiado(a, "Zé", 10, { acimaDoLimite: true }), /Fiado acima do limite precisa de um administrador/);
  await fiado(a, "Zé", 10, { acimaDoLimite: true }, await a.C.liberar("carlos", "forno-quente"));
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  let h = m.historico().pop();
  igual.deepEqual([h[0], h[1], h[5], h[4]], ["Ana", "Vendeu fiado acima do limite", "Carlos", "Total: R$ 8,00; Cliente: Zé"]);
  igual.match(m.linhas("Vendas").pop()["Observação"], /Fiado acima do limite, liberado por Carlos/);
  /* aparelho que não sabia do limite: a venda entra, e o histórico mostra que ninguém autorizou */
  await fiado(a, "Zé", 5);
  await a.S.agora();
  h = m.historico().pop();
  igual.deepEqual([h[0], h[1], h[5], h[4]], ["Ana", "Vendeu fiado acima do limite", "", "Total: R$ 4,00; Cliente: Zé; Autorização: não houve"]);
  /* dentro do limite, nada no histórico */
  const antes = m.historico().length;
  await fiado(a, "Dona Lúcia", 5);
  await a.S.agora();
  igual.equal(m.historico().length, antes);
});

test("usuário não cadastra cliente nem muda limite", async () => {
  const m = mundo(), a = await padaria(m);
  await a.D.salvarCliente(null, { nome: "Zé", limite: 20 });
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  await recusa(a.D.salvarCliente(null, { nome: "Outro" }), /administrador/);
  await recusa(a.D.salvarCliente(cliente(a, "Zé").id, { limite: 999 }), /administrador/);
  await recusa(a.D.excluirCliente(cliente(a, "Zé").id), /administrador/);
  await recusa(a.D.configurar({ limiteFiado: 999 }), /administrador/);
});
