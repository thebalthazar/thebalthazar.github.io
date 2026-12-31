/* Caixa: abrir com o que tem, fechar com o que ficou, e cada retirada no nome de quem tirou. O que muda no banco de um
   aparelho, no de outro e na planilha. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, vende, produto, padaria, entra, recusa } = require("./mundo.js");
const { util: U, regras: R } = P, { COMUM } = R;

const paga = (nome, valor) => R.pagamento(forma(nome), valor, "2026-12-28");
const caixa = (m, k) => m.linhas("Caixa")[k || 0];
const ultimas = (m, n) => m.historico().slice(-n).map((x) => x.slice(0, 5));
const resumo = async (a) => a.D.resumoCaixa(a.D.caixaAberto());
const dinheiro = (a, qtd) => vende(a, "Pão", qtd, { forma: "Dinheiro" });
const senhaDe = (a, login, senha) => a.C.paraRetirar(login, senha);
/* Balcão com Carlos, Ana (não faz sangria) e Bia (faz), todos com senha própria */
async function comEquipe(m) {
  const a = await padaria(m), codigo = await a.C.criarUsuario({ nome: "Bia", login: "bia", perfil: "Usuário", sangria: true });
  a.C.sair(); await entra(a, "bia", codigo, "sonho-de-creme");
  a.C.sair(); await entra(a, "ana", a.codigo, "pao-com-manteiga");
  await a.S.agora();
  return a;
}
async function outro(m, nome, login, senha) { const b = await m.novo(nome); await m.conectar(b); await entra(b, login, senha); return b; }

/* ---------------- a conta ---------------- */

test("a conta do caixa: começou, entrou, saiu e devia ter; o que veio depois do fechamento não entra", () => {
  const v = (id, data, valor, op) => Object.assign({ id, data, caixa: "c1", situacao: "ok", total: valor, desconto: 0, pagamentos: [{ forma: "Dinheiro", tipo: "Dinheiro", valor }] }, op);
  const c = { id: "c1", abertura: "2026-12-10T06:00:00", fundo: 100, fechamento: "2026-12-10T20:00:00", movs: [{ id: "a", tipo: "Sangria", valor: 30, data: "2026-12-10T12:00:00" }, { id: "b", tipo: "Suprimento", valor: 5, data: "2026-12-10T13:00:00" }, { id: "c", tipo: "Sangria", valor: 60, data: "2026-12-10T20:05:00" }] };
  const contas = [{ caixa: "c1", tipo: "Saída", pago: true, valor: 7.5, descricao: "Gelo", hora: "2026-12-10T19:59:00" }, { caixa: "c1", tipo: "Entrada", pago: true, valor: 40, hora: "2026-12-10T20:02:00" }, { caixa: "c1", tipo: "Entrada", pago: true, valor: 12, descricao: "Fiado de Zé, venda A-1" }, { caixa: "c1", tipo: "Saída", pago: false, valor: 99 }];
  const r = COMUM.resumoCaixa(c, [v("1", "2026-12-10T08:00:00", 20), v("2", "2026-12-10T09:00:00", 11, { situacao: "cancelada" }), v("3", "2026-12-10T20:01:00", 50), v("4", "2026-12-10T10:00:00", 8, { pagamentos: [{ forma: "Pix", tipo: "Pix", valor: 8 }] })], contas);
  igual.deepEqual([r.n, r.canceladas, r.total, r.dinheiro, r.suprimentos, r.sangrias, r.recebidos, r.pagos, r.esperado], [2, 1, 28, 20, 5, 30, 12, 7.5, 99.5]);
  igual.deepEqual(r.contas.map((x) => [x.tipo, x.descricao, x.valor]), [["Saída", "Gelo", 7.5], ["Entrada", "Fiado de Zé, venda A-1", 12]]);
  /* cancelada ou devolvida depois do fechamento: naquela hora, o dinheiro estava na gaveta */
  const tarde = [v("1", "2026-12-10T08:00:00", 20, { situacao: "cancelada", cancelada: { data: "2026-12-10T20:03:00" } }), v("5", "2026-12-10T08:30:00", 6, { devolvidos: [{ data: "2026-12-10T09:00:00", valor: 1, tirou: [{ forma: "Dinheiro", tipo: "Dinheiro", valor: 1 }] }, { data: "2026-12-10T21:00:00", valor: 4, tirou: [{ forma: "Pix", tipo: "Pix", valor: 1 }, { forma: "Dinheiro", tipo: "Dinheiro", valor: 3 }] }] })], s = COMUM.resumoCaixa(c, tarde, []);
  igual.deepEqual([s.n, s.canceladas, s.total, s.dinheiro, s.formas], [2, 0, 30, 29, [{ nome: "Dinheiro", valor: 29, n: 2 }, { nome: "Pix", valor: 1, n: 1 }]]);
  igual.equal(COMUM.resumoCaixa(Object.assign({}, c, { fechamento: "" }), tarde, []).dinheiro, 6); // com ele aberto, vale como está agora
  const f = COMUM.fimDoCaixa(r, 98);
  igual.deepEqual([f.esperado, f.contado, f.diferenca], [99.5, 98, -1.5]);
  igual.equal(COMUM.naGaveta(Object.assign({}, c, f)), 38); // contou 98 e levou 60
});

test("em que caixa cai o que aconteceu enquanto outro aparelho fechava", () => {
  const c = (id, gaveta, abertura, fechamento) => ({ id, gaveta, abertura: "2026-12-" + abertura, fechamento: fechamento && "2026-12-" + fechamento }), l = [c("1", "g", "10T06:00:00", "10T14:00:00"), c("2", "g", "10T14:10:00", "10T20:00:00"), c("3", "outra", "10T06:00:00", ""), c("4", "g", "11T06:00:00", "")];
  const em = (id, q) => (COMUM.caixaDe(l, id, "2026-12-" + q) || {}).id;
  igual.deepEqual([em("1", "10T13:59:00"), em("1", "10T14:05:00"), em("1", "10T15:00:00"), em("1", "10T22:00:00"), em("1", "11T09:00:00"), em("4", "12T09:00:00"), em("sumiu", "10T10:00:00")], ["1", "1", "2", "1", "4", "4", undefined]);
  igual.equal(COMUM.gavetaDe({ aparelhoId: "a9" }), "a9"); // caixa de antes de haver gaveta
});

test("registro que chega depois do fechamento acerta a conta uma vez só, e nunca o que foi contado", () => {
  const c = { id: "c1", fechamento: "2026-12-10T20:00:00", contado: 90, esperado: 100, diferenca: -10, movs: [], resumo: { n: 3, total: 50, dinheiro: 50, formas: [{ nome: "Dinheiro", valor: 50, n: 3 }] } };
  const x = COMUM.acertar(c, "v9", { n: 1, total: 8, dinheiro: 8 }, [{ forma: "Dinheiro", valor: 8, n: 1 }]);
  igual.deepEqual([x.contado, x.esperado, x.diferenca, x.resumo.n, x.resumo.total, x.resumo.formas, x.tarde], [90, 108, -18, 4, 58, [{ nome: "Dinheiro", valor: 58, n: 4 }], ["v9"]]);
  igual.equal(COMUM.acertar(x, "v9", { n: 1, total: 8, dinheiro: 8 }), x);
  igual.equal(COMUM.acertar({ id: "c1", fechamento: "" }, "v9", { dinheiro: 8 }).esperado, undefined); // aberto não tem o que acertar
  const m = { op: "caixa.mov", alvo: "c1", mov: { id: "g1", tipo: "Sangria", valor: 20, data: "2026-12-10T19:00:00" } }, y = COMUM.mudarCaixa([c], m);
  igual.deepEqual([y.esperado, y.diferenca, y.movs.length], [80, 10, 1]);
  igual.equal(COMUM.mudarCaixa([y], m), y); // o mesmo pedido, de novo
  igual.deepEqual(COMUM.mudarCaixa([c], Object.assign({}, m, { mov: Object.assign({}, m.mov, { data: "2026-12-10T20:30:00" }) })).esperado, 100); // já fechado: só muda o que ficou
});

/* ---------------- um aparelho ---------------- */

test("o dia inteiro: abre com o que tem, vende, retira, fecha, leva o resto, e o dia seguinte começa de onde parou", async () => {
  const m = mundo(), a = await comEquipe(m), bia = await senhaDe(a, "bia", "sonho-de-creme");
  await a.D.abrirCaixa(100);
  await dinheiro(a, 50); // 40 reais
  await vende(a, "Pão", 10, { forma: "Pix" });
  const c = a.D.caixaAberto().id;
  await recusa(a.D.mexerCaixa(c, "Sangria", 30, "Cofre"), /pede a senha de quem pode fazer sangria/); // Ana, sozinha, não tira
  await a.D.mexerCaixa(c, "Suprimento", 10, "Moedas");
  await a.D.mexerCaixa(c, "Sangria", 30, "Cofre", bia);
  igual.equal((await resumo(a)).esperado, 120);
  await a.D.fecharCaixa(c, 118, "Faltou troco");
  await recusa(a.D.fecharCaixa(c, 118), /já foi fechado/);
  await a.D.mexerCaixa(c, "Sangria", 68, "Levou para o banco", bia);
  igual.deepEqual([a.D.caixaAberto(), COMUM.naGaveta(a.D.ultimoFechamento())], [null, 50]);
  await a.S.agora();
  const l = caixa(m);
  igual.deepEqual([l.Abriu, l["Começou com"], l["Vendas em dinheiro"], l["Outras entradas"], l["Saídas"], l["Devia ter"], l["Terminou com"], l["Diferença"], l.Fechou, l["Ficou na gaveta"], l["Observação"]], ["Ana", 100, 40, 10, 30, 120, 118, -2, "Ana", 50, "Faltou troco"]);
  igual.deepEqual(ultimas(m, 5), [["Ana", "Abriu", "Caixa", "Balcão", "Começou com: R$ 100,00"], ["Ana", "Suprimento", "Caixa", "Balcão", "Valor: R$ 10,00; Motivo: Moedas"],
    ["Bia", "Sangria", "Caixa", "Balcão", "Valor: R$ 30,00; Motivo: Cofre; No acesso de: Ana"], ["Ana", "Fechou", "Caixa", "Balcão", "Começou com: R$ 100,00; Devia ter: R$ 120,00; Terminou com: R$ 118,00; Diferença: -R$ 2,00; Observação: Faltou troco"],
    ["Bia", "Sangria", "Caixa", "Balcão", "Valor: R$ 68,00; Motivo: Levou para o banco; Depois do fechamento: sim; No acesso de: Ana"]]);
  m.t += 864e5;
  await a.D.abrirCaixa(45);
  igual.deepEqual([a.D.caixaAberto().havia, a.D.caixaAberto().fundo], [50, 45]);
  await a.S.agora();
  igual.equal(ultimas(m, 1)[0][4], "Começou com: R$ 45,00; Tinha ficado: R$ 50,00"); // cinco reais sumiram durante a noite, e aparece
  await recusa(a.D.mexerCaixa(c, "Sangria", 5, "De ontem", bia), /já foi fechado/);
});

test("sangria: só com a senha certa, de quem pode; errada, desligada ou sem permissão, nada sai", async () => {
  const m = mundo(), a = await comEquipe(m);
  await a.D.abrirCaixa(100);
  await recusa(senhaDe(a, "bia", "sonho-de-doce"), /senha não confere/i);
  await recusa(senhaDe(a, "ana", "pao-com-manteiga"), /não está entre quem pode fazer sangria/);
  const carlos = await senhaDe(a, "carlos", "forno-quente");
  igual.deepEqual([carlos.nome, a.D.sessao.nome], ["Carlos", "Ana"]); // empresta a assinatura, não troca quem está usando
  await a.D.mexerCaixa(a.D.caixaAberto().id, "Sangria", 20, "Banco", carlos);
  igual.deepEqual(a.D.caixaAberto().movs.map((x) => [x.tipo, x.valor, x.por, x.acesso]), [["Sangria", 20, "Carlos", "Ana"]]);
  /* despesa paga na hora, com o dinheiro da gaveta: também com senha, e a conta fica no nome de quem pagou */
  const gelo = { tipo: "Saída", categoria: "Outras despesas", descricao: "Gelo", valor: 15, vencimento: "2026-12-28", pago: true, pagoEm: "2026-12-28", forma: "Dinheiro", caixa: a.D.caixaAberto().id };
  await recusa(a.D.lancar(gelo), /pede a senha de quem pode fazer sangria/);
  await a.D.lancar(gelo, 1, await senhaDe(a, "bia", "sonho-de-creme"));
  await recusa(a.D.lancar(Object.assign({}, gelo, { caixa: "" }), 1, await senhaDe(a, "bia", "sonho-de-creme")), /são com um administrador/); // fora da gaveta, não
  igual.equal((await resumo(a)).esperado, 65);
  await a.S.agora();
  igual.deepEqual(m.historico().slice(-1)[0].slice(0, 4), ["Bia", "Pagou", "Conta", "Gelo"]);
  igual.equal(a.D.problemas.length, 0);
});

test("a permissão de sangria é conferida também na planilha: tirada pelo administrador, a retirada seguinte não entra", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "carlos", "forno-quente");
  await a.D.abrirCaixa(100);
  await a.S.agora();
  await b.S.agora();
  const bia = Array.from(b.D.est.usuarios.values()).find((u) => u.nome === "Bia");
  await b.C.mudarUsuario(bia.id, { sangria: false });
  await b.S.agora();
  a.rede = "fora"; // o balcão ainda não sabe
  await a.D.mexerCaixa(a.D.caixaAberto().id, "Sangria", 40, "Cofre", await senhaDe(a, "bia", "sonho-de-creme"));
  a.rede = "boa";
  await a.S.agora();
  igual.equal(a.D.problemas.length, 1);
  igual.match(a.D.problemas[0].motivo, /pede a senha de quem pode fazer sangria/);
  igual.equal(m.historico().filter((l) => l[1] === "Sangria").length, 0);
});

/* ---------------- mais de um aparelho ---------------- */

test("dois aparelhos na mesma gaveta: um caixa só, e o fechamento conta a venda do outro", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "bia", "sonho-de-creme");
  await a.D.abrirCaixa(100);
  await a.S.agora();
  await b.S.agora();
  igual.deepEqual([b.D.caixaAberto(), b.D.caixasAbertos().length], [null, 1]); // antes de escolher, cada aparelho tem a sua
  await b.D.usarGaveta(a.D.gavetaDaqui());
  igual.equal(b.D.caixaAberto().id, a.D.caixaAberto().id);
  await recusa(b.D.abrirCaixa(10), /já está aberto/);
  await dinheiro(b, 100); // 80 reais, no celular
  await dinheiro(a, 10); // 8 reais, no balcão
  await b.S.agora();
  igual.equal((await resumo(a)).esperado, 108); // o balcão ainda não recebeu a venda do celular
  await a.D.fecharCaixa(a.D.caixaAberto().id, 188);
  await a.S.agora();
  const c = a.D.ultimoFechamento();
  igual.deepEqual([c.esperado, c.contado, c.diferenca, c.resumo.dinheiro, c.resumo.n], [188, 188, 0, 88, 2]); // a planilha refez a conta com todo mundo
  igual.deepEqual([caixa(m)["Devia ter"], caixa(m)["Diferença"]], [188, 0]);
  await b.reabrir(); await entra(b, "bia", "sonho-de-creme"); await b.S.agora();
  igual.deepEqual([b.D.gavetaDaqui(), b.D.caixaAberto()], [a.D.aparelho.id, null]); // a escolha da gaveta fica no aparelho
});

test("venda, retirada e fechamento que chegam atrasados: a conta é refeita, uma vez, e o histórico diz por quê", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "bia", "sonho-de-creme");
  await a.D.abrirCaixa(100);
  await a.S.agora();
  await b.S.agora();
  await b.D.usarGaveta(a.D.gavetaDaqui());
  b.rede = "fora";
  const v = await dinheiro(b, 50); // 40 reais
  await b.D.mexerCaixa(b.D.caixaAberto().id, "Sangria", 25, "Cofre", await senhaDe(b, "bia", "sonho-de-creme"));
  await b.D.fecharCaixa(b.D.caixaAberto().id, 115);
  await dinheiro(a, 10); // 8 reais
  await a.D.fecharCaixa(a.D.caixaAberto().id, 123); // contou o que havia de verdade na gaveta
  await a.S.agora();
  igual.deepEqual([caixa(m)["Devia ter"], caixa(m)["Diferença"]], [108, 15]);
  b.rede = "perde"; // chega à planilha, e a resposta se perde: o reenvio não pode contar de novo
  await b.S.agora().catch(() => {});
  await b.S.agora();
  igual.deepEqual([caixa(m)["Devia ter"], caixa(m)["Terminou com"], caixa(m)["Diferença"], caixa(m)["Ficou na gaveta"]], [123, 123, 0, 123]);
  igual.deepEqual(m.historico().filter((l) => l[1] === "Refez a conta").map((l) => [l[0], l[4]]), [["Planilha", "Devia ter: R$ 108,00 → R$ 148,00; Diferença: R$ 15,00 → -R$ 25,00; Chegou depois: Venda " + v.numero], ["Planilha", "Devia ter: R$ 148,00 → R$ 123,00; Diferença: -R$ 25,00 → R$ 0,00; Chegou depois: Sangria"]]);
  igual.equal(b.D.problemas.length, 1); // dois fechamentos do mesmo caixa: vale o primeiro que chegou
  igual.match(b.D.problemas[0].motivo, /já foi fechado por Ana/);
  b.C.sair(); await entra(b, "carlos", "forno-quente");
  await b.D.resolverProblema(0);
  await b.S.agora();
  await a.S.agora();
  igual.deepEqual(a.D.est.caixas.get(v.caixa), b.D.est.caixas.get(v.caixa));
  igual.equal(a.D.est.caixas.get(v.caixa).fechou, "Ana");
});

test("aparelho que não sabia do fechamento: o que ele registra depois vai para o caixa que abriu em seguida", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "bia", "sonho-de-creme");
  await a.D.abrirCaixa(100);
  await a.S.agora();
  await b.S.agora();
  await b.D.usarGaveta(a.D.gavetaDaqui());
  b.rede = "fora";
  await a.D.fecharCaixa(a.D.caixaAberto().id, 100);
  m.t += 6e5;
  await a.D.abrirCaixa(100);
  await a.S.agora();
  m.t += 6e5;
  await dinheiro(b, 50); // 40 reais, no caixa que o celular pensa que está aberto
  await b.D.mexerCaixa(b.D.caixaAberto().id, "Sangria", 25, "Cofre", await senhaDe(b, "bia", "sonho-de-creme"));
  b.rede = "boa";
  await b.S.agora();
  await a.S.agora();
  igual.deepEqual([caixa(m)["Devia ter"], caixa(m)["Vendas em dinheiro"], caixa(m)["Diferença"]], [100, 0, 0]); // o primeiro continua como fechou
  igual.equal((await resumo(a)).esperado, 115);
  igual.equal((await resumo(b)).esperado, 115);
  igual.equal(b.D.caixaAberto().id, a.D.caixaAberto().id);
  igual.deepEqual([a.D.problemas.length, b.D.problemas.length], [0, 0]);
});

test("cancelar venda paga em dinheiro com o caixa aberto em outra gaveta continua barrado", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "carlos", "forno-quente");
  await b.D.abrirCaixa(50);
  const v = await dinheiro(b, 10);
  await b.S.agora();
  await a.S.agora();
  await a.D.abrirCaixa(100);
  await recusa(a.D.cancelarVenda(v.id, {}, await a.C.liberar("carlos", "forno-quente")), /no caixa de “Celular”/);
  await a.D.fecharCaixa(a.D.caixaAberto().id, 100);
  await a.D.usarGaveta(b.D.gavetaDaqui());
  await a.D.cancelarVenda(v.id, {}, await a.C.liberar("carlos", "forno-quente")); // agora é a mesma gaveta
  igual.equal((await resumo(a)).esperado, 50);
});

test("a mesma conta quitada em dois aparelhos, um deles sem internet: vale a primeira, e a segunda espera uma decisão", async () => {
  const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "carlos", "forno-quente");
  await a.D.abrirCaixa(100); await b.D.abrirCaixa(50);
  await vende(a, "Pão", 10, { forma: "Fiado" }); // 8 reais
  await a.S.agora(); await b.S.agora();
  const id = Array.from(b.D.est.financeiro.values())[0].id;
  b.rede = "fora";
  await b.D.receberFiado([id], 3, { forma: "Dinheiro", doCaixa: true }); // uma parte, no celular
  await a.D.quitar(id, { forma: "Dinheiro", doCaixa: true }); // e tudo, no balcão
  await a.S.agora();
  b.rede = "boa";
  await b.S.agora();
  igual.deepEqual(b.D.problemas.map((p) => p.motivo), ["Essa conta já foi recebida em outro aparelho, em 28/12/2026."]);
  igual.deepEqual(m.linhas("Financeiro").map((l) => [l.Valor, l["Situação"]]), [[8, "Pago"], [3, "Pago"]]); // o que entrou em cada gaveta continua escrito
  await b.D.resolverProblema(0);
  igual.deepEqual([(await resumo(a)).esperado, (await resumo(b)).esperado], [108, 53]);
  /* mudar depois uma conta que já se sabe que está paga continua valendo, e reabrir também */
  await b.D.lancar(Object.assign({}, b.D.est.financeiro.get(id), { obs: "Pagou com nota de 10" }));
  await b.S.agora();
  igual.deepEqual([b.D.problemas.length, m.linhas("Financeiro")[0]["Observação"]], [0, "Pagou com nota de 10"]);
});

test("a gravação que para no meio, em qualquer passo, com outro aparelho fechando o caixa antes de ela ser refeita: nada se perde nem conta duas vezes", async () => {
  const cena = async (passo) => {
    const m = mundo(), a = await comEquipe(m), b = await outro(m, "Celular", "carlos", "forno-quente"), min = () => { m.t += 60000; };
    await b.D.usarGaveta(a.D.gavetaDaqui());
    await a.D.abrirCaixa(100);
    const c = a.D.caixaAberto();
    await vende(a, "Pão", 10, { forma: "Fiado" }); await dinheiro(a, 20); // 8 e 16 reais
    await dinheiro(a, 5); // 4 reais
    const cancelada = (await a.D.ultimasVendas(1))[0];
    await a.S.agora(); await b.S.agora();
    a.rede = b.rede = "fora";
    /* no balcão, sem internet: vende, recebe o fiado, retira, coloca, paga e cancela */
    min(); await dinheiro(a, 10);
    min(); await a.D.quitar(Array.from(a.D.est.financeiro.values())[0].id, { forma: "Dinheiro", doCaixa: true });
    min(); await a.D.mexerCaixa(c.id, "Sangria", 30, "Banco", await senhaDe(a, "bia", "sonho-de-creme"));
    min(); await a.D.mexerCaixa(c.id, "Suprimento", 5, "Moedas");
    min(); await a.D.lancar({ tipo: "Saída", categoria: "Outras despesas", descricao: "Gelo", valor: 7, vencimento: "2026-12-28", pago: true, pagoEm: "2026-12-28", forma: "Dinheiro", caixa: c.id }, 1, await senhaDe(a, "bia", "sonho-de-creme"));
    min(); await a.D.cancelarVenda(cancelada.id, { motivo: "Desistiu" }, await a.C.liberar("carlos", "forno-quente"));
    /* no celular, também sem internet: fecha a mesma gaveta e abre de novo */
    min(); await b.D.fecharCaixa(c.id, 90);
    min(); await b.D.abrirCaixa(90);
    min(); await a.D.mexerCaixa(c.id, "Suprimento", 2, "Troco"); // o balcão não sabe do fechamento: cai no caixa novo
    a.rede = b.rede = "boa";
    m.planilha.passos = 0; m.planilha.pararEm = passo;
    await a.S.agora();
    const parou = !!passo && m.planilha.passos >= passo;
    m.planilha.pararEm = 0;
    for (const x of [b, a, b, a]) igual.equal(await x.S.agora(), true, x.S.mensagem);
    igual.deepEqual([a.D.problemas, b.D.problemas].map((l) => l.map((p) => p.motivo)), [[], []]);
    const vindo = (x) => Array.from(x.D.est.caixas.values()).sort((p, q) => (p.abertura < q.abertura ? -1 : 1)).map((d) => [d.fundo, d.esperado, d.contado, d.diferenca, d.movs.map((y) => y.tipo + " " + y.valor), d.resumo && [d.resumo.n, d.resumo.total, d.resumo.recebidos, d.resumo.pagos]]);
    igual.deepEqual(vindo(a), vindo(b));
    return { parou, tudo: [vindo(a), m.linhas("Financeiro").map((l) => [l["Descrição"], l.Valor, l["Situação"]]).sort(), m.linhas("Vendas").map((l) => [l["Número"], l["Situação"]]).sort(), m.linhas("Produtos").map((l) => l.Estoque),
      m.historico().filter((l) => l[1] !== "Refez a conta").map((l) => l.join(" | ").replace(/Devia ter: [^;]*|Diferença: [^;]*/g, "").replace(/(Suprimento \| Caixa \| )(Balcão|Celular)/, "$1")).sort()] }; // em qual dos dois caixas caiu, o histórico diz com o que se sabia na hora
  };
  const certo = await cena(0);
  igual.deepEqual(certo.tudo[0], [[100, 100, 90, -10, ["Sangria 30", "Suprimento 5"], [3, 32, 8, 7]], [90, undefined, undefined, undefined, ["Suprimento 2"], undefined]]);
  let paradas = 0;
  for (let passo = 1; passo < 150; passo++) {
    const r = await cena(passo);
    if (!r.parou) break;
    paradas += 1;
    igual.deepEqual(r.tudo, certo.tudo, "parou no passo " + passo);
  }
  igual.ok(paradas > 20, "a gravação parou em " + paradas + " pontos");
});

/* ---------------- sorteio ---------------- */

/* Três aparelhos, duas gavetas (o Celular usa a do Balcão), rede que cai, resposta que se perde, relógios diferentes e
   planilha que para no meio. No fim, cada fechamento é refeito do zero, com tudo o que aconteceu até aquela hora, e tem de dar o mesmo. */
function sorteador(semente) { let s = semente; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
async function sortear(semente, passos) {
  const rnd = sorteador(semente), um = (l) => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const m = mundo(), a0 = await padaria(m), feitos = {}, aps = [a0, await outro(m, "Celular", "carlos", "forno-quente"), await outro(m, "Tablet", "carlos", "forno-quente")];
  await aps[1].D.usarGaveta(a0.D.gavetaDaqui());
  if (semente % 2) for (const a of aps) { a.adianta = int(-280, 280) * 1000; await a.S.agora(); } // relógios que não concordam
  for (let k = 0; k < passos; k++) {
    m.t += int(1000, 90000);
    const a = um(aps), D = a.D, c = D.caixaAberto(), x = rnd(), fez = (n) => { feitos[n] = (feitos[n] || 0) + 1; };
    const minhas = async () => (await D.ultimasVendas(10)).filter((v) => v.situacao !== "cancelada" && !D.caixaDeOutro(v));
    if (x < 0.1) {
      if (!c) { await D.abrirCaixa(int(0, 200)); fez("abriu"); } else if (rnd() < 0.55) { await D.fecharCaixa(c.id, int(0, 400)); fez("fechou"); }
    } else if (x < 0.2) {
      const u = c || D.ultimoFechamento();
      if (u) { await D.mexerCaixa(u.id, um(["Sangria", "Suprimento"]), int(1, 40), "x"); fez(c ? "mexeu" : "mexeu depois de fechar"); }
    } else if (x < 0.42) { await dinheiro(a, int(1, 30)); fez("vendeu"); } else if (x < 0.47) { await vende(a, "Pão", int(1, 30), { forma: um(["Pix", "Fiado"]) }); } else if (x < 0.54) {
      const v = um(await minhas());
      if (v) { await D.cancelarVenda(v.id, { motivo: "Sorteio" }); fez("cancelou"); }
    } else if (x < 0.6) {
      const v = um((await minhas()).filter((y) => y.itens[0].qtd > 1));
      if (v) { await D.devolver(v.id, { itens: [{ k: 0, p: v.itens[0].p, qtd: 1 }], forma: "Dinheiro", destino: "estoque" }); fez("devolveu"); }
    } else if (x < 0.65) {
      const l = um(Array.from(D.est.financeiro.values()).filter((y) => !y.pago));
      if (l) { await D.quitar(l.id, { forma: "Dinheiro", doCaixa: true }); fez("recebeu"); }
    } else if (x < 0.69) {
      if (c) { await D.lancar({ tipo: "Saída", categoria: "Outras despesas", descricao: "Gelo", valor: int(1, 20), vencimento: "2026-12-28", pago: true, pagoEm: "2026-12-28", forma: "Dinheiro", caixa: c.id }); fez("pagou"); }
    } else if (x < 0.77) a.rede = a.rede === "boa" ? "fora" : "boa"; else {
      if (a.rede === "boa" && rnd() < 0.2) a.rede = "perde";
      m.planilha.passos = 0;
      m.planilha.pararEm = rnd() < 0.2 ? int(1, 50) : 0;
      await a.S.agora();
      m.planilha.pararEm = 0;
    }
  }
  const juntar = async () => { for (let v = 0; v < 3; v++) for (const a of aps) { a.rede = "boa"; m.t += 5000; igual.equal(await a.S.agora(), true, a.S.mensagem); } };
  await juntar();
  for (const a of aps) while (a.D.problemas.length) {
    igual.match(a.D.problemas[0].motivo, /já foi|já tinha sido|passa do que|Para devolver tudo|não está na planilha/);
    await a.D.resolverProblema(0);
  }
  await juntar();
  return { m, aps, feitos };
}
async function conferir(m, aps, nome) {
  const quitou = m.linhas("Alterações").map((l) => JSON.parse(l._json)).filter((r) => r.tipo === "Conta" && /^(Recebeu|Pagou)$/.test(r.acao)), hora = new Map(quitou.map((r) => [r.alvo, r.data])); // conferida pelo histórico, e não pelo que a própria conta diz
  const ord = (mapa) => Array.from(mapa.values()).sort((p, q) => (p.id < q.id ? -1 : 1)), t = ord(aps[0].D.est.caixas), vendas = await aps[0].D.vendas("2000", "2100"), contas = ord(aps[0].D.est.financeiro);
  for (const a of aps.slice(1)) { igual.deepEqual(ord(a.D.est.caixas), t, nome); igual.deepEqual(ord(a.D.est.financeiro), contas, nome); }
  t.forEach((c) => {
    const l = m.linhas("Caixa").find((x) => x._id === c.id), ateLa = contas.filter((x) => !c.fechamento || (hora.get(x.id) || "") <= c.fechamento).map((x) => Object.assign({}, x, { hora: "" })), r = COMUM.resumoCaixa(c, vendas, ateLa), qual = nome + ": caixa de " + c.aparelho + " das " + c.abertura;
    if (!c.fechamento) return igual.equal(l["Devia ter"], "", qual);
    igual.deepEqual([c.esperado, c.diferenca, c.resumo.n, c.resumo.total, c.resumo.dinheiro, c.resumo.sangrias, c.resumo.suprimentos, c.resumo.recebidos, c.resumo.pagos], [r.esperado, U.r2(c.contado - r.esperado), r.n, r.total, r.dinheiro, r.sangrias, r.suprimentos, r.recebidos, r.pagos], qual);
    igual.deepEqual(c.resumo.formas.map((f) => [f.nome, f.valor]).sort(), r.formas.filter((f) => f.valor).map((f) => [f.nome, f.valor]).sort(), qual);
    igual.deepEqual([l["Devia ter"], l["Terminou com"], l["Diferença"], l["Ficou na gaveta"]], [c.esperado, c.contado, c.diferenca, COMUM.naGaveta(c)], qual);
  });
  igual.equal(m.linhas("Caixa").length, t.length, nome);
  /* cada venda, retirada e conta está no caixa que estava aberto naquela gaveta e naquela hora, chegue na ordem que chegar */
  const certo = (id, quando, oque) => id && igual.equal((COMUM.caixaDe(t, id, quando) || {}).id, id, nome + ": " + oque);
  vendas.forEach((v) => certo(v.caixa, v.data, "venda " + v.numero)); contas.forEach((x) => x.pago && certo(x.caixa, hora.get(x.id), x.descricao)); t.forEach((c) => c.movs.forEach((x) => certo(c.id, x.data, x.tipo)));
  igual.deepEqual(quitou.map((r) => r.alvo).sort(), contas.filter((x) => x.pago).map((x) => x.id).sort(), nome + ": cada conta quitada tem um nome no histórico, e um só");
  const passos = [].concat(...t.map((c) => c.movs.map((x) => x.id))), mexeu = m.linhas("Alterações").map((l) => JSON.parse(l._json)).filter((r) => r.tipo === "Caixa" && /^(Sangria|Suprimento)$/.test(r.acao));
  igual.deepEqual([new Set(passos).size, mexeu.length], [passos.length, passos.length], nome + ": cada retirada em uma gaveta só, e no histórico uma vez");
  igual.equal(new Set(m.linhas("Alterações").map((l) => l._id)).size, m.linhas("Alterações").length, nome + ": histórico repetido");
}
test("sorteio: dois aparelhos na mesma gaveta, sem internet e com queda no meio, e cada fechamento refeito do zero dá o mesmo", async () => {
  const soma = {}, [de, ate] = (process.env.SEMENTES || "1-15").split("-").map(Number); // SEMENTES=1-300 procura casos mais raros
  for (let s = de; s <= ate; s++) {
    const r = await sortear(s, 150);
    await conferir(r.m, r.aps, "semente " + s);
    Object.keys(r.feitos).forEach((k) => { soma[k] = (soma[k] || 0) + r.feitos[k]; });
  }
  ["abriu", "fechou", "mexeu", "mexeu depois de fechar", "vendeu", "cancelou", "devolveu", "recebeu", "pagou"].forEach((k) => igual.ok(soma[k] > 10, k + ": " + soma[k]));
});
