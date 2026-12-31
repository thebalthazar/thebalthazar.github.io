/* Vários aparelhos, uma planilha, internet ruim e gente mexendo na planilha ao mesmo tempo.
   No fim, todos precisam chegar aos mesmos números, sem venda perdida nem repetida. */
"use strict";
const test = require("node:test");
const igual = require("node:assert/strict");
["util", "regras", "banco", "dados", "sincronia"].forEach((m) => require("../assets/" + m + ".js"));
const { criarPlanilha } = require("./planilha-simulada.js");
const { util: U, regras: R, banco, criarDados, criarSincronia, conferirEndereco, lerConvite } = globalThis.Padaria;

const CHAVE = "chave-de-teste";
const forma = (nome) => R.FORMAS_PADRAO.find((f) => f.nome === nome);

function mundo(op) {
  op = op || {};
  const m = { t: Date.parse("2026-12-28T09:00:00Z"), aparelhos: [] }; // 6h em São Paulo
  m.relogio = () => new Date(m.t);
  m.planilha = criarPlanilha({ relogio: () => m.t });
  m.planilha.instalar();
  m.novo = async (nome, bd) => {
    const a = { nome, bd: bd || banco.memoria(), rede: "boa", perder: 0 };
    a.ligar = async () => {
      a.D = await criarDados(a.bd, { nomeAparelho: nome, relogio: m.relogio }).abrir();
      a.S = criarSincronia(a.D, {
        manual: true, conferir: (x) => x,
        buscar: async (url, o) => {
          m.t += 700;
          if (a.rede === "fora") throw new TypeError("Failed to fetch");
          if (a.perder === "ida") { a.perder = 0; throw new TypeError("Failed to fetch"); }
          const txt = JSON.stringify(m.planilha.enviar(o.body));
          if (a.perder === "volta") { a.perder = 0; throw new TypeError("Failed to fetch"); }
          return { ok: true, text: async () => txt };
        },
      });
      return a;
    };
    await a.ligar();
    m.aparelhos.push(a);
    return a;
  };
  m.conectar = async (a, enviar) => { const x = await a.S.sondar("https://x/exec", CHAVE); return a.S.conectar(x.con, enviar === undefined ? x.vazia : enviar); };
  return m;
}
const item = (p, qtd) => ({ p: p.id, codigo: p.codigo, nome: p.nome, un: p.unidade, cat: p.categoria, preco: p.preco, custo: p.custo, qtd });
const vende = (a, itens, nome) => {
  const f = R.fechar(itens, 0);
  return a.D.vender({ itens, pagamentos: [Object.assign(R.pagamento(forma(nome || "Pix"), f.total, U.dia(U.agora(new Date(2026, 11, 28)))), nome === "Fiado" ? { cliente: "Zé" } : {})] });
};
const produto = (a, nome) => Array.from(a.D.est.produtos.values()).find((p) => p.nome === nome);

/* Tudo que um aparelho mostra, em ordem fixa, para comparar com os outros */
async function retrato(a) {
  const ord = (x) => x.slice().sort((p, q) => (p.id < q.id ? -1 : 1));
  const e = a.D.est;
  return {
    produtos: ord(Array.from(e.produtos.values())), financeiro: ord(Array.from(e.financeiro.values())), caixas: ord(Array.from(e.caixas.values())), formas: e.formas, categorias: e.categorias, config: e.config,
    vendas: ord(await a.D.vendas("2000", "2100")), movimentos: ord(await a.D.movimentos("2000", "2100")),
  };
}

test("primeiro aparelho manda o que já tinha; o segundo recebe tudo e ganha outra letra", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Pão", unidade: "kg", preco: 20, custo: 8, controla: true }, 30);
  await a.D.configurar({ nome: "Padaria do Zé" });
  m.t += 5000;
  await vende(a, [item(produto(a, "Pão"), 2)]);
  igual.equal(await m.conectar(a), true);
  igual.equal(a.D.fila.length, 0);
  igual.equal(produto(a, "Pão").estoque, 28);
  igual.equal(m.planilha.linhas("Vendas").length, 1);
  const b = await m.novo("Celular");
  igual.equal(await m.conectar(b), true);
  igual.deepEqual(await retrato(b), await retrato(a));
  igual.equal(b.D.aparelho.letra, "B");
  igual.equal((await vende(b, [item(produto(b, "Pão"), 1)])).numero, "B-0001");
  igual.equal((await vende(a, [item(produto(a, "Pão"), 1)])).numero, "A-0002");
});

test("sem internet: vende, reinicia, volta a internet e entrega", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  a.rede = "fora";
  m.t += 60000;
  await vende(a, [item(produto(a, "Leite"), 4)]);
  igual.equal(await a.S.agora(), false);
  igual.equal(a.S.situacao, "offline");
  igual.equal(produto(a, "Leite").estoque, 20); // a tela já mostra o saldo novo
  await a.ligar(); // fechou e abriu o aplicativo
  igual.equal(a.D.fila.length, 1);
  igual.equal(produto(a, "Leite").estoque, 20);
  a.rede = "boa";
  igual.equal(await a.S.agora(), true);
  igual.equal(a.S.situacao, "ok");
  igual.equal(m.planilha.linhas("Vendas").length, 1);
  igual.equal(m.planilha.linhas("Produtos")[0].Estoque, 20);
});

test("resposta perdida: o reenvio não duplica", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  m.t += 60000;
  await vende(a, [item(produto(a, "Leite"), 4)]);
  a.perder = "volta";
  igual.equal(await a.S.agora(), false);
  igual.equal(m.planilha.linhas("Vendas").length, 1); // chegou lá, mas o aparelho não soube
  igual.equal(await a.S.agora(), true);
  igual.equal(m.planilha.linhas("Vendas").length, 1);
  igual.equal(produto(a, "Leite").estoque, 20);
});

test("reenvio muito depois: outro aparelho já gravou 400 vendas no meio, e nem assim duplica", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 5000);
  await m.conectar(a);
  const b = await m.novo("Celular");
  await m.conectar(b);
  m.t += 60000;
  await vende(a, [item(produto(a, "Leite"), 4)]);
  a.perder = "volta";
  await a.S.agora();
  a.rede = "fora"; // ficou sem internet a tarde toda
  for (let k = 0; k < 400; k++) { m.t += 2000; await vende(b, [item(produto(b, "Leite"), 1)]); }
  igual.equal(await b.S.agora(), true, b.S.mensagem);
  await a.ligar();
  a.rede = "boa";
  igual.equal(await a.S.agora(), true, a.S.mensagem);
  igual.equal(m.planilha.linhas("Vendas").length, 401);
  igual.equal(produto(a, "Leite").estoque, 4596);
});

test("preço mudado na planilha chega ao balcão, e a venda na fila mantém o preço cobrado", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  m.t += 60000;
  const v = await vende(a, [item(produto(a, "Leite"), 1)]);
  m.planilha.digitar("Produtos", 2, { "Preço": "6,90" });
  await a.S.agora();
  igual.equal(produto(a, "Leite").preco, 6.9);
  igual.equal(m.planilha.linhas("Vendas")[0].Total, 6);
  igual.equal((await a.D.venda(v.id)).total, 6);
});

test("cancelamento na fila não é desfeito pela cópia antiga da venda", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  m.t += 60000;
  const v = await vende(a, [item(produto(a, "Leite"), 1)]);
  /* cancela enquanto o envio da venda está no ar, e a internet cai logo depois da resposta */
  const enviar = m.planilha.enviar;
  m.planilha.enviar = (x) => { const r = enviar(x); a.rede = "fora"; return r; };
  const buscar = a.S.agora();
  await a.D.cancelarVenda(v.id, { motivo: "Desistiu" });
  igual.equal(await buscar, false);
  igual.equal((await a.D.venda(v.id)).situacao, "cancelada");
  m.planilha.enviar = enviar;
  a.rede = "boa";
  await a.S.agora();
  igual.equal(m.planilha.linhas("Vendas")[0]["Situação"], "Cancelada");
  igual.equal(produto(a, "Leite").estoque, 24);
});

test("planilha já preenchida: o aparelho passa a usar os dados dela", async () => {
  const m = mundo();
  m.planilha.digitar("Produtos", 2, { Produto: "Sonho", "Preço": "8,50", "Descrição": "Creme" });
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Teste", preco: 1 });
  const x = await a.S.sondar("https://x/exec", CHAVE);
  igual.equal(x.vazia, false);
  igual.equal(x.produtos, 1);
  igual.deepEqual(m.planilha.propriedades.aparelhos, undefined); // espiar não registra o aparelho
  await a.S.conectar(x.con, false);
  igual.deepEqual(Array.from(a.D.est.produtos.values()).map((p) => [p.nome, p.preco, p.descricao]), [["Sonho", 8.5, "Creme"]]);
});

test("operação recusada vai para a lista de problemas e não trava as outras", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6 });
  await m.conectar(a);
  await a.D.executar([{ op: "lancamento", lancamento: { id: "f1", tipo: "Saída", valor: 0, vencimento: "2026-12-28", pago: true } }]);
  await a.D.salvarProduto(null, { nome: "Pão", preco: 1 });
  igual.equal(await a.S.agora(), true);
  igual.equal(a.D.problemas.length, 1);
  igual.match(a.D.problemas[0].motivo, /sem valor/);
  igual.equal(m.planilha.linhas("Produtos").length, 2);
  await a.D.resolverProblema(0, false);
  igual.equal(a.D.problemas.length, 0);
});

test("chave errada e endereço errado são explicados", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await igual.rejects(a.S.sondar("https://x/exec", "outra"), /chave não confere/);
  igual.throws(() => conferirEndereco("https://docs.google.com/spreadsheets/d/abc/edit"), /App da Web/);
  igual.throws(() => conferirEndereco("https://script.google.com/macros/s/AKf/dev"), /endereço de teste/);
  igual.throws(() => conferirEndereco("abc"), /deve começar/);
  igual.equal(conferirEndereco(" https://script.google.com/macros/s/AKf-_1/exec?x=1 "), "https://script.google.com/macros/s/AKf-_1/exec");
  igual.equal(conferirEndereco("https://script.google.com/a/macros/minha.com.br/s/AKf/exec"), "https://script.google.com/a/macros/minha.com.br/s/AKf/exec");
});

test("convite para outro aparelho leva endereço e chave", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.ligar({ url: "https://script.google.com/macros/s/AKf/exec", chave: "abç123" .replace("ç", "c") }, false);
  const link = a.S.convite("https://exemplo.com/padaria/#algo");
  igual.match(link, /^https:\/\/exemplo\.com\/padaria\/#conectar=/);
  igual.deepEqual(lerConvite(new URL(link).hash), { url: "https://script.google.com/macros/s/AKf/exec", chave: "abc123" });
  igual.equal(lerConvite("#conectar=lixo"), null);
});

test("histórico longo chega em páginas", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 5000);
  m.t += 5000;
  for (let k = 0; k < 1700; k++) { m.t += 1000; await vende(a, [item(produto(a, "Leite"), 1)]); }
  igual.equal(await m.conectar(a), true, a.S.mensagem);
  igual.equal(m.planilha.linhas("Vendas").length, 1700);
  const b = await m.novo("Celular");
  let paginas = 0;
  const enviar = m.planilha.enviar;
  m.planilha.enviar = (x) => { paginas++; return enviar(x); };
  igual.equal(await m.conectar(b), true);
  igual.equal(await b.D.contar("vendas"), 1700);
  igual.equal(paginas, 4); // sondagem + 3 páginas
  igual.equal(produto(b, "Leite").estoque, 3300);
});

test("desligar da planilha mantém a cópia e segue funcionando sozinho", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  a.rede = "fora";
  m.t += 60000;
  await vende(a, [item(produto(a, "Leite"), 4)]);
  await a.S.desconectar();
  await vende(a, [item(produto(a, "Leite"), 1)]);
  await a.ligar();
  igual.equal(produto(a, "Leite").estoque, 19);
  igual.equal(a.D.fila.length, 0);
  igual.equal(await a.D.contar("vendas"), 2);
});

test("venda em dinheiro de um caixa aberto em outro aparelho não é cancelada pela gaveta errada", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  const b = await m.novo("Celular");
  await m.conectar(b);
  await a.D.abrirCaixa(100); await b.D.abrirCaixa(50);
  m.t += 5000;
  const v = await vende(b, [item(produto(b, "Leite"), 2)], "Dinheiro");
  m.t += 5000;
  const pix = await vende(b, [item(produto(b, "Leite"), 1)], "Pix");
  for (const x of [b, a, b]) await x.S.agora();
  const gaveta = async (x) => (await x.D.resumoCaixa(x.D.caixaAberto())).esperado;
  igual.equal(a.D.caixaDeOutro(await a.D.venda(v.id)).aparelho, "Celular");
  await igual.rejects(a.D.cancelarVenda(v.id), /no caixa de “Celular”/);
  igual.equal((await a.D.venda(v.id)).situacao, "ok");
  igual.equal(produto(a, "Leite").estoque, 21);
  await a.D.cancelarVenda(pix.id); // Pix não está em gaveta nenhuma
  igual.equal(await gaveta(a), 100);
  /* com aquele caixa fechado, o dinheiro sai da gaveta de quem devolve */
  await b.D.fecharCaixa(b.D.caixaAberto().id, 62);
  for (const x of [b, a]) await x.S.agora();
  m.t += 5000;
  await a.D.cancelarVenda(v.id);
  igual.equal(await gaveta(a), 88);
  for (const x of [a, b]) await x.S.agora();
  igual.equal((await b.D.venda(v.id)).situacao, "cancelada");
  igual.equal(produto(b, "Leite").estoque, 24);
});

/* ---------- sorteio ---------- */
function sorteador(semente) { let s = semente; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

async function sortear(semente, passos, comContagem) {
  const rnd = sorteador(semente), um = (l) => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const m = mundo();
  const verdade = { vendas: new Map(), saldo: new Map(), produtos: 0 };
  const mexe = (id, q) => verdade.saldo.set(id, U.r3((verdade.saldo.get(id) || 0) + q));
  const a0 = await m.novo("Balcão");
  for (let k = 0; k < 12; k++) await a0.D.salvarProduto(null, { nome: "Item " + k, unidade: k % 3 ? "un" : "kg", preco: 5 + k, custo: 2 + k / 2, controla: true }, 100);
  a0.D.est.produtos.forEach((p) => verdade.saldo.set(p.id, 100));
  m.t += 60000;
  await m.conectar(a0);
  for (const nome of ["Celular", "Tablet"]) await m.conectar(await m.novo(nome));

  for (let k = 0; k < passos; k++) {
    m.t += int(1000, 40000);
    const a = um(m.aparelhos), D = a.D;
    const ps = Array.from(D.est.produtos.values()), x = rnd();
    if (x < 0.34) {
      const n = int(1, 3), itens = Array.from({ length: n }, () => { const p = um(ps); return item(p, p.unidade === "kg" ? int(50, 2500) / 1000 : int(1, 4)); });
      const v = await vende(a, itens, um(["Dinheiro", "Pix", "Crédito", "Fiado"]));
      verdade.vendas.set(v.id, true);
      itens.forEach((i) => mexe(i.p, -i.qtd));
    } else if (x < 0.42) {
      const vs = (await D.ultimasVendas(15)).filter((v) => v.situacao !== "cancelada" && verdade.vendas.get(v.id) && !D.caixaDeOutro(v));
      if (vs.length) {
        const v = um(vs);
        await D.cancelarVenda(v.id, { motivo: "Sorteio" });
        verdade.vendas.set(v.id, false);
        v.itens.forEach((i) => mexe(i.p, i.qtd));
      }
    } else if (x < 0.5) {
      const p = um(ps), tipo = um(["Compra", "Perda", "Produção"]), q = int(1, 20);
      await D.movimentar({ tipo, linhas: [{ p: p.id, qtd: q, custo: tipo === "Compra" ? int(1, 9) : undefined }], conta: tipo === "Compra" ? { valor: q * 3, pago: rnd() < 0.5, forma: "Dinheiro", doCaixa: true } : null });
      mexe(p.id, tipo === "Perda" ? -q : q);
    } else if (x < 0.53 && comContagem) {
      await D.movimentar({ tipo: "Contagem", linhas: [{ p: um(ps).id, contado: int(0, 120) }] });
    } else if (x < 0.57) {
      await D.salvarProduto(um(ps).id, { preco: int(3, 30), minimo: int(0, 9) });
    } else if (x < 0.6) {
      const c = D.caixaAberto();
      if (!c) await D.abrirCaixa(int(0, 200)); else if (rnd() < 0.5) await D.mexerCaixa(c.id, "Sangria", int(1, 50), "x"); else await D.fecharCaixa(c.id, int(0, 500));
    } else if (x < 0.63) {
      const l = um(Array.from(D.est.financeiro.values()).concat([null]));
      if (!l) await D.lancar({ tipo: "Saída", categoria: "Aluguel", valor: int(10, 900), vencimento: "2026-12-30", pago: false });
      else if (!l.pago) await D.quitar(l.id, { forma: um(["Dinheiro", "Pix"]), doCaixa: true });
    } else if (x < 0.64) {
      await D.configurar({ rodape: "Volte sempre " + k });
    } else if (x < 0.7) { // a pessoa mexe na planilha
      const linha = int(2, 1 + m.planilha.linhas("Produtos").length), y = rnd();
      const gesto = () => {
        if (y < 0.3) m.planilha.ordenar("Produtos", um(["Produto", "Preço", "Estoque"]), rnd() < 0.5);
        else if (y < 0.6) m.planilha.digitar("Produtos", linha, { "Preço": String(int(3, 40)) + ",50" });
        else if (y < 0.75) m.planilha.digitar("Financeiro", m.planilha.linhas("Financeiro").length + 2, { "Descrição": "Digitado " + k, Valor: String(int(5, 300)) });
        else if (y < 0.85 && comContagem) m.planilha.digitar("Produtos", linha, { Estoque: String(int(0, 200)) });
        else m.planilha.ordenar("Vendas", "Total", rnd() < 0.5);
      };
      if (rnd() < 0.5) m.planilha.entre = gesto; else gesto(); // às vezes, bem no meio de uma sincronização
    } else if (x < 0.76) {
      a.rede = a.rede === "boa" ? "fora" : "boa";
    } else if (x < 0.8) {
      await a.ligar();
    } else {
      a.perder = um([0, 0, 0, "ida", "volta"]);
      m.planilha.passos = 0;
      m.planilha.pararEm = rnd() < 0.15 ? int(1, 40) : 0; // queda do Google no meio da gravação
      await a.S.agora();
      m.planilha.pararEm = 0;
    }
  }
  for (const a of m.aparelhos) { a.rede = "boa"; a.perder = 0; }
  const juntar = async () => { for (let volta = 0; volta < 3; volta++) for (const a of m.aparelhos) { m.t += 5000; igual.equal(await a.S.agora(), true, a.S.mensagem); } };
  await juntar();
  /* a mesma conta quitada em dois aparelhos: vale a primeira, e quem administra descarta a outra. Nada mais pode ser recusado. */
  for (const a of m.aparelhos) while (a.D.problemas.length) { igual.match(a.D.problemas[0].motivo, /^Essa conta já foi (recebida|paga) em outro aparelho, em /, "semente " + semente); await a.D.resolverProblema(0); }
  await juntar();
  return { m, verdade };
}
async function conferir(m, verdade, comContagem, nome) {
  const r = await Promise.all(m.aparelhos.map(retrato));
  igual.deepEqual(r[1], r[0], nome + ": aparelho 2");
  igual.deepEqual(r[2], r[0], nome + ": aparelho 3");
  m.aparelhos.forEach((a) => { igual.equal(a.D.fila.length, 0); igual.deepEqual(a.D.problemas.map((p) => p.motivo), [], nome); });
  /* nenhuma venda perdida nem repetida, em lugar nenhum */
  igual.deepEqual(r[0].vendas.map((v) => [v.id, v.situacao === "ok"]), Array.from(verdade.vendas.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)), nome);
  const linhas = m.planilha.linhas("Vendas");
  igual.equal(linhas.length, verdade.vendas.size, nome);
  igual.equal(new Set(linhas.map((l) => l["Número"])).size, linhas.length, nome + ": número repetido");
  igual.equal(m.planilha.linhas("Itens vendidos").length, U.soma(r[0].vendas, (v) => v.itens.length), nome);
  igual.equal(linhas.filter((l) => l["Situação"] === "Cancelada").length, Array.from(verdade.vendas.values()).filter((x) => !x).length, nome);
  const itensPlanilha = m.planilha.linhas("Itens vendidos").filter((l) => l["Situação"] === "Cancelada").length;
  igual.equal(itensPlanilha, U.soma(r[0].vendas.filter((v) => v.situacao === "cancelada"), (v) => v.itens.length), nome);
  /* sem contagem no meio, o saldo é a soma exata do que entrou e saiu */
  if (!comContagem) r[0].produtos.forEach((p) => igual.equal(p.estoque, verdade.saldo.get(p.id), nome + ": saldo de " + p.nome));
  /* e o que se vê na aba é o que os aparelhos mostram */
  m.planilha.linhas("Produtos").forEach((l) => { const p = r[0].produtos.find((x) => x.id === l._id); igual.equal(l.Estoque, p.estoque); igual.equal(l["Preço"], p.preco); });
}

test("sorteio: 3 aparelhos, quedas e planilha mexida; o saldo bate com a soma exata", async () => {
  for (let s = 1; s <= 25; s++) { const { m, verdade } = await sortear(s, 220, false); await conferir(m, verdade, false, "semente " + s); }
});
test("sorteio com contagem de estoque nos dois lados: todos convergem", async () => {
  for (let s = 101; s <= 125; s++) { const { m, verdade } = await sortear(s, 220, true); await conferir(m, verdade, true, "semente " + s); }
});

test("relógio errado no aparelho é percebido na conversa com a planilha", async () => {
  const m = mundo(), certo = m.relogio;
  const a = await m.novo("Balcão");
  await m.conectar(a);
  igual.equal(a.D.desvio, 0);
  m.relogio = () => new Date(m.t + 12 * 60000);
  const b = await m.novo("Celular adiantado");
  m.relogio = certo;
  await m.conectar(b);
  igual.equal(b.D.desvio, 12);
  await b.S.desconectar();
  igual.equal(b.D.desvio, 0);
});

test("chave trocada: a venda na fila espera a chave nova e chega, sem recomeçar o histórico", async () => {
  const m = mundo();
  const a = await m.novo("Balcão"), b = await m.novo("Celular");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  await m.conectar(b);
  m.planilha.publicar(m.planilha.comChave("chave-nova"));
  m.t += 60000;
  await vende(b, [item(produto(b, "Leite"), 3)]);
  igual.equal(await b.S.agora(), false);
  igual.equal(b.S.codigo, "chave");
  igual.match(b.S.mensagem, /QR code novo/);
  igual.equal(b.D.fila.length, 1);
  await igual.rejects(b.S.renovar("https://x/exec", "errada"), /chave não confere/);
  igual.equal(b.D.conexao.chave, CHAVE);
  const cursor = b.D.cursor;
  igual.equal(await b.S.renovar("https://y/exec", "chave-nova"), true);
  igual.equal(b.D.conexao.url, "https://y/exec");
  igual.equal(b.D.fila.length, 0);
  igual.ok(b.D.cursor > cursor);
  await b.ligar(); // a ligação nova sobrevive a fechar e abrir
  igual.equal(b.D.conexao.chave, "chave-nova");
  igual.equal(await a.S.renovar("https://x/exec", "chave-nova"), true);
  igual.deepEqual(await retrato(a), await retrato(b));
  igual.equal(produto(a, "Leite").estoque, 21);
  igual.equal(m.planilha.linhas("Vendas").length, 1);
});

test("endereço de outra planilha não passa por renovação da ligação", async () => {
  const m = mundo();
  const a = await m.novo("Balcão");
  await a.D.salvarProduto(null, { nome: "Leite", preco: 6, custo: 5, controla: true }, 24);
  await m.conectar(a);
  const certa = m.planilha;
  m.planilha = criarPlanilha({ relogio: () => m.t, ident: "outra" });
  m.planilha.instalar();
  igual.equal(await a.S.renovar("https://x/exec", CHAVE), false);
  m.planilha = certa;
  igual.equal(await a.S.agora(), true);
  igual.equal(m.planilha.linhas("Produtos").length, 1);
});
