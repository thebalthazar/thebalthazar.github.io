/* Padaria: relatórios. Resultado, fluxo de caixa, mais vendidos, estoque, vendas e alterações.
   Cada aba carrega os dados e desenha duas vezes o mesmo conteúdo: na tela e no papel. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum, G = P.graficos;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;
  const LARGURA = 690; // gráfico no papel A4

  /* ---------------- período ---------------- */
  const mesDe = (d, n) => { const m = U.somaMeses(U.inicioMes(d), n); return [m, U.fimMes(m)]; };
  const PERIODOS = [
    { v: "hoje", t: "Hoje", f: (d) => [d, d] }, { v: "ontem", t: "Ontem", f: (d) => [U.somaDias(d, -1), U.somaDias(d, -1)] }, { v: "7", t: "Últimos 7 dias", f: (d) => [U.somaDias(d, -6), d] }, { v: "30", t: "Últimos 30 dias", f: (d) => [U.somaDias(d, -29), d] },
    { v: "mes", t: "Este mês até hoje", f: (d) => [U.inicioMes(d), d] }, { v: "passado", t: "Mês passado", f: (d) => mesDe(d, -1) }, { v: "ano", t: "Este ano", f: (d) => [d.slice(0, 4) + "-01-01", d] }, { v: "datas", t: "Escolher datas" },
  ];
  const DO_FLUXO = [
    { v: "mesTodo", t: "Este mês inteiro", f: (d) => mesDe(d, 0) }, { v: "p30", t: "Próximos 30 dias", f: (d) => [d, U.somaDias(d, 30)] }, { v: "misto", t: "30 dias antes e depois", f: (d) => [U.somaDias(d, -30), U.somaDias(d, 30)] }, { v: "seguinte", t: "Mês que vem", f: (d) => mesDe(d, 1) },
    { v: "30", t: "Últimos 30 dias", f: (d) => [U.somaDias(d, -29), d] }, { v: "passado", t: "Mês passado", f: (d) => mesDe(d, -1) }, { v: "datas", t: "Escolher datas" },
  ];
  const escolha = { geral: { v: "30" }, fluxo: { v: "misto" } }; // fica enquanto o aplicativo está aberto
  const periodoDe = (lista, e) => (e.v === "datas" ? [e.de, e.ate] : lista.find((p) => p.v === e.v).f(U.hoje()));
  const porExtenso = (de, ate) => (de === ate ? U.dataBR(de) : U.dataBR(de) + " a " + U.dataBR(ate));

  /* Período de comparação: mês com mês, senão a mesma quantidade de dias logo antes */
  function anterior(de, ate) {
    if (de === U.inicioMes(de) && U.inicioMes(ate) === de) { const m = U.somaMeses(de, -1); return [m, ate === U.fimMes(ate) ? U.fimMes(m) : U.somaMeses(ate, -1)]; }
    const n = U.diasEntre(de, ate) + 1;
    return [U.somaDias(de, -n), U.somaDias(de, -1)];
  }
  function seletor(lista, e, aoMudar) {
    const [de, ate] = periodoDe(lista, e);
    const sel = ui.escolha(lista.map((p) => ({ v: p.v, t: p.t })), e.v, { "aria-label": "Período", onchange: () => { if (sel.value === "datas") Object.assign(e, { de, ate }); e.v = sel.value; aoMudar(); } });
    const d1 = ui.data(de, { "aria-label": "De", onchange: () => mudarData() }), d2 = ui.data(ate, { "aria-label": "Até", onchange: () => mudarData() });
    const mudarData = () => { if (!d1.value || !d2.value) return; const [a, b] = [d1.value, d2.value].sort(); if (U.diasEntre(a, b) > 1100) { aviso("Escolha até 3 anos.", { tipo: "alerta" }); return; } Object.assign(e, { de: a, ate: b }); aoMudar(); };
    return h("div", { class: "filtros periodo" }, sel, e.v === "datas" ? h("div", { class: "datas" }, d1, h("span", null, "a"), d2) : h("span", { class: "fraco" }, porExtenso(de, ate)));
  }
  const semCifra = (v) => U.dinheiro(v).replace(/R\$\s/, ""); // em tabela cheia de valores, o R$ fica no título
  /* "12% acima do período anterior" */
  function contra(agora, antes) {
    if (!(antes > 0)) return "";
    const v = ((agora - antes) / antes) * 100;
    return Math.abs(v) < 0.5 ? "igual ao período anterior" : U.pct(Math.abs(v), 0) + (v > 0 ? " acima" : " abaixo") + " do período anterior";
  }
  const pecas = (lista) => lista.filter(Boolean);
  const tabelaDe = (titulo, op) => h("details", { class: "ver-tabela" }, h("summary", null, "Ver em tabela"), ui.tabela(Object.assign({ legenda: titulo, densa: true }, op)));

  /* Dia a dia até 45 dias, semana até meio ano, mês daí em diante */
  function agrupar(dias, somar) {
    const n = dias.length, modo = n <= 45 ? "dia" : n <= 184 ? "semana" : "mes";
    const chave = (d) => (modo === "dia" ? d : modo === "mes" ? d.slice(0, 7) : U.somaDias(d, -((U.semana(d) + 6) % 7)));
    const m = new Map();
    dias.forEach((x) => { const k = chave(x.data); if (!m.has(k)) m.set(k, { de: x.data, ate: x.data, dias: [] }); const g = m.get(k); g.ate = x.data; g.dias.push(x); });
    return Array.from(m.values()).map((g) => Object.assign(somar(g.dias), {
      rotulo: modo === "mes" ? U.MESES[+g.de.slice(5, 7) - 1].slice(0, 3) : n <= 7 ? U.DIAS[U.semana(g.de)].slice(0, 3) + " " + g.de.slice(8) : U.dataCurta(g.de),
      titulo: modo === "mes" ? U.mesExtenso(g.de) : g.de === g.ate ? U.DIAS[U.semana(g.de)] + ", " + U.dataCurta(g.de) : U.dataCurta(g.de) + " a " + U.dataCurta(g.ate),
    }));
  }
  const semNada = (texto) => ui.cartao(null, ui.vazio(texto || "Nenhuma venda nesse período."));

  /* ================= resultado ================= */
  const resultado = {
    titulo: "Resultado",
    async carregar(de, ate) {
      const D = P.app.D, [a, b] = anterior(de, ate);
      const [vendas, movimentos, antes, primeira] = await Promise.all([D.vendas(de, ate), D.movimentos(de, ate), D.vendas(a, b), D.primeiraVenda()]);
      const d = R.dre({ vendas, lancamentos: Array.from(D.est.financeiro.values()), movimentos, categorias: D.est.categorias, de, ate });
      return { de, ate, vendas, d, s: d.vendas, antes: primeira && U.dia(primeira) <= a ? R.resumo(antes) : null };
    },
    linhas(x) {
      const d = x.d, l = [["Vendas pelo preço de tabela", d.bruto], ["Descontos", -d.descontos], ["Receita de vendas", d.receita, "total"], ["Custo do que foi vendido", -d.cmv], ["Lucro bruto", d.lucroBruto, "total"], ["Taxas de cartão e vale", -d.taxas], ["Perdas de estoque", -d.perdas]];
      if (d.diferencas) l.push(["Diferenças de contagem", -d.diferencas]);
      d.despesas.forEach((e) => l.push([e.nome, -e.valor]));
      if (d.totalOutras) d.outras.forEach((e) => l.push([e.nome, e.valor]));
      l.push(["Resultado", d.resultado, "destaque"]);
      return l;
    },
    desenhar(x, papel) {
      const { d, s, antes } = x, D = P.app.D, um = x.de === x.ate;
      if (!s.n && !d.totalDespesas && !d.totalOutras) return semNada();
      const larg = papel ? LARGURA : null;
      let serie;
      if (um) { const p = R.porHorario(x.vendas), ds = U.semana(x.de); serie = p.horas.map((hr) => ({ rotulo: hr + "h", titulo: "Das " + hr + "h às " + (hr + 1) + "h", valor: U.r2(p.receita[ds][hr]), n: p.n[ds][hr], lucro: null })); }
      else serie = agrupar(R.porDia(x.vendas, x.de, x.ate), (g) => ({ valor: U.r2(U.soma(g, (y) => y.receita)), n: U.soma(g, (y) => y.n), lucro: U.r2(U.soma(g, (y) => y.lucro)) }));
      serie.forEach((y) => { y.extra = pecas([["Vendas", U.num(y.n)], y.lucro != null && ["Lucro bruto", U.dinheiro(y.lucro)]]); });
      const semTaxa = D.est.formas.filter((f) => f.ativa && /Cartão|Vale/.test(f.tipo) && !f.taxa && s.formas.some((y) => y.nome === f.nome)).map((f) => f.nome);
      return pecas([
        h("div", { class: "numeros" }, ui.numeroGrande("Faturamento", U.dinheiro(d.receita), antes ? contra(s.receita, antes.receita) : U.plural(s.n, "venda", "vendas")), ui.numeroGrande("Lucro bruto", U.dinheiro(d.lucroBruto), s.margem == null ? "sem custo cadastrado" : "margem de " + U.pct(s.margem)),
          ui.numeroGrande("Resultado", U.dinheiro(d.resultado), d.margemLiquida == null ? "depois de tudo pago" : U.pct(d.margemLiquida) + " do faturamento", { classe: d.resultado < 0 ? "numero-critico" : "" }), ui.numeroGrande("Venda média", U.dinheiro(s.ticket), U.plural(s.n, "venda", "vendas") + ", " + U.num(s.itensPorVenda, 1) + " itens cada")),
        s.semCusto > 0 && h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, U.dinheiro(s.semCusto) + " foram vendidos em produtos sem custo cadastrado. O lucro real é menor do que o mostrado aqui.")),
        semTaxa.length > 0 && !D.exemplo && !papel && h("p", { class: "recado" }, icone("info"), h("span", null, "A taxa de " + U.juntar(semTaxa) + " está em 0%. ", h("button", { type: "button", class: "elo", onclick: () => P.app.ir("ajustes/pagamento") }, "Informe a taxa da maquininha"), " para o resultado ficar certo.")),
        s.promocao.n > 0 && h("p", { class: "recado" }, icone("badge-percent"), h("span", null, U.dinheiro(s.promocao.receita) + " do faturamento saíram em promoção, " + U.dinheiro(s.promocao.abatido) + " abaixo do preço normal.")),
        s.n > 0 && ui.cartao(um ? "Vendas por hora" : "Faturamento " + (x.vendas.length && serie.length && U.diasEntre(x.de, x.ate) < 45 ? "por dia" : "no período"), [G.colunas({ titulo: "Faturamento", dados: serie, largura: larg }), !papel && tabelaDe("Faturamento", { linhas: serie, colunas: pecas([{ t: um ? "Hora" : "Data", v: (y) => y.titulo }, { t: "Vendas", n: true, v: (y) => U.num(y.n) }, { t: "Faturamento", n: true, v: (y) => U.dinheiro(y.valor) }, !um && { t: "Lucro bruto", n: true, v: (y) => U.dinheiro(y.lucro) }]) })]),
        h("div", { class: "colunas-2" },
          ui.cartao("Do faturamento ao resultado", ui.tabela({ legenda: "Demonstração do resultado", densa: true, leve: true, linhas: resultado.linhas(x), classe: (l) => (l[2] === "total" ? "linha-total" : l[2] === "destaque" ? "linha-destaque" : null), colunas: [{ t: "", leitor: "Conta", v: (l) => l[0] }, { t: "Valor", n: true, v: (l) => U.dinheiro(l[1]) }, { t: "% da receita", n: true, so: "medio", v: (l) => (d.receita > 0 ? U.pct((l[1] / d.receita) * 100) : "") }] }), { sub: "Despesas contam no mês do vencimento, pagas ou não. Compra de mercadoria não aparece aqui: o custo entra quando o produto é vendido." }),
          h("div", { class: "prosa-larga" }, s.formas.length > 0 && ui.cartao("Como os clientes pagaram", G.barras({ titulo: "Formas de pagamento", dados: s.formas.map((f) => ({ nome: f.nome, valor: f.valor, nota: U.pct((f.valor / s.receita) * 100, 0) + (f.taxa ? ", taxa de " + U.dinheiro(f.taxa) : "") })) })),
            s.categorias.length > 0 && ui.cartao("Faturamento por categoria", G.barras({ titulo: "Categorias", dados: s.categorias.slice(0, 10).map((c) => ({ nome: c.nome, valor: c.receita, nota: c.receita > c.semCusto ? "margem de " + U.pct(R.margem(c.receita - c.semCusto, c.custo), 0) : "sem custo" })) })))),
      ]);
    },
    csv: (x) => [["Resultado", porExtenso(x.de, x.ate)], ["Linha", "Valor", "% da receita"]].concat(resultado.linhas(x).map((l) => [l[0], U.r2(l[1]), x.d.receita ? U.r2((l[1] / x.d.receita) * 100) : null])),
  };

  /* ================= fluxo de caixa ================= */
  async function informarSaldo() {
    const D = P.app.D, c = D.est.config, valor = ui.dinheiro({ valor: c.saldoData ? c.saldoInicial : null }), em = ui.data(c.saldoData || U.hoje());
    return dialogo({ titulo: "Saldo de partida", sub: "Quanto havia somando banco e dinheiro, na abertura do dia escolhido. O fluxo de caixa parte daí.", classe: "dialogo-pequeno", corpo: h("div", { class: "campos" }, campo("Saldo", valor, { classe: "campo-6" }), campo("Na abertura do dia", em, { classe: "campo-6" })),
      acoes: [{ texto: "Voltar" }, { texto: "Salvar", principal: true, ao: async () => { if (valor.ler() == null || !em.ler()) throw new Error("Informe o saldo e a data."); await D.configurar({ saldoInicial: U.r2(valor.ler()), saldoData: em.ler() }); return true; } }] });
  }
  let modoFluxo = "";
  const fluxo = {
    titulo: "Fluxo de caixa", periodos: DO_FLUXO, chave: "fluxo",
    async carregar(de, ate) {
      const D = P.app.D, c = D.est.config, hoje = U.hoje();
      const partida = c.saldoData && c.saldoData < de ? c.saldoData : de;
      /* cartão vendido até 3 meses antes ainda pode cair dentro do período */
      const prazo = Math.max.apply(null, D.est.formas.map((f) => +f.prazo || 0).concat(31));
      const vendas = await D.vendas(U.somaDias(partida, -prazo), hoje);
      return { de, ate, hoje, f: R.fluxo({ vendas, lancamentos: Array.from(D.est.financeiro.values()), saldoInicial: c.saldoData ? c.saldoInicial : 0, dataSaldo: c.saldoData, de, ate, hoje }), temSaldo: !!c.saldoData };
    },
    desenhar(x, papel, refazer) {
      const { f } = x, larg = papel ? LARGURA : null, dias = f.linhas.length;
      if (!dias) return ui.cartao(null, ui.vazio("O período termina antes do saldo de partida, em " + U.dataBR(P.app.D.est.config.saldoData) + ".", botao("Mudar saldo de partida", { ao: acao(informarSaldo) })));
      const modo = modoFluxo || (dias <= 35 ? "dia" : dias <= 130 ? "semana" : "mes"), grupos = R.agruparFluxo(f.linhas, modo), previsto = f.linhas.some((l) => l.previsto), hojeEm = f.linhas.find((l) => l.data === x.hoje);
      const nome = (g) => (modo === "mes" ? U.mesExtenso(g.data) : g.data === g.ate ? U.DIAS[U.semana(g.data)].slice(0, 3) + ", " + U.dataCurta(g.data) : U.dataCurta(g.data) + " a " + U.dataCurta(g.ate));
      const rotulo = (g) => (modo === "mes" ? U.MESES[+g.data.slice(5, 7) - 1].slice(0, 3) : U.dataCurta(g.data));
      const atraso = { e: f.atrasados.filter((l) => l.tipo === "Entrada"), s: f.atrasados.filter((l) => l.tipo !== "Entrada") }, total = (l) => U.dinheiro(U.soma(l, (y) => y.valor));
      return pecas([
        !x.temSaldo && !papel && h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, "O saldo está partindo de zero. ", h("button", { type: "button", class: "elo", onclick: acao(informarSaldo) }, "Informe quanto havia no banco e na gaveta"), " para ver o saldo de verdade.")),
        h("div", { class: "numeros" }, ui.numeroGrande("Saldo no início", U.dinheiro(f.inicial), U.dataBR(f.de)), ui.numeroGrande("Entradas", U.dinheiro(f.entradas), "já sem as taxas"), ui.numeroGrande("Saídas", U.dinheiro(f.saidas), "contas e compras"), ui.numeroGrande(previsto ? "Saldo previsto" : "Saldo no fim", U.dinheiro(f.final), U.dataBR(f.ate) + (hojeEm && previsto ? ", hoje " + U.dinheiro(hojeEm.final) : ""), { classe: f.final < 0 ? "numero-critico" : "" })),
        f.menor && f.menor.final < 0 && h("p", { class: "recado recado-critico" }, icone("circle-alert"), h("span", null, "O saldo chega a " + U.dinheiro(f.menor.final) + " em " + U.dataBR(f.menor.data) + ". Antecipe recebimentos ou adie contas antes desse dia.")),
        ui.cartao("Saldo dia a dia", [G.linha({ titulo: "Saldo", marcar: "menor", largura: larg, dados: f.linhas.map((l) => ({ rotulo: U.dataCurta(l.data), titulo: U.DIAS[U.semana(l.data)] + ", " + U.dataCurta(l.data), valor: l.final, previsto: l.previsto, extra: [["Entradas", U.dinheiro(l.entradas)], ["Saídas", U.dinheiro(l.saidas)]] })) })],
          { sub: previsto ? "A parte tracejada conta só o que já está lançado: cartões a cair, contas a receber e a pagar. Vendas que ainda vão acontecer não entram." : null, acoes: x.temSaldo && !papel ? [botao("Mudar saldo de partida", { classe: "botao-pequeno", ao: acao(informarSaldo) })] : null }),
        ui.cartao("Entradas e saídas", [G.espelho({ titulo: "Entradas e saídas", largura: larg, dados: grupos.map((g) => ({ rotulo: rotulo(g), titulo: nome(g) + (g.previsto ? " (previsto)" : ""), cima: g.entradas, baixo: g.saidas, previsto: g.previsto })) }),
          h("div", { class: "tabela-abaixo" }, ui.tabela({ legenda: "Fluxo de caixa", densa: true, linhas: grupos, limite: papel ? 0 : 31, classe: (g) => g.previsto && "linha-prevista", pe: ["Total", semCifra(f.entradas), semCifra(-f.saidas), semCifra(f.final)], colunas: [{ t: "Período", v: (g) => [nome(g), g.previsto ? h("small", null, "previsto") : g.parcial && h("small", null, "parte prevista")] }, { t: "Entradas", n: true, v: (g) => (g.entradas ? semCifra(g.entradas) : "") }, { t: "Saídas", n: true, v: (g) => (g.saidas ? semCifra(-g.saidas) : "") }, { t: "Saldo", n: true, v: (g) => h("strong", { class: g.final < 0 ? "negativo" : null }, semCifra(g.final)) }] }))],
          { sub: "Valores em reais.", acoes: papel ? null : [ui.segmentos([{ v: "dia", t: "Dia" }, { v: "semana", t: "Semana" }, { v: "mes", t: "Mês" }], modo, (m) => { modoFluxo = m; refazer(); }, "Agrupar por")] }),
        h("div", { class: "colunas-2" }, ui.cartao("De onde veio", f.porEntrada.length ? G.barras({ titulo: "Entradas por origem", dados: f.porEntrada.map((y) => ({ nome: y.nome, valor: y.valor })) }) : ui.vazio("Nenhuma entrada.")), ui.cartao("Para onde foi", f.porSaida.length ? G.barras({ titulo: "Saídas por categoria", dados: f.porSaida.map((y) => ({ nome: y.nome, valor: y.valor })) }) : ui.vazio("Nenhuma saída."))),
        f.atrasados.length > 0 && h("p", { class: "recado" }, icone("clock"), h("span", null, "Contas em aberto com vencimento até hoje ficam de fora: " + U.juntar(pecas([atraso.s.length > 0 && total(atraso.s) + " a pagar", atraso.e.length > 0 && total(atraso.e) + " a receber"])) + ". Entram no dia em que forem quitadas.", !papel && [" ", h("button", { type: "button", class: "elo", onclick: () => P.app.ir("financeiro/pagar") }, "Ver contas")])),
      ]);
    },
    csv: (x) => [["Fluxo de caixa", porExtenso(x.f.de, x.f.ate)], ["Data", "Entradas", "Saídas", "Saldo", "Situação"]].concat(x.f.linhas.map((l) => [U.dataBR(l.data), l.entradas, l.saidas, l.final, l.previsto ? "Previsto" : "Realizado"])),
  };

  /* ================= mais vendidos ================= */
  const CRITERIOS = [{ v: "receita", t: "Faturamento" }, { v: "qtd", t: "Quantidade" }, { v: "lucro", t: "Lucro" }, { v: "n", t: "Vendas" }];
  const NOME_CRITERIO = { receita: "faturamento", qtd: "quantidade", lucro: "lucro bruto", n: "vendas" };
  let criterio = "receita", alvo = "";
  const SEMANA = [1, 2, 3, 4, 5, 6, 0];
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const valorDe = (x, c) => (c === "qtd" ? U.saldo(x.qtd, x.un) : c === "n" ? U.num(x.n) : U.dinheiro(x[c]));

  /* Frases prontas com o que os números mostram. Só entra o que tem volume para ser confiável. */
  function leituras(x) {
    const l = x.lista, r = [], b = (t) => h("strong", null, t);
    if (!l.length) return r;
    const total = U.soma(l, (y) => y.receita), topo = l.slice().sort((a, b2) => b2.receita - a.receita)[0];
    r.push(["star", [b(topo.nome), " é o que mais fatura: " + U.dinheiro(topo.receita) + ", " + U.pct((topo.receita / total) * 100, 0) + " do total."]]);
    const a = R.ranking(x.vendas, [], "receita").filter((y) => y.classe === "A");
    if (l.length >= 8) r.push(["layers", [b(U.plural(a.length, "produto", "produtos") + " de " + U.num(l.length)), " formam 80% do faturamento. São os que não podem faltar."]]);
    const p = x.horario;
    let pico = null;
    SEMANA.forEach((s) => p.horas.forEach((hr) => { if (p.dias[s] >= 1 && (!pico || p.receita[s][hr] > pico.v)) pico = { s, hr, v: p.receita[s][hr] }; }));
    if (pico && x.nDias >= 7) r.push(["clock", ["O horário mais forte é ", b((pico.s === 0 || pico.s === 6 ? "aos " : "às ") + U.DIAS_PL[pico.s] + ", das " + pico.hr + "h às " + (pico.hr + 1) + "h"), ": " + U.dinheiro(pico.v) + " em média."]]);
    const comVolume = l.filter((y) => y.tendencia != null && Math.max(y.n, 0) >= 15);
    const sobe = comVolume.filter((y) => y.tendencia >= 20).sort((m, n) => n.tendencia - m.tendencia)[0], cai = comVolume.filter((y) => y.tendencia <= -20).sort((m, n) => m.tendencia - n.tendencia)[0];
    if (sobe) r.push(["trending-up", [b(sobe.nome), " cresceu " + U.pct(sobe.tendencia, 0) + " em quantidade frente ao período anterior."]]);
    if (cai) r.push(["trending-down", [b(cai.nome), " caiu " + U.pct(-cai.tendencia, 0) + " em quantidade frente ao período anterior."]]);
    const pouco = x.matriz.quadrantes.movimento[0];
    if (pouco) r.push(["percent", [b(pouco.nome), " vende muito e rende pouco: margem de " + U.pct(pouco.margem, 0) + ", contra " + U.pct(x.matriz.mediaMargem, 0) + " da casa. Vale rever preço ou fornecedor."]]);
    if (x.pares.length) { const y = x.pares.slice().sort((m, n) => n.forca - m.forca)[0]; r.push(["shopping-basket", [b(y.a + " e " + y.b), " saem juntos " + U.num(y.forca, 1) + " vezes mais do que sairiam por acaso. Deixe perto um do outro ou monte um combo."]]); }
    if (x.parados.length) r.push(["package", [b(U.plural(x.parados.length, "produto à venda não saiu", "produtos à venda não saíram")), " nenhuma vez: " + U.juntar(x.parados.slice(0, 4).map((y) => y.nome)) + (x.parados.length > 4 ? " e outros" : "") + "."]]);
    return r;
  }

  const vendidos = {
    titulo: "Mais vendidos",
    async carregar(de, ate) {
      const D = P.app.D, [a, b] = anterior(de, ate), hoje = U.hoje();
      if (!alvo || alvo < hoje) alvo = U.somaDias(hoje, 1);
      const [vendas, antes, primeira, recentes] = await Promise.all([D.vendas(de, ate), D.vendas(a, b), D.primeiraVenda(), D.vendas(U.somaDias(alvo, -42), hoje)]);
      const lista = R.ranking(vendas, primeira && U.dia(primeira) <= a ? antes : [], criterio), saiu = new Set(lista.map((x) => x.p)), produtos = Array.from(D.est.produtos.values());
      return { de, ate, vendas, lista, nDias: new Set(R.validas(vendas).map((v) => U.dia(v.data))).size, matriz: R.matriz(lista), horario: R.porHorario(vendas), pares: R.juntos(vendas, 8).slice(0, 8), recentes, produtos, parados: produtos.filter((p) => p.ativo && p.tipo !== "Insumo" && p.preco > 0 && !saiu.has(p.id)) };
    },
    desenhar(x, papel, refazer) {
      const { lista } = x;
      if (!lista.length) return semNada();
      const topo = lista.slice(0, 10), q = x.matriz.quadrantes, frases = leituras(x);
      const tendencia = (y) => (y.tendencia == null ? h("span", { class: "fraco" }, "novo") : Math.abs(y.tendencia) < 3 ? h("span", { class: "fraco" }, "estável") : h("span", { class: "tendencia" }, icone(y.tendencia > 0 ? "trending-up" : "trending-down", { rotulo: y.tendencia > 0 ? "subiu" : "caiu" }), U.pct(Math.abs(y.tendencia), 0)));
      const temAntes = lista.some((y) => y.tendencia != null);
      const quadrante = (nome, ic, dica, l) => h("section", { class: "quadrante" }, h("h3", null, icone(ic), nome), h("p", null, dica), l.length ? h("ul", null, l.slice(0, 5).map((y) => h("li", null, h("span", null, y.nome), h("span", null, U.pct(y.margem, 0) + " de margem"))), l.length > 5 && h("li", null, h("span", { class: "fraco" }, "e mais " + (l.length - 5)))) : h("p", { class: "fraco" }, "Nenhum."));
      const horas = x.horario.horas, dias = SEMANA.filter((s) => x.horario.dias[s] > 0);
      return pecas([
        h("div", { class: "colunas-2 colunas-largas" },
          ui.cartao("Os 10 primeiros em " + NOME_CRITERIO[criterio], G.barras({ titulo: "Mais vendidos", cheio: (_, x2) => valorDe(x2.y, criterio), dados: topo.map((y) => ({ nome: y.pos + ". " + y.nome, valor: y[criterio], nota: criterio === "receita" ? U.saldo(y.qtd, y.un) : criterio === "n" ? "em " + U.pct(y.presenca, 0) + " das vendas" : U.dinheiro(y.receita), y })) }), { acoes: papel ? null : [ui.segmentos(CRITERIOS, criterio, (c) => { criterio = c; refazer(true); }, "Ordenar por")] }),
          ui.cartao("O que os números dizem", h("ul", { class: "leituras" }, frases.map((f) => h("li", null, icone(f[0]), h("p", null, f[1])))))),
        ui.cartao("Procura e margem", h("div", { class: "quadrantes" },
          quadrante("Estrelas", "star", "Saem muito e rendem bem. Mantenha sempre na vitrine.", q.estrela), quadrante("Movimento", "shopping-basket", "Saem muito, mas rendem pouco. Reveja preço, custo ou porção.", q.movimento),
          quadrante("Oportunidades", "lightbulb", "Rendem bem e saem pouco. Ofereça no balcão, dê destaque.", q.oportunidade), quadrante("Repensar", "circle-alert", "Saem pouco e rendem pouco. Mude a receita ou tire do cardápio.", q.repensar)), { sub: "Margem comparada com a média da casa no período, " + U.pct(x.matriz.mediaMargem, 0) + ". Procura pelo número de vendas em que o item aparece." }),
        horas.length > 0 && ui.cartao("Movimento por dia e hora", G.mapa({ titulo: "Faturamento médio por hora", colunas: horas.map((hr) => hr + "h"), linhas: dias.map((s) => ({ nome: maiuscula(U.DIAS[s]), valores: horas.map((hr) => x.horario.receita[s][hr]) })), cheio: U.dinheiro, menos: "vende menos", mais: "vende mais" }), { sub: "Faturamento médio de cada hora. Bom para montar escala e horário de fornada." }),
        cartaoPrevisao(x, papel, refazer),
        x.pares.length > 0 && ui.cartao("Saem juntos", ui.tabela({ legenda: "Produtos que saem juntos", densa: true, linhas: x.pares, colunas: [{ t: "Dupla", v: (y) => y.a + " + " + y.b }, { t: "Vendas", n: true, v: (y) => U.num(y.n) }, { t: "Do total", n: true, so: "medio", v: (y) => U.pct(y.parte) }, { t: "Força", n: true, v: (y) => U.num(y.forca, 1) + "×" }] }), { sub: "Força compara com o acaso: 2× quer dizer que a dupla sai o dobro do esperado." }),
        ui.cartao("Todos os produtos vendidos", ui.tabela({ legenda: "Ranking de produtos", linhas: lista, limite: papel ? 0 : 25, densa: papel, colunas: pecas([
          { t: "Produto", v: (y) => [y.pos + ". " + y.nome, h("small", null, y.cat)] }, { t: "Quantidade", n: true, v: (y) => U.saldo(y.qtd, y.un) }, { t: "Faturamento", n: true, v: (y) => U.dinheiro(y.receita) }, { t: "Lucro bruto", n: true, so: "medio", v: (y) => U.dinheiro(y.lucro) }, { t: "Margem", n: true, so: "medio", v: (y) => U.pct(y.margem) },
          { t: "Vendas", n: true, so: "grande", v: (y) => U.num(y.n) }, temAntes && { t: "Tendência", n: true, so: "medio", v: tendencia }, { t: "Curva", c: "centro", so: "medio", v: (y) => ui.selo(y.classe, y.classe === "A" ? "escuro" : "") }]) }), { sub: "Curva A: os que formam 80% " + (criterio === "n" ? "das vendas" : criterio === "qtd" ? "da quantidade" : "do " + NOME_CRITERIO[criterio]) + ". B: os 15% seguintes. C: o restante." + (temAntes ? " Tendência em quantidade, contra o período anterior." : "") }),
      ]);
    },
    csv: (x) => [["Posição", "Código", "Produto", "Categoria", "Unidade", "Quantidade", "Vendas em que aparece", "Faturamento", "Custo", "Lucro bruto", "Margem %", "Curva", "Tendência %"]].concat(x.lista.map((y) => [y.pos, y.codigo, y.nome, y.cat, y.un, y.qtd, y.n, y.receita, y.custo, y.lucro, y.margem == null ? null : U.r2(y.margem), y.classe, y.tendencia == null ? null : U.r2(y.tendencia)])),
  };
  function cartaoPrevisao(x, papel, refazer) {
    /* O que é feito na hora, como café, não tem fornada para planejar */
    const encomendas = Array.from(P.app.D.est.encomendas.values()), pedidos = R.encomendado(encomendas, alvo);
    const p = R.previsao(x.recentes, new Map(x.produtos.filter((y) => y.controla || pedidos.has(y.id)).map((y) => [y.id, y])), alvo, encomendas), dia = U.semana(alvo);
    const perto = (v, un) => U.saldo(U.arred(v, v < 10 ? 1 : 0), un);
    const data = ui.data(alvo, { "aria-label": "Dia da produção", min: U.hoje(), onchange: () => { if (data.value) { alvo = data.value; refazer(true); } } });
    const corpo = p.itens.length ? ui.tabela({ legenda: "Previsão de produção", densa: true, linhas: p.itens, colunas: [{ t: "Produto", v: (y) => y.nome }, { t: "Costuma sair", n: true, v: (y) => (y.media > 0 ? [perto(y.media, y.un), h("small", null, "de " + perto(y.menor) + " a " + perto(y.maior))] : "") }, pedidos.size > 0 && { t: "Encomendado", n: true, v: (y) => (y.pedido ? U.saldo(y.pedido, y.un) : "") }, { t: "Saldo agora", n: true, so: "medio", v: (y) => (y.saldo == null ? "" : [U.saldo(y.saldo, y.un), y.reservado > 0 && h("small", null, U.saldo(y.reservado, y.un) + " já encomendados")]) }, { t: "Produzir", n: true, v: (y) => (y.produzir > 0 ? h("strong", null, U.saldo(y.produzir, y.un)) : h("span", { class: "fraco" }, "já tem")) }].filter(Boolean) })
      : ui.vazio("Ainda não há vendas em " + (dia === 0 || dia === 6 ? U.DIAS_PL[dia] : U.DIAS_PL[dia] + "-feiras") + " para calcular. A previsão aparece depois da primeira semana.");
    return ui.cartao("Quanto produzir " + (alvo === U.somaDias(U.hoje(), 1) ? "amanhã" : alvo === U.hoje() ? "hoje" : "em " + U.dataBR(alvo)) + ", " + U.diaExtenso(alvo), corpo,
      { sub: !p.itens.length ? "" : !p.datas.length ? "Só o que foi encomendado. Ainda não há vendas nesse dia da semana para calcular o balcão." : "Média dos últimos " + U.plural(p.datas.length, "dia igual", "dias iguais") + " (" + U.juntar(p.datas.map(U.dataCurta)) + ")" + (pedidos.size ? ", mais as encomendas" : "") + ", menos o que já está pronto" + (p.itens.some((y) => y.reservado > 0) ? " e não foi encomendado" : "") + ". Feriado e tempo ruim ficam por sua conta.", acoes: papel ? null : [data] });
  }

  /* ================= estoque ================= */
  const estoque = {
    titulo: "Estoque",
    async carregar(de, ate) {
      const D = P.app.D, mes = [U.somaDias(U.hoje(), -28), U.somaDias(U.hoje(), -1)], [vendas, doMes, movimentos, lotes] = await Promise.all([D.vendas(mes[0], mes[1]), D.movimentos(mes[0], mes[1]), D.movimentos(de, ate), P.telas.estoque.validades()]);
      return { de, ate, lotes, lista: R.posicaoEstoque(Array.from(D.est.produtos.values()), vendas, doMes).sort((a, b) => (b.valor || 0) - (a.valor || 0)), perdas: R.perdasPorProduto(movimentos), movimentos };
    },
    desenhar(x, papel) {
      const { lista, perdas } = x, dura = P.telas.estoque.dura, soma = (t) => U.r2(U.soma(x.movimentos.filter((m) => m.tipo === t), (m) => Math.abs(m.qtd) * (m.custo || 0))), repor = lista.filter((p) => p.situacao !== "ok"), parado = lista.filter((p) => p.dias != null && p.dias > 60);
      if (!lista.length && !x.movimentos.length) return semNada("Nenhum produto com controle de estoque.");
      const motivos = new Map();
      x.movimentos.filter((m) => m.tipo === "Perda").forEach((m) => motivos.set(m.motivo || "Sem motivo", (motivos.get(m.motivo || "Sem motivo") || 0) + -m.qtd * (m.custo || 0)));
      return pecas([
        h("div", { class: "numeros" }, ui.numeroGrande("Estoque no custo", U.dinheiro(U.soma(lista, (p) => p.valor)), "posição de agora"), ui.numeroGrande("Para repor", U.num(repor.length), "de " + U.plural(lista.length, "item", "itens")), ui.numeroGrande("Comprado no período", U.dinheiro(soma("Compra")), soma("Consumo") > 0 ? U.dinheiro(soma("Consumo")) + " de ingredientes usados na produção" : "no custo"), ui.numeroGrande("Perdas no período", U.dinheiro(U.soma(perdas, (p) => p.valor)), "no custo", { classe: perdas.length ? "numero-critico" : "" })),
        x.lotes.length > 0 && P.telas.estoque.cartaoValidade(x.lotes, papel),
        h("div", { class: "colunas-2" }, ui.cartao("Perdas por produto", perdas.length ? ui.tabela({ legenda: "Perdas por produto", densa: true, limite: papel ? 0 : 10, linhas: perdas, colunas: [{ t: "Produto", v: (p) => [p.nome, h("small", null, p.motivo)] }, { t: "Quantidade", n: true, v: (p) => U.saldo(p.qtd, p.un) }, { t: "Custo", n: true, v: (p) => U.dinheiro(p.valor) }] }) : ui.vazio("Nenhuma perda registrada no período.")),
          h("div", { class: "prosa-larga" }, motivos.size > 0 && ui.cartao("Perdas por motivo", G.barras({ titulo: "Perdas por motivo", dados: Array.from(motivos.entries()).map((e) => ({ nome: e[0], valor: U.r2(e[1]) })).sort((a, b) => b.valor - a.valor) })),
            ui.cartao("Parado há muito", parado.length ? ui.tabela({ legenda: "Estoque parado", densa: true, linhas: parado, colunas: [{ t: "Produto", v: (p) => p.nome }, { t: "Dura", n: true, v: (p) => dura(p.dias) }, { t: "Dinheiro parado", n: true, v: (p) => (p.valor == null ? "" : U.dinheiro(p.valor)) }] }) : ui.vazio("Nada com mais de 60 dias de estoque.")))),
        ui.cartao("Posição por produto", ui.tabela({ legenda: "Posição do estoque", densa: true, limite: papel ? 0 : 40, linhas: lista, pe: ["Total", "", "", "", "", U.dinheiro(U.soma(lista, (p) => p.valor))], colunas: [{ t: "Produto", v: (p) => p.nome }, { t: "Saldo", n: true, v: (p) => U.saldo(p.estoque, p.un) }, { t: "Mínimo", n: true, so: "medio", v: (p) => (p.minimo ? U.saldo(p.minimo, p.un) : "") }, { t: "Situação", v: (p) => P.telas.estoque.seloSituacao(p.situacao) }, { t: "Dura", n: true, so: "medio", v: (p) => (p.dias == null ? "" : dura(p.dias)) }, { t: "Valor", n: true, v: (p) => (p.valor == null ? "sem custo" : U.dinheiro(p.valor)) }] })),
      ]);
    },
    csv: (x) => [["Código", "Produto", "Categoria", "Tipo", "Unidade", "Saldo", "Mínimo", "Situação", "Sai por dia", "Dias de estoque", "Custo", "Valor no custo", "Comprar"]].concat(x.lista.map((p) => [p.codigo, p.nome, p.categoria, p.tipo, p.un, p.estoque, p.minimo, { ok: "Ok", baixo: "Repor", zerado: "Zerado", negativo: "Negativo" }[p.situacao], p.media, p.dias == null ? null : U.r2(p.dias), p.custo, p.valor, p.comprar])),
  };

  /* ================= vendas ================= */
  const filtroVendas = { forma: "", quem: "" };
  const MUITAS = 150; // daí para cima, o papel leva o resumo por dia em vez de venda a venda
  function vendasPorDia(lista) {
    const formas = R.resumo(lista).formas.slice(0, 6).map((f) => f.nome), m = new Map(), novo = (data) => ({ data, n: 0, total: 0, por: {} }), geral = novo("");
    R.validas(lista).forEach((v) => {
      const d = U.dia(v.data);
      if (!m.has(d)) m.set(d, novo(d));
      [m.get(d), geral].forEach((g) => { g.n += 1; g.total += v.total; v.pagamentos.forEach((p) => { g.por[p.forma] = (g.por[p.forma] || 0) + p.valor; }); });
    });
    const vale = (g, f) => (g.por[f] ? U.valor(g.por[f]) : "");
    return ui.cartao("Vendas por dia", ui.tabela({ legenda: "Vendas por dia", densa: true, linhas: Array.from(m.values()).sort((a, b) => (a.data < b.data ? -1 : 1)), pe: ["Total", U.num(geral.n)].concat(formas.map((f) => vale(geral, f)), U.valor(geral.total)),
      colunas: [{ t: "Dia", v: (g) => U.dataCurta(g.data) + ", " + U.DIAS[U.semana(g.data)].slice(0, 3) }, { t: "Vendas", n: true, v: (g) => U.num(g.n) }].concat(formas.map((f) => ({ t: f, n: true, v: (g) => vale(g, f) })), { t: "Total", n: true, v: (g) => h("strong", null, U.valor(g.total)) }) }), { sub: "Valores em reais. A relação venda a venda, com os itens, sai pelo botão Exportar." });
  }
  const vendas = {
    titulo: "Vendas",
    async carregar(de, ate) { return { de, ate, todas: (await P.app.D.vendas(de, ate)).reverse() }; },
    filtradas: (x) => x.todas.filter((v) => (!filtroVendas.forma || v.pagamentos.some((p) => p.forma === filtroVendas.forma)) && (!filtroVendas.quem || v.operador === filtroVendas.quem)),
    desenhar(x, papel, refazer) {
      if (!x.todas.length) return semNada();
      const lista = vendas.filtradas(x), s = R.resumo(lista), unicos = (f) => Array.from(new Set(x.todas.flatMap(f).filter(Boolean))).sort();
      const quem = unicos((v) => [v.operador]);
      const sel = (todos, rotulo, chave, op) => ui.escolha([{ v: "", t: todos }].concat(op), filtroVendas[chave], { "aria-label": rotulo, onchange: (e) => { filtroVendas[chave] = e.target.value; refazer(); } });
      return pecas([
        !papel && h("div", { class: "filtros" }, sel("Todas as formas", "Forma de pagamento", "forma", unicos((v) => v.pagamentos.map((p) => p.forma))), quem.length > 1 && sel("Toda a equipe", "Atendente", "quem", quem)),
        h("div", { class: "numeros" }, ui.numeroGrande("Vendas", U.num(s.n), "média de " + U.dinheiro(s.ticket)), ui.numeroGrande("Faturamento", U.dinheiro(s.receita), filtroVendas.forma ? "nas vendas com " + filtroVendas.forma : "sem as canceladas"), ui.numeroGrande("Descontos", U.dinheiro(s.desconto), s.liberadas ? U.plural(s.liberadas, "venda liberada", "vendas liberadas") + " abaixo da margem" : "nenhum abaixo da margem"), ui.numeroGrande("Canceladas", U.num(s.canceladas), U.dinheiro(s.valorCancelado) + (s.devolvidas ? ", mais " + U.dinheiro(s.valorDevolvido) + " devolvidos em " + U.plural(s.devolvidas, "venda", "vendas") : ""))),
        s.pessoas.length > 1 && ui.cartao("Vendas por pessoa", ui.tabela({ legenda: "Vendas por pessoa", densa: true, linhas: s.pessoas, aoClicar: papel ? null : (p) => { filtroVendas.quem = p.nome; refazer(); }, colunas: [
          { t: "Pessoa", v: (p) => p.nome }, { t: "Vendas", n: true, v: (p) => U.num(p.n) }, { t: "Faturamento", n: true, v: (p) => [U.dinheiro(p.receita), h("small", null, s.receita > 0 ? U.pct((p.receita / s.receita) * 100, 0) + " do total" : "")] }, { t: "Média", n: true, so: "medio", v: (p) => (p.n ? U.dinheiro(p.receita / p.n) : "") },
          { t: "Descontos", n: true, so: "medio", v: (p) => (p.desconto ? [U.dinheiro(p.desconto), p.liberadas > 0 && h("small", null, U.plural(p.liberadas, "liberada", "liberadas"))] : "") }, { t: "Canceladas", n: true, v: (p) => (p.canceladas ? [U.num(p.canceladas), h("small", null, U.dinheiro(p.valorCancelado))] : "") }] }),
          { sub: papel ? "" : "Toque em um nome para ver só as vendas dessa pessoa." }),
        papel && lista.length > MUITAS ? vendasPorDia(lista) : ui.cartao(null, h("div", { class: "tabela-solta" }, C.tabelaVendas(lista, { comData: true, limite: papel ? 0 : 60, densa: papel, vazio: "Nenhuma venda com esse filtro." }))),
      ]);
    },
    csv: (x) => [["Venda", "Data", "Hora", "Situação", "Atendente", "Aparelho", "Código", "Produto", "Categoria", "Quantidade", "Unidade", "Preço", "Desconto", "Total do item", "Custo do item", "Pagamento", "Cliente"]].concat(vendas.filtradas(x).flatMap((v) => v.itens.map((i) => [v.numero, U.dataBR(v.data), U.hora(v.data), v.situacao === "cancelada" ? "Cancelada" : "Ok", v.operador, v.aparelho, i.codigo, i.nome, i.cat, i.qtd, i.un, i.preco, i.desc, i.total, i.custo == null ? null : U.r2(i.custo * i.qtd), C.comoPagou(v), v.cliente || ""]))),
  };

  /* ================= alterações ================= */
  const PASSO = 60, MUITAS_LINHAS = 600;
  const filtroAlteracoes = { quem: "", tipo: "", limite: PASSO };
  const mudouPreco = (r) => r.tipo === "Produto" && r.acao === "Mudou" && r.mudou.some((m) => m[0] === "Preço");
  const sangria = (r) => r.tipo === "Caixa" && r.acao === "Sangria";
  const TIPOS = [["preco", "Mudanças de preço", mudouPreco], ["liberou", "Com autorização", (r) => !!r.liberou], ["sangria", "Sangrias", sangria]].concat([["Produto", "Produtos"], ["Estoque", "Estoque"], ["Conta", "Contas"], ["Caixa", "Caixa"], ["Venda", "Vendas"], ["Encomenda", "Encomendas"], ["Cliente", "Clientes"], ["Funcionário", "Funcionários"], ["Escala", "Escala"], ["Ajustes", "Ajustes"], ["Dados", "Cópia e envio"]].map((t) => [t[0], t[1], (r) => r.tipo === t[0]]));
  const chaveDe = (r) => r.quem || r.nome; // o que foi digitado direto na planilha não tem quem, só o nome "Planilha"
  /* Quanto dinheiro saiu da gaveta no período, e com quem */
  function numerosDaSangria(lista) {
    const valor = (r) => U.lerNumero((r.mudou.find((m) => m[0] === "Valor") || [])[2]) || 0, por = new Map();
    lista.forEach((r) => por.set(C.nomeDe(r), U.r2((por.get(C.nomeDe(r)) || 0) + valor(r))));
    const mais = Array.from(por).sort((a, b) => b[1] - a[1])[0] || ["ninguém no período", 0], maior = lista.slice().sort((a, b) => valor(b) - valor(a))[0];
    return [ui.numeroGrande("Sangrias", U.num(lista.length), por.size ? "de " + U.plural(por.size, "pessoa", "pessoas") : ""), ui.numeroGrande("Dinheiro retirado", U.dinheiro(U.soma(lista, valor)), "no período"),
      ui.numeroGrande("Quem mais retirou", U.dinheiro(mais[1]), mais[0]), ui.numeroGrande("Maior retirada", U.dinheiro(maior ? valor(maior) : 0), maior ? C.nomeDe(maior) + ", " + U.dataCurta(maior.data) + " às " + U.hora(maior.data) : "nenhuma no período")];
  }
  const alteracoes = {
    titulo: "Alterações",
    async carregar(de, ate) { filtroAlteracoes.limite = PASSO; return { de, ate, todas: (await P.app.D.alteracoes(de, ate)).reverse() }; },
    filtradas(x) {
      const f = filtroAlteracoes, tipo = TIPOS.find((t) => t[0] === f.tipo);
      return x.todas.filter((r) => (!f.quem || chaveDe(r) === f.quem) && (!tipo || tipo[2](r)));
    },
    desenhar(x, papel, refazer) {
      const f = filtroAlteracoes, equipe = P.app.D.est.usuarios, nomes = new Map();
      x.todas.forEach((r) => { if (!nomes.has(chaveDe(r))) nomes.set(chaveDe(r), C.nomeDe(equipe.get(r.quem) || r)); });
      if (f.quem && !nomes.has(f.quem)) { const u = equipe.get(f.quem); if (u) nomes.set(f.quem, u.nome); else f.quem = ""; }
      if (!x.todas.length && !f.quem) return ui.cartao(null, ui.vazio("Nada mudou nesse período. Aqui aparece cada mudança de preço, estoque, conta, caixa e equipe, com o nome de quem fez."));
      const lista = alteracoes.filtradas(x), tipos = TIPOS.filter((t) => t[0] === f.tipo || x.todas.some(t[2])), precos = new Set(lista.filter(mudouPreco).map((r) => r.sobre)), canceladas = lista.filter((r) => r.tipo === "Venda" && r.acao === "Cancelou").length, pessoas = new Set(lista.map(chaveDe)).size;
      const sel = (todos, rotulo, chave, op) => ui.escolha([{ v: "", t: todos }].concat(op), f[chave], { "aria-label": rotulo, onchange: (e) => { f[chave] = e.target.value; f.limite = PASSO; refazer(); } });
      const topo = [
        !papel && h("div", { class: "filtros" }, sel("Toda a equipe", "Pessoa", "quem", Array.from(nomes).map((n) => ({ v: n[0], t: n[1] })).sort((a, b) => a.t.localeCompare(b.t, "pt-BR"))), sel("Todos os tipos", "Tipo", "tipo", tipos.map((t) => ({ v: t[0], t: t[1] })))),
        papel && (f.quem || f.tipo) && h("p", null, "Só ", [f.quem && nomes.get(f.quem), f.tipo && tipos.find((t) => t[0] === f.tipo)[1].toLowerCase()].filter(Boolean).join(", "), "."),
        h("div", { class: "numeros" }, f.tipo === "sangria" ? numerosDaSangria(lista) : [ui.numeroGrande("Alterações", U.num(lista.length), pessoas ? "de " + U.plural(pessoas, "pessoa", "pessoas") : ""), ui.numeroGrande("Preços mudados", U.num(precos.size), precos.size ? U.resumir(Array.from(precos), 2) : "nenhum no período"),
          ui.numeroGrande("Vendas canceladas", U.num(canceladas), "no período"), ui.numeroGrande("Com autorização", U.num(lista.filter((r) => r.liberou).length), "liberadas por um administrador")]),
      ];
      if (!lista.length) return pecas(topo.concat(ui.cartao(null, ui.vazio("Nada com esse filtro no período."))));
      if (papel) {
        return pecas(topo.concat(ui.cartao(null, ui.tabela({ legenda: "Alterações", densa: true, linhas: lista.slice(0, MUITAS_LINHAS), colunas: [{ t: "Quando", c: "inteiro", v: (r) => U.dataCurta(r.data) + " " + U.hora(r.data) }, { t: "Quem", v: (r) => [C.nomeDe(r), r.liberou && h("small", null, "autorizado por " + r.liberou)] }, { t: "O que fez", v: (r) => C.feito(r).join(" ") },
          { t: "Antes e depois", v: (r) => C.frase(r.mudou.slice(0, 5)) + (r.mudou.length > 5 ? " e mais " + (r.mudou.length - 5) : "") }] })), lista.length > MUITAS_LINHAS && h("p", null, "As " + MUITAS_LINHAS + " mais recentes de " + U.num(lista.length) + ". A lista inteira sai pelo botão Exportar.")));
      }
      const dias = new Map(), resto = lista.length - f.limite, aparelho = C.variosAparelhos(x.todas);
      lista.slice(0, f.limite).forEach((r) => { const d = U.dia(r.data); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(r); });
      const quando = (d) => (d === U.hoje() ? "Hoje, " : d === U.somaDias(U.hoje(), -1) ? "Ontem, " : "") + U.diaExtenso(d) + ", " + (d.slice(0, 4) === U.hoje().slice(0, 4) ? +d.slice(8) + " de " + U.MESES[+d.slice(5, 7) - 1] : U.dataBR(d));
      return pecas(topo.concat(Array.from(dias).map((d) => ui.cartao(quando(d[0]).replace(/^./, (c) => c.toUpperCase()), C.listaAlteracoes(d[1], { aparelho }))),
        resto > 0 && h("button", { type: "button", class: "mostrar-mais solto", onclick: () => { f.limite += PASSO * 2; refazer(); } }, "Mostrar mais " + U.num(Math.min(resto, PASSO * 2)))));
    },
    csv: (x) => [["Data", "Hora", "Quem", "Ação", "Tipo", "Sobre", "O que mudou", "Autorizado por", "Aparelho"]].concat(alteracoes.filtradas(x).map((r) => [U.dataBR(r.data), U.hora(r.data), C.nomeDe(r), r.acao, r.tipo, r.sobre, R.ACESSO.frase(r.mudou), r.liberou || "", r.aparelho || ""])),
  };
  /* Abre o histórico já filtrado: usado na ficha de cada pessoa */
  function verPessoa(id) { Object.assign(filtroAlteracoes, { quem: id, tipo: "" }); P.app.ir("relatorios/alteracoes"); }

  /* ================= moldura ================= */
  const ABAS = { resultado, fluxo, vendidos, estoque, vendas, alteracoes };
  function montar(el, partes) {
    const A = P.app, qual = ABAS[partes[0]] ? partes[0] : "resultado", R1 = ABAS[qual], lista = R1.periodos || PERIODOS, e = escolha[R1.chave || "geral"];
    const lugar = h("div", { class: "prosa-larga" }), periodo = h("div");
    let vivo = true, vez = 0, dados = null, carregado = "", lendo = null;
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Relatórios"), h("div", { class: "topo-acoes" }, botao("Exportar", { icone: "download", ao: acao(async () => (await pronto()) && ui.baixar(U.normalizar(R1.titulo).replace(/ /g, "-") + "-" + dados.de + "-a-" + dados.ate + ".csv", U.csv(R1.csv(dados)), "text/csv;charset=utf-8")) }), botao("Imprimir", { icone: "printer", ao: acao(imprimir) }))),
      ui.abas(Object.keys(ABAS).map((k) => ({ v: k, t: ABAS[k].titulo })), qual, (v) => A.ir("relatorios/" + v), "Relatórios"), periodo, lugar));
    const abrir = () => (lendo = desenhar().catch(ui.erro));
    /* quem toca em Imprimir ou Exportar antes da hora leva o período que acabou de escolher, não o anterior */
    async function pronto() { let x; do { x = lendo; await x; } while (x !== lendo); return vivo && dados; }
    function pintar() { trocar(lugar, R1.desenhar(dados, false, (recarregar) => (recarregar ? abrir() : pintar()))); }
    async function desenhar() {
      const eu = ++vez, [de, ate] = periodoDe(lista, e);
      trocar(periodo, seletor(lista, e, abrir));
      if (carregado !== de + ate) lugar.classList.add("carregando");
      const x = await R1.carregar(de, ate);
      if (!vivo || eu !== vez) return;
      dados = x; carregado = de + ate;
      lugar.classList.remove("carregando");
      pintar();
    }
    async function imprimir() {
      if (!(await pronto())) return;
      await P.impressao.relatorio({ titulo: R1.titulo, periodo: porExtenso(dados.de, dados.ate), blocos: R1.desenhar(dados, true, () => {}) });
    }
    abrir();
    return { atualizar: () => { if (!ui.dialogoAberto()) abrir(); }, sair: () => { vivo = false; } };
  }

  P.telas.relatorios = { montar, anterior, verPessoa };
})((globalThis.Padaria = globalThis.Padaria || {}));
