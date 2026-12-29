/* Devolver só uma parte da venda: valores, estoque, gaveta, fiado e planilha */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra, recusa } = require("./mundo.js");
const { util: U, regras: R } = P, { COMUM } = R;
const HOJE = "2026-12-28";

const pao = { p: "p", codigo: "1", nome: "Pão", un: "un", cat: "Pães", preco: 0.8, custo: 0.3 }, queijo = { p: "q", codigo: "2", nome: "Queijo", un: "kg", cat: "Frios", preco: 50, custo: 30 };
const monta = (itens, desconto, pagos) => {
  const f = R.fechar(itens, desconto);
  return R.montarVenda({ id: "v1", numero: "A-1", data: HOJE + "T08:00:00", itens, desconto, pagamentos: (pagos || [["Pix", f.total]]).map((x) => R.pagamento(forma(x[0]), x[1], HOJE, x[2])) });
};
const volta = (v, itens, extra) => COMUM.devolver(v, Object.assign({ id: "o1", data: HOJE + "T09:00:00", itens }, extra));

test("a parte devolvida leva a sua parte do desconto, e o resto continua fechando", () => {
  const v = monta([Object.assign({ qtd: 10 }, pao), Object.assign({ qtd: 0.5 }, queijo)], 3.3), x = volta(v, [{ k: 0, p: "p", qtd: 4 }], { motivo: "Veio murcho" });
  igual.deepEqual([v.total, x.valor], [29.7, 2.88]);
  igual.deepEqual(x.itens, [{ p: "p", codigo: "1", nome: "Pão", un: "un", cat: "Pães", qtd: 4, preco: 0.8, valor: 2.88, custo: 0.3 }]);
  igual.deepEqual(x.tirou, [{ forma: "Pix", tipo: "Pix", valor: 2.88 }]);
  const n = x.venda;
  igual.deepEqual([n.total, n.subtotal, n.desconto, n.itens[0].qtd, n.itens[0].total, n.itens[0].desc, n.pagamentos[0].valor, n.custo], [26.82, 29.8, 2.98, 6, 4.32, 0.48, 26.82, 16.8]);
  igual.deepEqual([n.devolvidos.length, n.devolvidos[0].motivo, n.devolvidos[0].destino], [1, "Veio murcho", "estoque"]);
  igual.equal(R.pagoCerto(n), true);
  igual.equal(v.itens[0].qtd, 10); // a venda recebida não muda
  igual.deepEqual(volta(n, [{ k: 0, p: "p", qtd: 4 }]), { venda: n, valor: 0, itens: [], tirou: [], fiado: 0, repetida: true });
});

test("o que não dá para devolver", () => {
  const v = monta([Object.assign({ qtd: 10 }, pao)], 0), erro = (vv, itens, extra) => volta(vv, itens, extra).erro;
  igual.match(erro(v, [{ k: 0, p: "p", qtd: 11 }]), /passa do que ainda está/);
  igual.match(erro(v, [{ k: 0, p: "q", qtd: 1 }]), /passa do que ainda está/);
  igual.match(erro(v, [{ k: 0, p: "p", qtd: -1 }]), /passa do que ainda está/);
  igual.match(erro(v, []), /Escolha/);
  igual.match(erro(v, [{ k: 0, p: "p", qtd: 10 }]), /cancele a venda/);
  igual.match(erro(Object.assign({}, v, { situacao: "cancelada" }), [{ k: 0, p: "p", qtd: 1 }]), /cancelada/);
  const s = Object.assign({}, v, { pagamentos: [R.pagamentoSinal({ valor: 7 }, HOJE), R.pagamento(forma("Pix"), 1, HOJE)] });
  igual.match(erro(s, [{ k: 0, p: "p", qtd: 5 }]), /veio do sinal/);
  igual.deepEqual(volta(s, [{ k: 0, p: "p", qtd: 1 }]).venda.pagamentos.map((p) => p.valor), [7, 0.2]);
});

test("o valor sai primeiro do fiado e depois da forma escolhida", () => {
  const v = monta([Object.assign({ qtd: 1 }, queijo), Object.assign({ qtd: 10 }, pao)], 0, [["Dinheiro", 20], ["Pix", 28], ["Fiado", 10, "Zé"]]);
  igual.deepEqual(volta(v, [{ k: 0, p: "q", qtd: 0.6 }], { forma: "Pix" }).tirou, [{ forma: "Fiado", tipo: "Fiado", valor: 10 }, { forma: "Pix", tipo: "Pix", valor: 20 }]);
  igual.deepEqual(volta(v, [{ k: 0, p: "q", qtd: 0.6 }], { forma: "Dinheiro" }).tirou.map((x) => [x.forma, x.valor]), [["Fiado", 10], ["Dinheiro", 20]]);
});

test("devolvendo aos poucos, nada some nem sobra centavo", () => {
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  for (let n = 0; n < 400; n++) {
    const itens = Array.from({ length: int(1, 4) }, (_, k) => ({ p: "p" + k, nome: "P" + k, un: k % 2 ? "kg" : "un", preco: int(10, 9000) / 100, custo: k === 1 ? null : int(1, 900) / 100, qtd: k % 2 ? int(50, 3000) / 1000 : int(1, 30) }));
    const f = R.fechar(itens, 0), desconto = rnd() < 0.5 ? U.r2(f.total * rnd() * 0.4) : 0, total = R.fechar(itens, desconto).total;
    if (!(total > 0.05)) continue;
    const parte = U.r2(total * rnd());
    let v = monta(itens, desconto, parte > 0 && parte < total ? [["Pix", parte], ["Dinheiro", U.r2(total - parte)]] : [["Crédito", total]]), saiu = 0;
    const era = itens.map((i) => i.qtd), voltou = itens.map(() => 0);
    for (let k = 0; k < 6; k++) {
      const q = int(0, v.itens.length - 1), i = v.itens[q], qtd = i.un === "un" ? int(1, i.qtd) : U.r3(i.qtd * rnd());
      if (!(qtd > 0)) continue;
      const x = COMUM.devolver(v, { id: "o" + k, data: HOJE + "T09:00:00", itens: [{ k: q, p: i.p, qtd }], forma: "Dinheiro" });
      if (x.erro) { igual.match(x.erro, /cancele a venda/); continue; }
      saiu = U.r2(saiu + x.valor); voltou[+i.p.slice(1)] = U.r3(voltou[+i.p.slice(1)] + qtd); v = x.venda;
      igual.equal(U.r2(v.total + saiu), total);
      igual.ok(R.pagoCerto(v), JSON.stringify(v.pagamentos));
      igual.ok(v.itens.every((y) => y.qtd > 0 && y.total >= 0 && y.desc >= 0) && v.pagamentos.every((p) => p.valor > 0 && p.taxa >= 0));
      igual.equal(U.r2(U.soma(v.itens, (y) => y.total)), v.total);
      igual.equal(U.r2(v.subtotal - v.desconto), v.total);
      igual.equal(v.devolvidos.length, new Set(v.devolvidos.map((d) => d.id)).size);
    }
    era.forEach((q, k) => { const resta = v.itens.filter((y) => y.p === "p" + k); igual.equal(U.r3((resta[0] ? resta[0].qtd : 0) + voltou[k]), q); });
  }
});

/* ---- no aplicativo e na planilha ---- */
async function vendida(m, pagos, abre) {
  const a = await padaria(m);
  await a.D.salvarProduto(null, { nome: "Queijo", unidade: "kg", preco: 50, custo: 30, controla: true }, 10);
  if (abre) await a.D.abrirCaixa(50, "");
  const itens = [item(produto(a, "Pão"), 10), item(produto(a, "Queijo"), 0.5)], f = R.fechar(itens, 0);
  const v = await a.D.vender({ itens, cliente: "Zé", pagamentos: (pagos || [["Pix", f.total]]).map((x) => R.pagamento(forma(x[0]), x[1], HOJE, x[0] === "Fiado" ? "Zé" : "")) });
  await a.S.agora();
  return { a, v };
}
const linhasItens = (m) => m.linhas("Itens vendidos").map((l) => [l.Produto, l.Quantidade, l.Total, l["Situação"], l._venda.replace(/^v-?[^/]*/, "v")]);

test("a planilha refaz a venda, põe a devolução como linha negativa e devolve o estoque", async () => {
  const m = mundo(), { a, v } = await vendida(m), b = await m.novo("Celular");
  await m.conectar(b);
  igual.deepEqual([produto(a, "Pão").estoque, produto(b, "Pão").estoque], [190, 190]);
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 4 }], forma: "Pix", destino: "estoque", motivo: "Sobrou da festa" });
  igual.deepEqual([(await a.D.venda(v.id)).total, produto(a, "Pão").estoque], [29.8, 194]);
  await a.S.agora(); await b.S.agora();
  const la = await a.D.venda(v.id), lb = await b.D.venda(v.id);
  igual.deepEqual(la, lb);
  igual.deepEqual([lb.total, lb.itens[0].qtd, lb.devolvidos[0].operador, produto(b, "Pão").estoque], [29.8, 6, "Carlos", 194]);
  const l = m.linhas("Vendas")[0];
  igual.deepEqual([l.Total, l.Itens, l.Pagamento], [29.8, "6 Pão; 0,5 kg Queijo", "Pix"]);
  igual.match(l["Observação"], /^Devolução em 28\/12 .*: 4 Pão, R\$ 3,20$/);
  igual.deepEqual(linhasItens(m), [["Pão", 10, 8, "Concluída", "v"], ["Queijo", 0.5, 25, "Concluída", "v"], ["Pão", -4, -3.2, "Concluída", "v/1"]]);
  igual.deepEqual(m.historico().pop(), ["Carlos", "Devolveu parte", "Venda", v.numero, "Itens: 4 Pão; Valor: R$ 3,20; Destino: volta ao estoque; Vendida por: Carlos; Motivo: Sobrou da festa", ""]);
  /* e uma segunda, seguida do cancelamento do resto */
  await b.C.entrar("carlos", "forno-quente");
  await b.D.devolver(v.id, { itens: [{ k: 1, p: produto(b, "Queijo").id, qtd: 0.2 }], forma: "Pix", destino: "perda", motivo: "Mofado" });
  await b.S.agora(); await a.S.agora();
  igual.deepEqual([produto(a, "Queijo").estoque, m.linhas("Movimentos").pop().Motivo, m.linhas("Movimentos").pop().Tipo], [9.5, "Devolução do cliente", "Perda"]);
  await a.D.cancelarVenda(v.id, { motivo: "Desistiu" });
  await a.S.agora(); await b.S.agora();
  igual.deepEqual(Array.from(new Set(linhasItens(m).map((x) => x[3]))), ["Cancelada"]);
  igual.equal(linhasItens(m).length, 4);
  igual.deepEqual([produto(a, "Pão").estoque, produto(b, "Pão").estoque, produto(b, "Queijo").estoque], [200, 200, 9.8]);
});

test("venda e devolução no mesmo envio, ou na carga inicial: a aba mostra o que saiu e o que voltou", async () => {
  for (const carga of [false, true]) {
    const m = mundo(), a = await padaria(m, carga ? "sozinho" : ""), p = produto(a, "Pão");
    const v = await a.D.vender({ itens: [item(p, 10)], pagamentos: [R.pagamento(forma("Pix"), 8, HOJE)] });
    await a.D.devolver(v.id, { itens: [{ k: 0, p: p.id, qtd: 4 }], forma: "Pix", destino: "estoque" });
    if (carga) await m.conectar(a); else await a.S.agora();
    await a.D.devolver(v.id, { itens: [{ k: 0, p: p.id, qtd: 1 }], forma: "Pix", destino: "estoque" });
    await a.S.agora();
    igual.deepEqual(linhasItens(m), [["Pão", 10, 8, "Concluída", "v"], ["Pão", -4, -3.2, "Concluída", "v/1"], ["Pão", -1, -0.8, "Concluída", "v/2"]], String(carga));
    igual.equal(m.linhas("Produtos").find((l) => l.Produto === "Pão").Estoque, 195);
  }
});

test("dinheiro da mesma gaveta baixa o esperado; de gaveta fechada, sai da de agora", async () => {
  const m = mundo(), { a, v } = await vendida(m, [["Dinheiro", 33]], true);
  const devia = async () => (await a.D.resumoCaixa(a.D.caixaAberto())).esperado;
  igual.equal(await devia(), 83);
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 5 }], forma: "Dinheiro", destino: "estoque" });
  igual.equal(await devia(), 79);
  igual.deepEqual(a.D.caixaAberto().movs || [], []);
  await a.D.fecharCaixa(a.D.caixaAberto().id, 79);
  await a.D.abrirCaixa(20, "");
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 1 }], forma: "Dinheiro", destino: "estoque" });
  igual.deepEqual(a.D.caixaAberto().movs.map((x) => [x.tipo, x.valor, x.motivo]), [["Sangria", 0.8, "Devolução da venda " + v.numero]]);
  igual.equal(await devia(), 19.2);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
});

test("fiado: abate da conta em aberto; se já foi pago, o dinheiro volta para a pessoa", async () => {
  const m = mundo(), { a, v } = await vendida(m, [["Fiado", 33]]);
  const conta = () => Array.from(a.D.est.financeiro.values()).filter((l) => l.origem === "fiado:" + v.id).map((l) => [l.tipo, l.valor, l.pago]);
  igual.deepEqual(conta(), [["Entrada", 33, false]]);
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 5 }], destino: "estoque" });
  igual.deepEqual(conta(), [["Entrada", 29, false]]);
  await a.D.receberFiado(Array.from(a.D.est.financeiro.values()).filter((l) => l.origem === "fiado:" + v.id).map((l) => l.id), 29, { forma: "Pix" });
  igual.deepEqual(conta(), [["Entrada", 29, true]]);
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 1 }], destino: "estoque" });
  igual.deepEqual(conta().sort(), [["Entrada", 29, true], ["Saída", 0.8, true]]);
  /* cancelar o resto devolve o que falta, e não tudo de novo */
  await a.D.cancelarVenda(v.id, { motivo: "Desistiu" });
  igual.equal(U.r2(U.soma(conta(), (l) => (l[0] === "Entrada" ? l[1] : -l[1]))), 0);
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  igual.equal(m.linhas("Financeiro").length, 3);
});

test("fiado pago em parte em outro aparelho: a devolução feita sem internet desconta do que sobrou", async () => {
  const m = mundo(), { a, v } = await vendida(m, [["Fiado", 33]]), b = await m.novo("Celular");
  await m.conectar(b); await b.C.entrar("carlos", "forno-quente");
  a.rede = "fora";
  await b.D.receberFiado(Array.from(b.D.est.financeiro.values()).filter((l) => l.origem === "fiado:" + v.id).map((l) => l.id), 20, { forma: "Pix" });
  await b.S.agora();
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 5 }], destino: "estoque" });
  igual.equal(a.D.fiadoDe("Zé").deve, 29);
  a.rede = "boa";
  await a.S.agora(); await b.S.agora();
  igual.deepEqual([a.D.fiadoDe("Zé").deve, b.D.fiadoDe("Zé").deve, m.linhas("Financeiro").map((l) => l.Valor).sort()], [9, 9, [20, 9]]);
});

test("a gravação que para no meio não desconta o fiado duas vezes, nem quando a conta zera", async () => {
  for (const tudo of [false, true]) for (let falha = 1; falha <= 60; falha++) {
    const m = mundo(), { a, v } = await vendida(m, [["Fiado", tudo ? 4 : 10], ["Pix", tudo ? 29 : 23]]);
    await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 5 }], forma: "Pix", destino: "estoque" });
    m.planilha.pararEm = falha;
    await a.S.agora();
    const parou = m.planilha.passos >= falha;
    m.planilha.pararEm = 0;
    await a.S.agora(); await a.S.agora();
    igual.deepEqual([a.D.problemas, a.D.fiadoDe("Zé").deve, m.linhas("Financeiro").filter((l) => l["Descrição"]).map((l) => l.Valor)], [[], tudo ? 0 : 6, tudo ? [] : [6]], tudo + " parada " + falha);
    if (!parou) break;
  }
});

test("usuário só devolve com autorização, e fica escrito de quem", async () => {
  const m = mundo(), { a, v } = await vendida(m), pedido = { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 2 }], forma: "Pix", destino: "estoque" };
  a.C.sair();
  await entra(a, "ana", a.codigo, "pão na chapa");
  await recusa(a.D.devolver(v.id, pedido), /precisa de um administrador/);
  await a.D.devolver(v.id, pedido, await a.C.liberar("carlos", "forno-quente"));
  await a.S.agora();
  igual.deepEqual(a.D.problemas, []);
  const d = (await a.D.venda(v.id)).devolvidos[0], h = m.historico().pop();
  igual.deepEqual([d.operador, d.liberou, h[0], h[1], h[5]], ["Ana", "Carlos", "Ana", "Devolveu parte", "Carlos"]);
});

test("devolução na fila não é desfeita pela cópia antiga que chega da planilha", async () => {
  const m = mundo(), { a, v } = await vendida(m), b = await m.novo("Celular");
  await m.conectar(b);
  await b.C.entrar("carlos", "forno-quente");
  /* a venda muda na planilha por outro aparelho enquanto este está sem internet */
  a.rede = "fora";
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 3 }], forma: "Pix", destino: "estoque" });
  await b.D.devolver(v.id, { itens: [{ k: 0, p: produto(b, "Pão").id, qtd: 2 }], forma: "Pix", destino: "estoque" });
  await b.S.agora();
  a.rede = "boa";
  await a.S.agora(); await b.S.agora();
  const x = await a.D.venda(v.id);
  igual.deepEqual([x.itens[0].qtd, x.total, x.devolvidos.length], [5, 29, 2]);
  igual.deepEqual(await b.D.venda(v.id), x);
  igual.deepEqual([produto(a, "Pão").estoque, produto(b, "Pão").estoque], [195, 195]);
});

test("os dois devolvem a mesma coisa sem internet: a segunda é recusada, e descartar põe a venda no lugar", async () => {
  const m = mundo(), { a, v } = await vendida(m), b = await m.novo("Celular");
  await m.conectar(b);
  await b.C.entrar("carlos", "forno-quente");
  a.rede = "fora";
  await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 8 }], forma: "Pix", destino: "estoque" });
  await b.D.devolver(v.id, { itens: [{ k: 0, p: produto(b, "Pão").id, qtd: 7 }], forma: "Pix", destino: "estoque" });
  await b.S.agora();
  a.rede = "boa";
  await a.S.agora(); await a.S.agora();
  igual.equal(a.D.problemas.length, 1);
  igual.match(a.D.problemas[0].motivo, /passa do que ainda está nesta venda/);
  await a.D.resolverProblema(0);
  await a.S.agora();
  igual.deepEqual([a.D.problemas.length, produto(a, "Pão").estoque, produto(b, "Pão").estoque], [0, 197, 197]);
  igual.deepEqual(await a.D.venda(v.id), await b.D.venda(v.id));
});

test("a gravação que para no meio não deixa devolução pela metade", async () => {
  for (let falha = 1; falha <= 60; falha++) {
    const m = mundo(), { a, v } = await vendida(m);
    await a.D.devolver(v.id, { itens: [{ k: 0, p: produto(a, "Pão").id, qtd: 4 }], forma: "Pix", destino: "perda" });
    m.planilha.pararEm = falha;
    await a.S.agora();
    const parou = m.planilha.pararEm && m.planilha.passos >= falha;
    m.planilha.pararEm = 0;
    await a.S.agora(); await a.S.agora();
    igual.deepEqual(a.D.problemas, [], "parada " + falha);
    igual.deepEqual(linhasItens(m), [["Pão", 10, 8, "Concluída", "v"], ["Queijo", 0.5, 25, "Concluída", "v"], ["Pão", -4, -3.2, "Concluída", "v/1"]], "parada " + falha);
    igual.deepEqual([m.linhas("Vendas")[0].Total, m.linhas("Produtos").find((x) => x.Produto === "Pão").Estoque, m.linhas("Movimentos").filter((x) => x.Tipo === "Perda").length], [29.8, 190, 1], "parada " + falha);
    igual.equal(m.historico().filter((x) => x[1] === "Devolveu parte").length, 1, "parada " + falha);
    if (!parou) break;
  }
});
