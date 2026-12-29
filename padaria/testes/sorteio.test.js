/* Três aparelhos, duas pessoas, rede que cai e gente mexendo na planilha, com tudo que há de novo:
   promoção, ficha técnica, devolução, encomenda, clientes. No fim, as contas são refeitas do zero e têm de bater. */
"use strict";
const test = require("node:test"), igual = require("node:assert/strict");
const { P, forma, mundo, item, produto, padaria, entra } = require("./mundo.js");
const { util: U, regras: R } = P, { COMUM } = R;
const HOJE = "2026-12-28";

function sorteador(semente) { let s = semente; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
const lista = (m) => Array.from(m.values());
const ver = (x) => (process.env.VER ? " " + JSON.stringify(x) : ""); // VER=1 mostra o que não bateu

async function sortear(semente, passos) {
  const rnd = sorteador(semente), um = (l) => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const m = mundo(), a0 = await padaria(m, "sozinho"), pr = (n) => produto(a0, n).id, conta = { recusas: 0, feitos: {} };
  await a0.D.salvarProduto(null, { nome: "Farinha", tipo: "Insumo", unidade: "kg", preco: 0, custo: 5, controla: true }, 500);
  await a0.D.salvarProduto(null, { nome: "Queijo", unidade: "kg", preco: 50, custo: 30, controla: true }, 80);
  await a0.D.salvarProduto(null, { nome: "Sonho", preco: 6, custo: 2, controla: true, promoPreco: 4, promoAte: "2026-12-31", validade: 2 }, 300);
  const receita = (rende, ...itens) => JSON.stringify({ rende, itens: itens.map((i) => ({ p: i[0], nome: i[1], un: i[2], qtd: i[3] })) });
  await a0.D.salvarProduto(pr("Pão"), { validade: 1, receita: receita(50, [pr("Farinha"), "Farinha", "kg", 2.5]) });
  await a0.D.salvarProduto(null, { nome: "Misto quente", preco: 9, custo: 3, controla: false, receita: receita(1, [pr("Pão"), "Pão", "un", 1], [pr("Queijo"), "Queijo", "kg", 0.04]) });
  await m.conectar(a0);
  const aps = [a0, await m.novo("Celular"), await m.novo("Tablet")];
  for (const a of aps.slice(1)) await m.conectar(a);
  await entra(aps[1], "ana", a0.codigo, "pão na chapa");
  await aps[1].S.agora(); await aps[2].C.entrar("carlos", "forno-quente");
  const adm = await a0.C.liberar("carlos", "forno-quente");
  const deBalcao = (D) => lista(D.est.produtos).filter((p) => p.tipo !== "Insumo");
  const compra = (D) => Array.from({ length: int(1, 3) }, () => { const p = um(deBalcao(D)), preco = COMUM.precoDe(p, HOJE); return Object.assign(item(p, p.unidade === "kg" ? int(50, 900) / 1000 : int(1, 9)), { preco }, preco < p.preco && { cheio: p.preco }); });
  const paga = (total, nomes, quem) => { const parte = nomes.length > 1 ? U.r2(total / 2) : total; return nomes.map((n, k) => R.pagamento(forma(n), k ? U.r2(total - parte) : parte, HOJE, n === "Fiado" ? quem : "")).filter((p) => p.valor > 0); };

  for (let k = 0; k < passos; k++) {
    m.t += int(1000, 40000);
    const a = um(aps), D = a.D, x = rnd(), lib = a === aps[1] ? adm : null;
    const vendas = async () => (await D.ultimasVendas(12)).filter((v) => v.situacao !== "cancelada" && !D.caixaDeOutro(v));
    const fez = (n) => { conta.feitos[n] = (conta.feitos[n] || 0) + 1; };
    if (x < 0.24) {
      const itens = compra(D), total = R.fechar(itens, 0).total, quem = um(["Zé", "Dona Lúcia"]);
      await D.vender({ itens, cliente: quem, pagamentos: paga(total, um([["Dinheiro"], ["Pix"], ["Fiado"], ["Fiado", "Pix"]]), quem) }, lib); fez("venda");
    } else if (x < 0.3) {
      const v = um(await vendas());
      if (v) { await D.cancelarVenda(v.id, { motivo: "Sorteio" }, lib); fez("cancelou"); }
    } else if (x < 0.42) {
      const v = um((await vendas()).filter((y) => !y.encomenda));
      if (!v) continue;
      const i = int(0, v.itens.length - 1), q = v.itens[i], qtd = q.un === "un" ? int(1, q.qtd) : U.r3(q.qtd * rnd());
      if (qtd > 0 && !COMUM.devolver(v, { id: "x", itens: [{ k: i, p: q.p, qtd }] }).erro) { await D.devolver(v.id, { itens: [{ k: i, p: q.p, qtd }], forma: "Pix", destino: um(["estoque", "perda"]), motivo: "Sorteio" }, lib); fez("devolveu"); }
    } else if (x < 0.5) {
      await D.movimentar({ tipo: "Produção", linhas: [{ p: pr("Pão"), qtd: int(10, 100) }] }); fez("produziu");
    } else if (x < 0.58) {
      const itens = compra(D), total = R.totalEncomenda(itens), s = rnd() < 0.5 ? U.r2(total * 0.3) : 0;
      await D.salvarEncomenda(null, { cliente: um(["Bar do João", "Dona Lúcia"]), telefone: "", itens, entrega: "2026-12-30T0" + int(6, 9) + ":00:00", obs: "", sinal: s ? { valor: s, forma: um(["Pix", "Dinheiro"]) } : null }); fez("encomendou");
    } else if (x < 0.68) {
      const e = um(lista(D.est.encomendas).filter((y) => y.situacao === "aberta")), y = rnd();
      if (!e) continue;
      if (y < 0.6) {
        const total = R.fechar(e.itens, 0).total, resta = U.r2(total - (e.sinal ? e.sinal.valor : 0));
        await D.vender({ itens: e.itens, encomenda: e.id, cliente: e.cliente, pagamentos: (e.sinal ? [R.pagamentoSinal(e.sinal, HOJE)] : []).concat(resta > 0 ? paga(resta, um([["Pix"], ["Fiado"]]), e.cliente) : []) }, lib); fez("entregou");
      } else if (y < 0.8) { await D.salvarEncomenda(e.id, Object.assign({}, e, { obs: "Mudou " + k }), lib); fez("mudou a encomenda"); }
      else { await D.cancelarEncomenda(e.id, { motivo: "Sorteio", sinal: um(["fica", "devolve"]), forma: "Pix" }, lib); fez("cancelou a encomenda"); }
    } else if (x < 0.72 && !lib) {
      const c = um(lista(D.est.clientes).concat([null]));
      if (c) await D.salvarCliente(c.id, { limite: um([null, int(0, 90)]) }); else await D.salvarCliente(null, { nome: "Cliente " + k, limite: int(1, 50) });
      await D.salvarProduto(pr("Sonho"), { promoPreco: um([null, 4, 4.5]) }); fez("cadastro");
    } else if (x < 0.76) {
      const linhas = m.linhas("Clientes").length, y = rnd(), gesto = () => {
        if (y < 0.4 && linhas) m.planilha.digitar("Clientes", int(2, 1 + linhas), { "Limite de fiado": String(int(0, 99)) });
        else if (y < 0.7) m.planilha.ordenar("Encomendas", um(["Cliente", "Total"]), rnd() < 0.5);
        else m.planilha.ordenar("Vendas", "Total", rnd() < 0.5);
      };
      if (rnd() < 0.5) m.planilha.entre = gesto; else gesto();
    } else if (x < 0.82) {
      a.rede = a.rede === "boa" ? "fora" : "boa";
    } else {
      if (a.rede === "boa" && rnd() < 0.2) a.rede = "perde"; // gravou, mas a resposta não voltou
      m.planilha.passos = 0;
      m.planilha.pararEm = rnd() < 0.2 ? int(1, 60) : 0; // queda do Google no meio da gravação
      await a.S.agora();
      m.planilha.pararEm = 0;
    }
  }
  const juntar = async () => { for (let v = 0; v < 3; v++) for (const a of aps) { a.rede = "boa"; m.t += 5000; igual.equal(await a.S.agora(), true, a.S.mensagem); } };
  await juntar();
  /* o que a planilha recusou (a mesma encomenda entregue por dois, venda devolvida e cancelada ao mesmo tempo) é descartado */
  for (const a of aps) while (a.D.problemas.length) {
    conta.recusas += 1;
    igual.match(a.D.problemas[0].motivo, /já tinha sido|já foi|passa do que|Para devolver tudo|parte veio do sinal|não está na planilha/); // a última: era de uma venda que também foi recusada
    await a.D.resolverProblema(0, false, adm);
  }
  await juntar();
  return { m, aps, conta };
}

async function conferir(m, aps, nome) {
  const ord = (l) => l.slice().sort((p, q) => (p.id < q.id ? -1 : 1));
  const retrato = async (a) => Object.assign(Object.fromEntries(["produtos", "financeiro", "clientes", "encomendas"].map((k) => [k, ord(lista(a.D.est[k]))])), { vendas: ord(await a.D.vendas("2000", "2100")), movimentos: ord(await a.D.movimentos("2000", "2100")) });
  const r = await Promise.all(aps.map(retrato)), t = r[0];
  igual.deepEqual(r[1], t, nome + ": aparelho 2");
  igual.deepEqual(r[2], t, nome + ": aparelho 3");
  aps.forEach((a) => igual.deepEqual([a.D.fila.length, a.D.problemas.length], [0, 0], nome));
  const ok = t.vendas.filter((v) => v.situacao !== "cancelada");
  /* saldo = todos os movimentos, do saldo inicial em diante, menos o que está em venda que vale */
  t.produtos.filter((p) => p.controla).forEach((p) => {
    const saiu = U.soma(ok, (v) => U.soma(v.itens.concat(v.consumo || []).filter((i) => i.p === p.id), (i) => i.qtd));
    igual.equal(p.estoque, U.r3(U.soma(t.movimentos.filter((x) => x.p === p.id), (x) => x.qtd) - saiu), nome + ": saldo de " + p.nome);
  });
  /* fiado em aberto = o que as vendas que valem ainda têm de fiado */
  t.vendas.forEach((v) => {
    const contas = t.financeiro.filter((l) => l.origem === "fiado:" + v.id), deve = v.situacao === "cancelada" ? 0 : U.r2(U.soma(v.pagamentos.filter((p) => p.tipo === "Fiado"), (p) => p.valor));
    igual.equal(U.r2(U.soma(contas, (l) => l.valor)), deve, nome + ": fiado de " + v.numero + ver([v.situacao, v.data, v.pagamentos.map((p) => [p.forma, p.valor]), (v.devolvidos || []).map((d) => [d.data, d.valor, d.tirou]), v.cancelada, contas.map((l) => [l.tipo, l.valor, l.pago, l.id])]));
    igual.ok(v.situacao === "cancelada" || R.pagoCerto(v), nome + ": pagamento de " + v.numero);
  });
  /* encomenda entregue tem uma venda só, e a aberta ou cancelada não tem nenhuma */
  t.encomendas.forEach((e) => {
    igual.deepEqual(ok.filter((v) => v.encomenda === e.id).map((v) => v.id), e.situacao === "entregue" ? [e.venda] : [], nome + ": " + e.numero + " " + e.situacao);
    const s = U.soma(t.financeiro.filter((l) => l.origem === "encomenda:" + e.id || (e.sinal && l.id === e.sinal.conta)), (l) => (l.tipo === "Entrada" ? l.valor : -l.valor));
    igual.equal(U.r2(s), e.sinal && !(e.situacao === "cancelada" && e.fim.sinal === "devolve") ? e.sinal.valor : 0, nome + ": sinal de " + e.numero);
  });
  igual.equal(new Set(t.encomendas.map((e) => e.numero)).size, t.encomendas.length, nome + ": número repetido");
  /* e as abas mostram a mesma coisa */
  const v = m.linhas("Vendas"), itens = m.linhas("Itens vendidos").filter((l) => l["Situação"] === "Concluída");
  igual.equal(v.length, t.vendas.length, nome);
  ok.forEach((x) => { const l = itens.filter((y) => y._venda.split("/")[0] === x.id); igual.equal(U.r2(U.soma(l, (y) => y.Total)), x.total, nome + ": itens vendidos na " + x.numero + ver([x, l.map((y) => [y._venda, y.Produto, y.Quantidade, y.Total])])); });
  igual.equal(U.r2(U.soma(itens, (l) => l.Total)), U.r2(U.soma(ok, (x) => x.total)), nome + ": itens vendidos");
  igual.equal(m.linhas("Encomendas").length, t.encomendas.length, nome);
  t.encomendas.forEach((e) => igual.equal(m.linhas("Encomendas").find((l) => l._id === e.id)["Situação"].toLowerCase(), e.situacao));
  t.vendas.forEach((x) => igual.equal(v.find((l) => l._id === x.id).Total, x.total, nome));
  igual.equal(new Set(m.linhas("Alterações").map((l) => l._id)).size, m.linhas("Alterações").length, nome + ": histórico repetido");
}

test("sorteio com as funções novas: aparelhos e planilha chegam à mesma conta, refeita do zero", async () => {
  const soma = {}, [de, ate] = (process.env.SEMENTES || "1-20").split("-").map(Number); // SEMENTES=1-300 procura casos mais raros
  let recusas = 0;
  for (let s = de; s <= ate; s++) {
    const { m, aps, conta } = await sortear(s, 170);
    await conferir(m, aps, "semente " + s);
    recusas += conta.recusas;
    Object.keys(conta.feitos).forEach((k) => { soma[k] = (soma[k] || 0) + conta.feitos[k]; });
  }
  ["venda", "cancelou", "devolveu", "produziu", "encomendou", "entregou", "mudou a encomenda", "cancelou a encomenda", "cadastro"].forEach((k) => igual.ok(soma[k] > 20, k + ": " + soma[k])); // o sorteio passou por tudo
  igual.ok(recusas > 0, "nenhuma recusa no sorteio");
});
