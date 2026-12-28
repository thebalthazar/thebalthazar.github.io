/* Padaria: dados de exemplo, inventados, para conhecer o sistema sem digitar nada.
   Sempre os mesmos para o mesmo dia (semente fixa) e feitos pelas mesmas regras das vendas de
   verdade, para os relatórios fecharem. Têm também uma equipe e o histórico do que ela fez.
   Nunca vão para a planilha. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, { ACESSO } = R;
  const { r2, r3 } = U;

  /* nome, categoria, tipo, unidade, preço, custo, procura, faz por dia (ou compra), mínimo, margem mínima, hora de pico: m manhã, a almoço, t tarde */
  const PRODUTOS = [
    ["Pão francês", "Pães", "P", "un", 1.1, 0.38, 100, 380, 40, null, "mt", "50 g, assado cinco vezes ao dia"],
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
  /* A senha de todos é "padaria". Quem administra, quem fica no balcão, e quem cobre as folgas. */
  const EQUIPE = [["Helena Prado", "helena", ACESSO.ADMIN], ["Ana Souza", "ana", ACESSO.USUARIO], ["Rafael Lima", "rafael", ACESSO.USUARIO]];
  /* preços que subiram no meio do caminho: [produto, antes, quantos dias atrás] */
  const REAJUSTES = [["Pão francês", 1, 34], ["Croissant de manteiga", 8.9, 34], ["Café expresso", 5.5, 21], ["Leite integral 1 L", 6.29, 12], ["Torta holandesa", 13.9, 6]];
  const CLIENTES = ["Dona Lúcia", "Seu Antônio", "Marcos da oficina", "Escola Girassol"];

  /* Sem as voltas de uma senha de verdade: aqui ela é pública, e o exemplo precisa abrir na hora */
  function acessoDe(k) { const sal = "exemplo" + (k + 1); return { sal, voltas: 0, prova: P.senha.prova(P.senha.assinar("padaria", sal)) }; }

  /* Logo inventada, para mostrar onde a da padaria aparece */
  const LOGO = "data:image/png;base64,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";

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

    const est = R.estadoVazio(), vendas = [], movimentos = [], alteracoes = [];
    EQUIPE.forEach((x, k) => est.usuarios.set("u-ex" + (k + 1), { id: "u-ex" + (k + 1), nome: x[0], login: x[1], perfil: x[2], ativo: true, temChave: false, acesso: acessoDe(k) }));
    const [helena, ana, rafael] = Array.from(est.usuarios.values());
    const olhar = { produto: (i) => est.produtos.get(i), conta: (i) => est.financeiro.get(i), caixa: (i) => est.caixas.get(i), venda: (i) => vendas.find((v) => v.id === i), usuario: (i) => est.usuarios.get(i), administradores: () => 1, get config() { return est.config; }, get formas() { return est.formas; }, get categorias() { return est.categorias; } };
    /* quem fez, quando, e se alguém autorizou: vira histórico pelas mesmas regras do uso de verdade */
    const aplicar = (op, quem, data, liberou) => {
      if (quem) ACESSO.notar(op, olhar).forEach((x) => alteracoes.push(Object.assign({ id: id("r"), data, quem: quem.id, nome: quem.nome }, x, { liberou: liberou ? liberou.nome : "", aparelho: aparelho.nome })));
      const d = R.aplicar(est, op); vendas.push.apply(vendas, d.vendas); movimentos.push.apply(movimentos, d.movimentos); if (d.cancelar) Object.assign(vendas[vendas.length - 1], { situacao: "cancelada", cancelada: d.cancelar.dados }); };
    const primeiro = U.somaDias(hoje, -(op.dias || 63));

    const taxas = { "Débito": 1.4, "Crédito": 3.2, "Vale-refeição": 5.5 };
    est.formas.forEach((f) => { f.taxa = taxas[f.nome] || 0; });
    est.config = Object.assign(est.config, { nome: "Padaria Exemplo", logo: LOGO, endereco: "Rua das Flores, 100, Centro", telefone: "(31) 5555-0100", margemMinima: 40, saldoInicial: 9500, saldoData: primeiro });

    const antigo = new Map(REAJUSTES.map((x) => [x[0], x[1]]));
    const itens = PRODUTOS.map((p, k) => {
      const x = { id: "p-ex" + (k + 1), nome: p[0], cat: p[1], tipo: { P: "Produção própria", R: "Revenda", I: "Insumo" }[p[2]], un: p[3], preco: p[4], custo: p[5], procura: p[6], lote: p[7], minimo: p[8], pico: p[10], controla: p[7] > 0 };
      aplicar({ op: "produto", alvo: x.id, campos: { codigo: String(k + 1), nome: p[0], descricao: p[11], categoria: p[1], tipo: x.tipo, unidade: p[3], preco: antigo.get(p[0]) || p[4], custo: p[5], margemMinima: p[9], controla: x.controla, minimo: p[8], perguntar: p[0] === "Pão francês" } });
      return x;
    });
    const produto = (x) => est.produtos.get(x.id), item = (nome) => itens[PRODUTOS.findIndex((p) => p[0] === nome)];
    const doTipo = (t) => itens.filter((x) => x.tipo === t && x.controla);
    const estoque = (tipo, data, linhas, quem) => { const l = linhas.filter((x) => x.qtd > 0 || x.contado != null); if (l.length) aplicar({ id: id("o"), op: "estoque", tipo, data, aparelho: aparelho.nome, operador: quem.nome, linhas: l.map((x) => Object.assign({ id: id("m") }, x)) }, quem, data); };
    const lancar = (l, quem, data) => { const x = Object.assign({ id: id("f"), tipo: "Saída", categoria: "", descricao: "", pago: false, pagoEm: "", forma: "", obs: "", origem: "", caixa: "" }, l); if (x.pago && !x.pagoEm) x.pagoEm = x.vencimento; aplicar({ op: "lancamento", lancamento: x }, quem, data); return x; };

    estoque("Saldo inicial", as(primeiro, 5, 0), doTipo("Revenda").concat(doTipo("Insumo")).map((x) => ({ p: x.id, contado: Math.round(x.lote * 0.9) })), helena);

    let numero = 0, abertoHoje = null;
    const agoraHora = U.hora(hoje);
    for (let d = primeiro; d <= U.dia(hoje); d = U.somaDias(d, 1)) {
      const ehHoje = d === U.dia(hoje), ds = U.semana(d);
      if (ehHoje && agoraHora < "06:00") break;
      const passou = (h, m) => !ehHoje || dois(h) + ":" + dois(m) <= agoraHora;
      const turno = ds === 0 || ds === 3 ? rafael : ana; // quem está no balcão
      REAJUSTES.forEach((x, k) => {
        if (U.somaDias(hoje, -x[2]) !== d || !passou(5, 40)) return;
        const p = produto(item(x[0]));
        aplicar({ op: "produto", alvo: p.id, campos: { preco: PRODUTOS.find((y) => y[0] === x[0])[4] } }, helena, as(d, 5, 40, k * 7));
      });

      /* o que os clientes vão pedir hoje, para a produção ficar perto disso */
      const pedidos = [];
      const n = Math.round(MOVIMENTO[ds] * entre(0.9, 1.1));
      for (let k = 0; k < n; k++) { const hora = pesado(HORAS.map((p, i) => ({ h: i, p })), (x) => x.p).h; pedidos.push([hora, Math.floor(acaso() * 60), Math.floor(acaso() * 60)]); }
      pedidos.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
      const procura = new Map();
      pedidos.forEach((t) => {
        const periodo = t[0] < 11 ? "m" : t[0] < 15 ? "a" : "t", cesta = (t[3] = new Map());
        const por = (x, chance) => { if (cesta.has(x.id) || !sorte(chance == null ? 1 : chance)) return; cesta.set(x.id, x.un === "kg" ? r3(entre(0.1, 0.3)) : x.nome === "Pão francês" ? pesado([[2, 9], [3, 8], [4, 16], [5, 18], [6, 14], [8, 12], [10, 15], [12, 5], [15, 3]], (y) => y[1])[0] : x.preco < 3 ? Math.ceil(entre(2, 8)) : sorte(0.22) ? 2 : 1); };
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
        return { p: x.id, qtd: x.lote > 100 ? Math.ceil(falta / 10) * 10 : Math.round(falta) }; // o pão francês sai em fornadas
      }), turno);
      fornada(5, 20, 0.68);
      /* segunda-feira: conta os ingredientes, que baixaram com a produção */
      if (ds === 1) estoque("Contagem", as(d, 5, 30), doTipo("Insumo").map((x) => ({ p: x.id, contado: Math.round(produto(x).estoque * entre(0.3, 0.5)) })), helena);

      /* compras: repõe o que passou do mínimo, terça e sexta, no meio das vendas da manhã */
      let comprou = !(ds === 2 || ds === 5) || !passou(9, 30);
      const comprar = () => {
        comprou = true;
        const porFornecedor = new Map();
        itens.filter((x) => x.tipo !== "Produção própria" && produto(x).estoque < x.minimo * 1.6).forEach((x) => { const f = FORNECEDOR[x.cat]; if (!porFornecedor.has(f)) porFornecedor.set(f, []); porFornecedor.get(f).push(x); });
        porFornecedor.forEach((lista, f) => {
          const linhas = lista.map((x) => ({ p: x.id, qtd: x.lote, custo: r2(x.custo * entre(0.97, 1.05)) }));
          const lote = id("o"), venc = U.somaDias(d, 14);
          aplicar({ id: lote, op: "estoque", tipo: "Compra", data: as(d, 9, 30), aparelho: aparelho.nome, operador: helena.nome, fornecedor: f, linhas: linhas.map((x) => Object.assign({ id: id("m") }, x)) }, helena, as(d, 9, 30));
          lancar({ categoria: "Fornecedores", descricao: "Compra de " + f, valor: r2(U.soma(linhas, (x) => x.qtd * x.custo)), vencimento: venc, pago: venc < U.dia(hoje) || (venc === U.dia(hoje) && passou(11, 0)), forma: "Pix", origem: "compra:" + lote }, helena, as(d, 9, 30, 1));
        });
      };

      /* caixa do dia */
      const caixa = { id: id("c"), aparelho: aparelho.nome, aparelhoId: aparelho.id, operador: turno.nome, abertura: as(d, 5, 50), fundo: 150, movs: [], fechamento: "" };
      if (passou(5, 50)) aplicar({ op: "caixa", faz: "abrir", caixa: Object.assign({}, caixa) }, turno, caixa.abertura);
      let segunda = false;
      pedidos.forEach((t) => {
        if (!passou(t[0], t[1])) return;
        if (!comprou && (t[0] > 9 || (t[0] === 9 && t[1] >= 30))) comprar();
        if (!segunda && t[0] >= 14) { segunda = true; fornada(14, 0, 1); }
        const linhas = Array.from(t[3].entries()).map((e) => ({ p: est.produtos.get(e[0]), qtd: e[1] })).filter((x) => !x.p.controla || x.p.estoque >= x.qtd)
          .map((x) => ({ p: x.p.id, codigo: x.p.codigo, nome: x.p.nome, un: x.p.unidade, cat: x.p.categoria, qtd: x.qtd, preco: x.p.preco, custo: x.p.custo, min: x.p.margemMinima, desc: 0 }));
        if (!linhas.length) return;
        const desconto = sorte(0.03) ? r2(R.fechar(linhas, 0).total * 0.05) : 0, total = R.fechar(linhas, desconto).total;
        let forma = pesado([["Pix", 34], ["Dinheiro", 23], ["Débito", 24], ["Crédito", 13], ["Vale-refeição", 5], ["Fiado", 1]], (x) => x[1])[0];
        if (forma === "Fiado" && total < 12) forma = "Pix";
        const cliente = forma === "Fiado" ? CLIENTES[Math.floor(acaso() * CLIENTES.length)] : "";
        const pagamento = R.pagamento(est.formas.find((f) => f.nome === forma), total, d, cliente);
        const abaixo = R.controleMargem(linhas, desconto, est.config.margemMinima).nivel === "bloqueia"; // passou com a senha de quem administra
        const nota = forma === "Dinheiro" ? [5, 10, 20, 50, 100].map((x) => Math.ceil(total / x) * x).find((x) => x >= total) : null;
        const venda = R.montarVenda({ id: id("v"), numero: "A-" + String(++numero).padStart(4, "0"), data: as(d, t[0], t[1], t[2]), aparelho: aparelho.nome, operador: turno.nome, quem: turno.id, caixa: caixa.id, itens: linhas, desconto, pagamentos: [pagamento], recebido: nota, troco: nota == null ? null : r2(nota - total), cliente, liberada: abaixo, liberadaPor: helena.nome });
        aplicar({ op: "venda", venda }, turno, venda.data, abaixo ? helena : null);
        if (cliente) {
          const venc = pagamento.recebe, quando = U.somaDias(d, Math.round(entre(6, 34))), pago = quando < U.dia(hoje);
          const conta = lancar({ tipo: "Entrada", categoria: "Fiado recebido", descricao: "Fiado de " + cliente + ", venda " + venda.numero, valor: total, vencimento: venc, origem: "fiado:" + venda.id });
          if (pago) lancar(Object.assign({}, conta, { pago: true, pagoEm: quando, forma: "Pix" }), U.semana(quando) === 0 || U.semana(quando) === 3 ? rafael : ana, as(quando, t[0], t[1]));
        }
        else if (sorte(0.004)) aplicar({ op: "cancelar", venda: venda.id, itens: venda.itens.map((i) => ({ p: i.p, qtd: i.qtd })), data: as(d, t[0], Math.min(59, t[1] + 2), t[2]), motivo: "Erro no registro", operador: turno.nome, liberadaPor: helena.nome }, turno, as(d, t[0], Math.min(59, t[1] + 2), t[2]), helena);
      });

      if (!comprou) comprar();

      /* sobras do dia: o que não dura até amanhã vira perda */
      if (passou(20, 5)) {
        estoque("Perda", as(d, 20, 5), doTipo("Produção própria").filter((x) => x.cat !== "Confeitaria" || sorte(0.4)).map((x) => ({ p: x.id, qtd: x.un === "kg" ? r3(Math.max(0, produto(x).estoque) * entre(0.7, 1)) : Math.round(Math.max(0, produto(x).estoque) * entre(0.6, 1)), motivo: sorte(0.85) ? "Sobra do dia" : "Quebra" })), turno);
      }
      const doDia = vendas.filter((v) => v.caixa === caixa.id);
      const emDinheiro = r2(U.soma(R.validas(doDia), (v) => U.soma(v.pagamentos.filter((p) => p.tipo === "Dinheiro"), (p) => p.valor)));
      if (passou(16, 0) && emDinheiro > 320) {
        caixa.movs = [{ tipo: "Sangria", valor: 200, data: as(d, 16, 0), motivo: "Cofre", por: turno.nome }];
        aplicar({ op: "caixa", faz: "mexer", caixa: Object.assign({}, caixa) }, turno, as(d, 16, 0));
      }
      if (passou(20, 15)) {
        const r = R.resumoCaixa(caixa, doDia, []), erro = sorte(0.72) ? 0 : r2(Math.round(entre(-12, 8)) / 2);
        Object.assign(caixa, { fechamento: as(d, 20, 15), fechou: turno.nome, esperado: r.esperado, contado: r2(r.esperado + erro), diferenca: erro, obs: "", resumo: { n: r.n, total: r.total, formas: r.formas, dinheiro: r.dinheiro, suprimentos: r.suprimentos, sangrias: r.sangrias, recebidos: r.recebidos, pagos: r.pagos } });
        aplicar({ op: "caixa", faz: "fechar", caixa }, turno, caixa.fechamento);
      } else abertoHoje = caixa;
    }

    /* contas da casa, com as dos próximos dois meses já previstas */
    const contas = [[5, "Aluguel", "Aluguel do ponto", 3400], [6, "Salários e encargos", "Folha de pagamento", 8600], [12, "Energia, água e gás", "Conta de luz", 1890], [15, "Energia, água e gás", "Gás do forno", 940], [20, "Impostos e taxas", "Guia do Simples Nacional", 2650], [10, "Outras despesas", "Contabilidade", 520], [18, "Embalagens e limpeza", "Sacos, caixas e limpeza", 610]];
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
      programa: "padaria", versao: 2, data: hoje, nome: est.config.nome, caixaAberto: abertoHoje && abertoHoje.id,
      tabelas: { produtos: Array.from(est.produtos.values()), financeiro: Array.from(est.financeiro.values()), caixas: Array.from(est.caixas.values()), formas: est.formas, categorias: est.categorias, config: est.config, usuarios: Array.from(est.usuarios.values()) },
      vendas, movimentos, alteracoes: alteracoes.filter((x) => x.data <= hoje),
    };
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
