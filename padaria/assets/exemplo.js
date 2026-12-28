/* Padaria: dados de exemplo, inventados, para conhecer o sistema sem digitar nada.
   Sempre os mesmos para o mesmo dia (semente fixa) e feitos pelas mesmas regras das vendas de
   verdade, para os relatórios fecharem. Nunca vão para a planilha. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras;
  const { r2, r3 } = U;

  /* nome, categoria, tipo, unidade, preço, custo, procura, faz por dia (ou compra), mínimo, margem mínima, hora de pico: m manhã, a almoço, t tarde */
  const PRODUTOS = [
    ["Pão francês", "Pães", "P", "kg", 19.9, 7.3, 100, 22, 2, null, "mt", "Vendido por peso, assado cinco vezes ao dia"],
    ["Pão de leite", "Pães", "P", "un", 1.8, 0.62, 22, 60, 10, null, "mt", ""],
    ["Baguete", "Pães", "P", "un", 8.5, 2.9, 13, 12, 3, null, "mt", ""],
    ["Pão integral", "Pães", "P", "un", 14.9, 5.6, 9, 7, 2, null, "m", "Fermentação natural, 500 g"],
    ["Broa de milho", "Pães", "P", "un", 6.5, 2.1, 8, 8, 2, null, "mt", ""],
    ["Pão de queijo", "Salgados", "P", "un", 4.5, 1.35, 46, 48, 10, null, "mt", ""],
    ["Coxinha de frango", "Salgados", "P", "un", 7.5, 2.7, 27, 26, 5, null, "at", ""],
    ["Empada de palmito", "Salgados", "P", "un", 8.9, 3.6, 10, 10, 3, null, "at", ""],
    ["Esfiha de carne", "Salgados", "P", "un", 7.9, 3.1, 15, 15, 4, null, "at", ""],
    ["Misto quente", "Salgados", "P", "un", 12.9, 4.6, 17, 0, 0, null, "ma", "Feito na hora, no pão francês"],
    ["Sonho de creme", "Confeitaria", "P", "un", 7.9, 2.6, 16, 16, 4, null, "t", ""],
    ["Croissant de manteiga", "Confeitaria", "P", "un", 9.9, 5.2, 14, 14, 3, null, "m", ""],
    ["Bolo de cenoura", "Confeitaria", "P", "fatia", 9.5, 2.8, 17, 16, 4, null, "mt", "Com cobertura de chocolate"],
    ["Torta holandesa", "Confeitaria", "P", "fatia", 14.9, 8.7, 6, 6, 2, null, "at", ""],
    ["Bolo de chocolate inteiro", "Confeitaria", "P", "un", 54.9, 22, 2, 2, 1, null, "t", "1,2 kg, serve 12 pessoas"],
    ["Café expresso", "Bebidas", "P", "un", 6, 1.1, 40, 0, 0, null, "ma", ""],
    ["Café com leite", "Bebidas", "P", "un", 7.5, 1.9, 36, 0, 0, null, "mt", ""],
    ["Suco de laranja 300 ml", "Bebidas", "P", "un", 10.9, 3.9, 15, 0, 0, null, "ma", "Natural, sem açúcar"],
    ["Refrigerante lata", "Bebidas", "R", "un", 6.5, 3.1, 18, 48, 24, null, "at", ""],
    ["Água mineral 500 ml", "Bebidas", "R", "un", 4, 1.2, 14, 48, 24, null, "at", ""],
    ["Queijo mussarela fatiado", "Frios", "R", "kg", 64.9, 46, 18, 12, 4, 25, "mt", ""],
    ["Presunto fatiado", "Frios", "R", "kg", 49.9, 35.5, 14, 10, 3, 25, "mt", ""],
    ["Leite integral 1 L", "Mercearia", "R", "un", 6.49, 5.35, 24, 96, 36, 12, "mt", ""],
    ["Manteiga 200 g", "Mercearia", "R", "un", 13.9, 9.8, 7, 24, 8, 25, "m", ""],
    ["Requeijão 200 g", "Mercearia", "R", "un", 10.9, 7.6, 5, 24, 6, 25, "m", ""],
    ["Geleia de morango", "Mercearia", "R", "un", 18.9, 11.5, 2, 12, 3, null, "m", ""],
    ["Farinha de trigo", "Insumos", "I", "kg", 0, 4.1, 0, 200, 75, null, "", "Saco de 25 kg"],
    ["Fermento biológico", "Insumos", "I", "kg", 0, 28, 0, 5, 2, null, "", ""],
    ["Açúcar refinado", "Insumos", "I", "kg", 0, 4.4, 0, 40, 15, null, "", ""],
    ["Ovos", "Insumos", "I", "dz", 0, 9.5, 0, 40, 12, null, "", ""],
    ["Café em grãos", "Insumos", "I", "kg", 0, 62, 0, 10, 4, null, "", ""],
  ];
  const FORNECEDOR = { Bebidas: "Distribuidora Boa Sede", Frios: "Laticínios Serra Azul", Mercearia: "Atacado Central", Insumos: "Moinho São Bento" };
  const MOVIMENTO = [74, 52, 54, 55, 58, 70, 92]; // vendas por dia, de domingo a sábado
  const HORAS = [0, 0, 0, 0, 0, 0, 7, 13, 12, 9, 6, 5, 6, 5, 4, 6, 9, 12, 10, 6]; // peso de cada hora
  const CLIENTES = ["Dona Lúcia", "Seu Antônio", "Marcos da oficina", "Escola Girassol"];

  /* op: agora, dias de história, aparelho que fica com os caixas */
  P.exemplo = function (op) {
    op = op || {};
    const hoje = op.agora || U.agora(), aparelho = op.aparelho || { id: "a-exemplo", nome: "Caixa 1" };
    let s = 20261228;
    const acaso = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const entre = (a, b) => a + acaso() * (b - a);
    const sorte = (chance) => acaso() < chance;
    const pesado = (lista, peso) => { let x = acaso() * U.soma(lista, peso); return lista.find((i) => (x -= peso(i)) <= 0) || lista[lista.length - 1]; };
    let serie = 0;
    const id = (p) => p + "-ex" + (++serie).toString(36);
    const dois = (n) => String(n).padStart(2, "0");
    const as = (d, h, m, seg) => d + "T" + dois(h) + ":" + dois(m) + ":" + dois(seg || 0);

    const est = R.estadoVazio(), vendas = [], movimentos = [];
    const aplicar = (op) => { const d = R.aplicar(est, op); vendas.push.apply(vendas, d.vendas); movimentos.push.apply(movimentos, d.movimentos); if (d.cancelar) Object.assign(vendas[vendas.length - 1], { situacao: "cancelada", cancelada: d.cancelar.dados }); };
    const primeiro = U.somaDias(hoje, -(op.dias || 63));

    const taxas = { "Débito": 1.4, "Crédito": 3.2, "Vale-refeição": 5.5 };
    est.formas.forEach((f) => { f.taxa = taxas[f.nome] || 0; });
    est.config = Object.assign(est.config, { nome: "Padaria Exemplo", endereco: "Rua das Flores, 100, Centro", telefone: "(11) 5555-0100", margemMinima: 40, saldoInicial: 9500, saldoData: primeiro });

    const itens = PRODUTOS.map((p, k) => {
      const x = { id: "p-ex" + (k + 1), cat: p[1], tipo: { P: "Produção própria", R: "Revenda", I: "Insumo" }[p[2]], un: p[3], preco: p[4], custo: p[5], procura: p[6], lote: p[7], minimo: p[8], pico: p[10], controla: p[7] > 0 };
      aplicar({ op: "produto", alvo: x.id, campos: { codigo: String(k + 1), nome: p[0], descricao: p[11], categoria: p[1], tipo: x.tipo, unidade: p[3], preco: p[4], custo: p[5], margemMinima: p[9], controla: x.controla, minimo: p[8] } });
      return x;
    });
    const produto = (x) => est.produtos.get(x.id), item = (nome) => itens[PRODUTOS.findIndex((p) => p[0] === nome)];
    const doTipo = (t) => itens.filter((x) => x.tipo === t && x.controla);
    const estoque = (tipo, data, linhas, mais) => { const l = linhas.filter((x) => x.qtd > 0 || x.contado != null); if (l.length) aplicar(Object.assign({ id: id("o"), op: "estoque", tipo, data, aparelho: aparelho.nome, operador: "", linhas: l.map((x) => Object.assign({ id: id("m") }, x)) }, mais)); };
    const lancar = (l) => { const x = Object.assign({ id: id("f"), tipo: "Saída", categoria: "", descricao: "", pago: false, pagoEm: "", forma: "", obs: "", origem: "", caixa: "" }, l); if (x.pago && !x.pagoEm) x.pagoEm = x.vencimento; aplicar({ op: "lancamento", lancamento: x }); return x; };

    estoque("Saldo inicial", as(primeiro, 5, 0), doTipo("Revenda").concat(doTipo("Insumo")).map((x) => ({ p: x.id, contado: Math.round(x.lote * 0.9) })));

    let numero = 0, abertoHoje = null;
    const agoraHora = U.hora(hoje);
    for (let d = primeiro; d <= U.dia(hoje); d = U.somaDias(d, 1)) {
      const ehHoje = d === U.dia(hoje), ds = U.semana(d);
      if (ehHoje && agoraHora < "06:00") break;
      const passou = (h, m) => !ehHoje || dois(h) + ":" + dois(m) <= agoraHora;

      /* o que os clientes vão pedir hoje, para a produção ficar perto disso */
      const pedidos = [];
      const n = Math.round(MOVIMENTO[ds] * entre(0.9, 1.1));
      for (let k = 0; k < n; k++) { const hora = pesado(HORAS.map((p, i) => ({ h: i, p })), (x) => x.p).h; pedidos.push([hora, Math.floor(acaso() * 60), Math.floor(acaso() * 60)]); }
      pedidos.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
      const procura = new Map();
      pedidos.forEach((t) => {
        const periodo = t[0] < 11 ? "m" : t[0] < 15 ? "a" : "t", cesta = (t[3] = new Map());
        const por = (x, chance) => { if (cesta.has(x.id) || !sorte(chance == null ? 1 : chance)) return; cesta.set(x.id, x.un === "kg" ? r3(x.preco > 40 ? entre(0.1, 0.3) : entre(0.2, 0.62)) : x.preco < 3 ? Math.ceil(entre(2, 8)) : sorte(0.22) ? 2 : 1); };
        const quantos = pesado([{ n: 1, p: 30 }, { n: 2, p: 34 }, { n: 3, p: 21 }, { n: 4, p: 10 }, { n: 5, p: 5 }], (x) => x.p).n;
        for (let k = 0; k < quantos; k++) por(pesado(itens.filter((x) => x.procura), (x) => x.procura * (x.pico.indexOf(periodo) >= 0 ? 1.5 : 0.5)));
        /* o que costuma sair junto */
        if (cesta.has(item("Pão francês").id)) { por(item("Leite integral 1 L"), 0.24); if (sorte(0.16)) { por(item("Queijo mussarela fatiado")); por(item("Presunto fatiado"), 0.6); } }
        if (cesta.has(item("Café expresso").id) || cesta.has(item("Café com leite").id)) por(item("Pão de queijo"), 0.34);
        cesta.forEach((q, p) => procura.set(p, (procura.get(p) || 0) + q));
      });
      const feito = new Map();
      const fornada = (h, m, parte) => estoque("Produção", as(d, h, m), doTipo("Produção própria").map((x) => {
        if (parte < 1) feito.set(x.id, (procura.get(x.id) || 0) * entre(1, 1.08) + (x.minimo > 1 ? x.minimo * 0.15 : 0));
        const falta = feito.get(x.id) * parte - (parte < 1 ? Math.max(0, produto(x).estoque) : U.soma(movimentos.filter((y) => y.p === x.id && y.tipo === "Produção" && y.data > d), (y) => y.qtd));
        return { p: x.id, qtd: x.un === "kg" ? Math.ceil(falta * 2) / 2 : Math.round(falta) };
      }));
      fornada(5, 20, 0.68);
      /* segunda-feira: conta os ingredientes, que baixaram com a produção */
      if (ds === 1) estoque("Contagem", as(d, 5, 30), doTipo("Insumo").map((x) => ({ p: x.id, contado: Math.round(produto(x).estoque * entre(0.3, 0.5)) })));

      /* compras: repõe o que passou do mínimo, terça e sexta */
      if ((ds === 2 || ds === 5) && passou(9, 30)) {
        const porFornecedor = new Map();
        itens.filter((x) => x.tipo !== "Produção própria" && produto(x).estoque < x.minimo * 1.6).forEach((x) => { const f = FORNECEDOR[x.cat]; if (!porFornecedor.has(f)) porFornecedor.set(f, []); porFornecedor.get(f).push(x); });
        porFornecedor.forEach((lista, f) => {
          const linhas = lista.map((x) => ({ p: x.id, qtd: x.lote, custo: r2(x.custo * entre(0.97, 1.05)) }));
          const lote = id("o"), venc = U.somaDias(d, 14);
          aplicar({ id: lote, op: "estoque", tipo: "Compra", data: as(d, 9, 30), aparelho: aparelho.nome, operador: "", fornecedor: f, linhas: linhas.map((x) => Object.assign({ id: id("m") }, x)) });
          lancar({ categoria: "Fornecedores", descricao: "Compra de " + f, valor: r2(U.soma(linhas, (x) => x.qtd * x.custo)), vencimento: venc, pago: venc < U.dia(hoje) || (venc === U.dia(hoje) && passou(11, 0)), forma: "Pix", origem: "compra:" + lote });
        });
      }

      /* caixa do dia */
      const caixa = { id: id("c"), aparelho: aparelho.nome, aparelhoId: aparelho.id, operador: ds === 0 || ds === 3 ? "Rafael" : "Ana", abertura: as(d, 5, 50), fundo: 150, movs: [], fechamento: "" };
      let segunda = false;
      pedidos.forEach((t) => {
        if (!passou(t[0], t[1])) return;
        if (!segunda && t[0] >= 14) { segunda = true; fornada(14, 0, 1); }
        const linhas = Array.from(t[3].entries()).map((e) => ({ p: est.produtos.get(e[0]), qtd: e[1] })).filter((x) => !x.p.controla || x.p.estoque >= x.qtd)
          .map((x) => ({ p: x.p.id, codigo: x.p.codigo, nome: x.p.nome, un: x.p.unidade, cat: x.p.categoria, qtd: x.qtd, preco: x.p.preco, custo: x.p.custo, min: x.p.margemMinima, desc: 0 }));
        if (!linhas.length) return;
        const desconto = sorte(0.03) ? r2(R.fechar(linhas, 0).total * 0.05) : 0, total = R.fechar(linhas, desconto).total;
        let forma = pesado([["Pix", 34], ["Dinheiro", 23], ["Débito", 24], ["Crédito", 13], ["Vale-refeição", 5], ["Fiado", 1]], (x) => x[1])[0];
        if (forma === "Fiado" && total < 12) forma = "Pix";
        const cliente = forma === "Fiado" ? CLIENTES[Math.floor(acaso() * CLIENTES.length)] : "";
        const pagamento = R.pagamento(est.formas.find((f) => f.nome === forma), total, d, cliente);
        const nota = forma === "Dinheiro" ? [5, 10, 20, 50, 100].map((x) => Math.ceil(total / x) * x).find((x) => x >= total) : null;
        const venda = R.montarVenda({ id: id("v"), numero: "A-" + String(++numero).padStart(4, "0"), data: as(d, t[0], t[1], t[2]), aparelho: aparelho.nome, operador: caixa.operador, caixa: caixa.id, itens: linhas, desconto, pagamentos: [pagamento], recebido: nota, troco: nota == null ? null : r2(nota - total), cliente });
        aplicar({ op: "venda", venda });
        if (cliente) {
          const venc = pagamento.recebe, quando = U.somaDias(d, Math.round(entre(6, 34))), pago = quando < U.dia(hoje);
          lancar({ tipo: "Entrada", categoria: "Fiado recebido", descricao: "Fiado de " + cliente + ", venda " + venda.numero, valor: total, vencimento: venc, pago, pagoEm: pago ? quando : "", forma: pago ? "Pix" : "", origem: "fiado:" + venda.id });
        }
        else if (sorte(0.004)) aplicar({ op: "cancelar", venda: venda.id, itens: venda.itens.map((i) => ({ p: i.p, qtd: i.qtd })), data: as(d, t[0], Math.min(59, t[1] + 2), t[2]), motivo: "Erro no registro", operador: caixa.operador });
      });

      /* sobras do dia: o que não dura até amanhã vira perda */
      if (passou(20, 5)) {
        estoque("Perda", as(d, 20, 5), doTipo("Produção própria").filter((x) => x.cat !== "Confeitaria" || sorte(0.4)).map((x) => ({ p: x.id, qtd: x.un === "kg" ? r3(Math.max(0, produto(x).estoque) * entre(0.7, 1)) : Math.round(Math.max(0, produto(x).estoque) * entre(0.6, 1)), motivo: sorte(0.85) ? "Sobra do dia" : "Quebra" })));
      }
      const doDia = vendas.filter((v) => v.caixa === caixa.id);
      const emDinheiro = r2(U.soma(R.validas(doDia), (v) => U.soma(v.pagamentos.filter((p) => p.tipo === "Dinheiro"), (p) => p.valor)));
      if (passou(16, 0) && emDinheiro > 320) caixa.movs.push({ tipo: "Sangria", valor: 200, data: as(d, 16, 0), motivo: "Cofre" });
      if (passou(20, 15)) {
        const r = R.resumoCaixa(caixa, doDia, []), erro = sorte(0.72) ? 0 : r2(Math.round(entre(-12, 8)) / 2);
        Object.assign(caixa, { fechamento: as(d, 20, 15), esperado: r.esperado, contado: r2(r.esperado + erro), diferenca: erro, obs: "", resumo: { n: r.n, total: r.total, formas: r.formas, dinheiro: r.dinheiro, suprimentos: r.suprimentos, sangrias: r.sangrias, recebidos: r.recebidos, pagos: r.pagos } });
      } else abertoHoje = caixa;
      aplicar({ op: "caixa", caixa });
    }

    /* contas da casa, com as dos próximos dois meses já previstas */
    const contas = [[5, "Aluguel", "Aluguel do ponto", 3900], [6, "Salários e encargos", "Folha de pagamento", 9800], [12, "Energia, água e gás", "Conta de luz", 1890], [15, "Energia, água e gás", "Gás do forno", 940], [20, "Impostos e taxas", "Guia do Simples Nacional", 2650], [10, "Outras despesas", "Contabilidade", 520], [18, "Embalagens e limpeza", "Sacos, caixas e limpeza", 610]];
    for (let m = U.inicioMes(primeiro); m <= U.somaMeses(U.inicioMes(hoje), 2); m = U.somaMeses(m, 1)) {
      contas.forEach((c) => {
        const venc = U.somaDias(m, c[0] - 1);
        if (venc < primeiro) return;
        const valor = r2(c[3] * (c[1] === "Aluguel" || c[1] === "Salários e encargos" ? 1 : 1 + ((U.diasEntre("2026-01-01", venc) * 7919) % 17 - 8) / 100));
        const atrasada = c[2] === "Contabilidade" && venc < U.dia(hoje) && venc >= U.somaDias(hoje, -31);
        lancar({ categoria: c[1], descricao: c[2], valor, vencimento: venc, pago: venc < U.dia(hoje) && !atrasada, forma: "Pix" });
      });
    }
    lancar({ categoria: "Manutenção", descricao: "Conserto da masseira", valor: 780, vencimento: U.somaDias(hoje, -22), pago: true, forma: "Pix" });
    lancar({ tipo: "Entrada", categoria: "Outras receitas", descricao: "Encomenda de coffee break", valor: 860, vencimento: U.somaDias(hoje, -9), pago: true, forma: "Pix" });

    return {
      programa: "padaria", versao: 1, data: hoje, nome: est.config.nome, caixaAberto: abertoHoje && abertoHoje.id,
      tabelas: { produtos: Array.from(est.produtos.values()), financeiro: Array.from(est.financeiro.values()), caixas: Array.from(est.caixas.values()), formas: est.formas, categorias: est.categorias, config: est.config },
      vendas, movimentos,
    };
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
