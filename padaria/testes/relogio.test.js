/* Aparelhos com o relógio errado. Uns minutos são comuns em computador de balcão, e a ordem das coisas decide o saldo
   do estoque e a conta do caixa: cada aparelho se acerta pelo relógio da planilha, sem mexer no do sistema. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, mundo, padaria, entra, vende, produto } = require("./mundo.js");
const { util: U } = P;

const MIN = 60000;
const doCaixa = (a) => Array.from(a.D.est.caixas.values()).sort((x, y) => (x.abertura < y.abertura ? 1 : -1))[0];
/* Carlos no computador e Ana no celular, cada um com o relógio que tiver */
async function dois(pc, cel) {
  const m = mundo(), b = await m.novo("Celular");
  const a = await (async () => { const novo = m.novo; m.novo = async (n, bd) => { const x = await novo(n, bd); x.adianta = pc; return x; }; const x = await padaria(m); m.novo = novo; return x; })();
  b.adianta = cel;
  await m.conectar(b);
  await entra(b, "ana", a.codigo, "pao-com-manteiga");
  await b.S.agora(); await a.S.agora();
  return { m, a, b };
}
const todos = async (...x) => { for (const y of x.concat(x)) igual.equal(await y.S.agora(), true); };

for (const [nome, pc, cel] of [["certos", 0, 0], ["celular 3 min atrasado", 0, -3 * MIN], ["celular 4 min adiantado", 0, 4 * MIN], ["computador 3 min atrasado", -3 * MIN, 0], ["um atrasado e o outro adiantado", -4 * MIN, 4 * MIN]]) {
  test("relógios: " + nome + ". A venda feita depois da contagem sai do saldo", async () => {
    const { m, a, b } = await dois(pc, cel);
    await a.D.movimentar({ tipo: "Contagem", linhas: [{ p: produto(a, "Pão").id, contado: 100 }] });
    await todos(a, b);
    igual.equal(produto(b, "Pão").estoque, 100);
    m.t += 20000;
    await vende(b, "Pão", 2);
    await todos(b, a);
    igual.deepEqual([produto(b, "Pão").estoque, produto(a, "Pão").estoque, m.linhas("Produtos")[0].Estoque], [98, 98, 98]);
    /* e o saldo digitado na planilha também é uma contagem */
    m.planilha.digitar("Produtos", 2, { Estoque: 50 });
    await todos(b, a);
    await vende(b, "Pão", 1); // logo em seguida, no mesmo segundo
    await todos(b, a);
    igual.deepEqual([produto(b, "Pão").estoque, produto(a, "Pão").estoque, m.linhas("Produtos")[0].Estoque], [49, 49, 49]);
  });

  test("relógios: " + nome + ". Caixa com dois aparelhos na mesma gaveta fecha certo", async () => {
    const { m, a, b } = await dois(pc, cel);
    await a.D.abrirCaixa(100);
    await todos(a, b);
    await b.D.usarGaveta(a.D.aparelho.id);
    m.t += 30000;
    await vende(b, "Pão", 10, { forma: "Dinheiro", caixa: b.D.caixaAberto().id });
    await todos(b, a);
    m.t += 30000;
    const r = await a.D.resumoCaixa(a.D.caixaAberto());
    igual.equal(r.esperado, 108);
    await a.D.fecharCaixa(a.D.caixaAberto().id, 108, "");
    await todos(a, b);
    for (const x of [a, b]) igual.deepEqual([doCaixa(x).esperado, doCaixa(x).contado, doCaixa(x).diferenca], [108, 108, 0], x.nome);
    igual.equal(m.historico().filter((l) => l[1] === "Refez a conta").length, 0);
    /* o próximo começa depois, e a venda do outro aparelho cai nele */
    m.t += 5000;
    await a.D.abrirCaixa(108);
    await todos(a, b);
    await vende(b, "Pão", 5, { forma: "Dinheiro", caixa: b.D.caixaAberto().id });
    await todos(b, a);
    igual.equal((await a.D.resumoCaixa(a.D.caixaAberto())).esperado, 112);
    igual.deepEqual([doCaixa(a).id, Array.from(a.D.est.caixas.values()).find((c) => c.fechamento).esperado], [a.D.caixaAberto().id, 108]);
  });
}

/* a hora que o aparelho dá ao próximo registro, em minutos de diferença para a certa */
const erra = async (m, x) => { const v = await vende(x, "Pão", 1); return Math.round((Date.parse(v.data + "Z") - Date.parse(U.agora(new Date(m.t)) + "Z")) / 1000); };

test("relógio com uma hora de diferença: o aparelho avisa e não inventa a hora", async () => {
  const { m, a, b } = await dois(0, 62 * MIN);
  igual.deepEqual([a.D.desvio, b.D.desvio, b.D.conexao.acerto], [0, 62, 0]);
  igual.equal(await erra(m, b), 62 * 60);
  b.adianta = 0; // a pessoa acertou a hora do aparelho
  igual.equal(await erra(m, b), 0);
  await todos(b);
  igual.deepEqual([b.D.desvio, b.D.conexao.acerto], [0, 0]);
});

test("relógio acertado depois: o acerto é desfeito na conversa seguinte, e vale também ao abrir de novo sem internet", async () => {
  const { m, b } = await dois(0, -3 * MIN);
  const perto = async (x) => { const s = await erra(m, x); igual.ok(Math.abs(s) <= 2, "errou por " + s + " s"); };
  await perto(b);
  await b.reabrir(); await entra(b, "ana", "pao-com-manteiga"); b.rede = "fora";
  await perto(b);
  b.rede = "boa"; b.adianta = 0;
  await todos(b); m.t += 60000;
  await perto(b);
  igual.ok(Math.abs(b.D.conexao.acerto) <= 1, String(b.D.conexao.acerto));
  await b.S.desconectar().catch(() => {});
});

test("internet lenta não é relógio errado: o acerto é só o que a demora não explica", async () => {
  const { m, a, b } = await dois(0, 0);
  for (const [ida, volta] of [[20000, 100], [100, 20000], [9000, 9000], [700, 0]]) { b.ida = ida; b.volta = volta; await todos(b); igual.equal(b.D.conexao.acerto, 0, ida + " e " + volta); }
  b.adianta = -90000; b.ida = 15000; b.volta = 15000;
  await todos(b);
  igual.ok(b.D.conexao.acerto >= 75 && b.D.conexao.acerto <= 90, "lenta: " + b.D.conexao.acerto);
  b.ida = 300; b.volta = 300;
  await todos(b);
  igual.ok(Math.abs(b.D.conexao.acerto - 90) <= 1, "rápida: " + b.D.conexao.acerto);
  igual.equal(a.D.conexao.acerto, 0);
  igual.ok(Math.abs(await erra(m, b)) <= 2);
});
