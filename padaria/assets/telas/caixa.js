/* Padaria: abertura, movimento e fechamento do caixa. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const linha = (e, d, classe) => h("div", { class: ["conta", classe] }, h("span", null, e), h("span", null, d));
  const seloDiferenca = (d) => (Math.abs(d) < 0.005 ? ui.selo("Bateu", "bom", "check") : d < 0 ? ui.selo("Faltou " + U.dinheiro(-d), "critico") : ui.selo("Sobrou " + U.dinheiro(d), "alerta"));

  /* Conta da gaveta, na ordem em que a pessoa pensa: tinha, entrou, saiu, deveria ter */
  function gaveta(c, r) {
    return h("div", null, linha("Fundo de troco", U.dinheiro(c.fundo)), linha("Vendas em dinheiro", U.dinheiro(r.dinheiro)),
      r.suprimentos > 0 && linha("Suprimentos", U.dinheiro(r.suprimentos)), r.recebidos > 0 && linha("Contas recebidas em dinheiro", U.dinheiro(r.recebidos)),
      r.sangrias > 0 && linha("Sangrias", U.dinheiro(-r.sangrias)), r.pagos > 0 && linha("Contas pagas em dinheiro", U.dinheiro(-r.pagos)),
      linha("Deve haver na gaveta", U.dinheiro(c.fechamento ? c.esperado : r.esperado), "forte"));
  }
  function movimentosDe(c, r) {
    const li = (sai, nome, nota, valor) => h("li", null, icone(sai ? "arrow-up" : "arrow-down"), h("div", null, h("strong", null, nome), h("small", null, nota)), h("span", { class: "forte" }, U.dinheiro(sai ? -valor : valor)));
    const linhas = (c.movs || []).slice().reverse().map((m) => li(m.tipo === "Sangria", m.tipo, [U.hora(m.data), m.motivo, m.por].filter(Boolean).join(", "), m.valor))
      .concat((r.contas || []).map((x) => li(x.tipo !== "Entrada", x.tipo === "Entrada" ? "Conta recebida" : "Conta paga", x.descricao, x.valor)));
    return linhas.length ? h("ul", { class: "lista-linhas" }, linhas) : null;
  }

  async function mexer(c, tipo) {
    const A = P.app, D = A.D, sangria = tipo === "Sangria";
    const v = ui.dinheiro(), motivo = ui.sugestoes({}, sangria ? ["Depósito no banco", "Cofre"] : ["Troco", "Reforço da gaveta"]), cMotivo = campo("Motivo", motivo, { opcional: true });
    /* Pagar algo com o dinheiro da gaveta é despesa: precisa chegar ao fluxo de caixa e ao resultado */
    const antigas = A.adm() ? Array.from(D.est.financeiro.values()).filter((l) => l.tipo === "Saída" && !l.origem).map((l) => l.descricao) : [];
    const oque = ui.sugestoes({ placeholder: "Gelo, gás, entrega..." }, antigas), cOque = campo("O que foi pago", oque);
    const categoria = ui.escolha([{ v: "", t: "Escolha" }].concat(D.est.categorias.filter((x) => x.tipo === "Saída").map((x) => x.nome)), ""), cCategoria = campo("Categoria", categoria);
    const destino = sangria && ui.segmentos([{ v: "guardar", t: "Guardar" }, { v: "pagar", t: "Pagar despesa" }], "guardar", () => mudar(), "Para que é o dinheiro");
    const paga = () => sangria && destino.ler() === "pagar";
    const mudar = () => { cMotivo.hidden = paga(); cOque.hidden = cCategoria.hidden = !paga(); };
    mudar();
    async function pagarDespesa() {
      cOque.dizer("");
      if (!oque.ler()) { cOque.dizer("Diga o que foi pago.", "erro"); oque.entrada.focus(); return undefined; }
      const f = D.est.formas.find((x) => x.tipo === "Dinheiro");
      await D.lancar({ tipo: "Saída", categoria: categoria.ler(), descricao: oque.ler(), valor: v.ler(), vencimento: U.hoje(), pago: true, pagoEm: U.hoje(), forma: f ? f.nome : "Dinheiro", caixa: c.id });
      aviso("Despesa de " + U.dinheiro(v.ler()) + " paga com o dinheiro da gaveta.");
      return true;
    }
    await dialogo({
      titulo: sangria ? "Retirar dinheiro (sangria)" : "Colocar dinheiro (suprimento)", classe: "dialogo-pequeno",
      sub: sangria ? "Dinheiro que sai da gaveta sem ser troco." : "Dinheiro que entra na gaveta sem ser venda.",
      corpo: h("div", { class: "campos" }, campo("Valor", v), sangria && h("div", { class: "campo" }, destino), cMotivo, cOque, cCategoria),
      acoes: [{ texto: "Voltar" }, { texto: sangria ? "Retirar" : "Colocar", principal: true, ao: async () => {
        if (!(v.ler() > 0)) throw new Error("Informe o valor.");
        if (paga()) return pagarDespesa();
        await D.mexerCaixa(c.id, tipo, v.ler(), motivo.ler());
        aviso(sangria ? "Retirada de " + U.dinheiro(v.ler()) + " registrada." : "Reforço de " + U.dinheiro(v.ler()) + " registrado.");
        return true;
      } }],
    });
  }

  /* Quem deve fiado costuma pagar no balcão, então quem está no caixa também recebe */
  async function receberFiado() {
    const g = await dialogo({ titulo: "Receber fiado", classe: "dialogo-pequeno", corpo: ({ fechar }) => h("ul", { class: "lista-linhas" }, C.fiados().map((x) => h("li", null, h("div", null, h("strong", null, x.nome), h("small", null, U.plural(x.contas.length, "conta", "contas"))), h("span", { class: "forte" }, U.dinheiro(x.total)), botao("Receber", { classe: "botao-pequeno", ao: () => fechar(x) })))) });
    if (g) await P.telas.financeiro.receberFiado(g);
  }

  /* Contagem às cegas: quem fecha conta primeiro e só depois vê quanto deveria haver. Quem é Usuário sabe
     que não bateu e conta outra vez, mas o tamanho da diferença só aparece com o caixa já fechado:
     quem visse "sobram R$ 20" antes poderia contar de novo sem eles. */
  async function fechar(c) {
    const A = P.app, D = A.D, r = await D.resumoCaixa(c), adm = A.adm();
    let contado = null, errou = false;
    const obs = h("input", { type: "text", autocomplete: "off" });
    const passo = h("div", { class: "prosa" });
    const v = ui.dinheiro({ aoMudar: () => {} });
    const fechado = await dialogo({
      titulo: "Fechar o caixa", sub: "Aberto em " + U.dataHora(c.abertura) + (c.operador ? " por " + c.operador : ""), classe: "dialogo-pequeno",
      corpo: ({ principal }) => {
        const rotulo = principal.querySelector("span");
        const contar = () => {
          contado = null; rotulo.textContent = "Conferir";
          trocar(passo, errou ? h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, "Não bateu com as vendas. Conte mais uma vez, com calma.")) : h("p", null, "Conte todo o dinheiro da gaveta, com o fundo de troco junto."), campo("Dinheiro contado", v));
          setTimeout(() => { v.entrada.focus(); v.entrada.select(); }, 0);
        };
        passo.conferir = () => {
          contado = v.ler();
          if (contado == null || contado < 0) { contado = null; throw new Error("Informe quanto há na gaveta. Se está vazia, digite 0."); }
          const d = U.r2(contado - r.esperado), bateu = Math.abs(d) < 0.005;
          if (!adm && !bateu && !errou) { errou = true; contar(); return; }
          rotulo.textContent = "Fechar caixa";
          if (!adm && !bateu) {
            trocar(passo, h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, "Continua sem bater. Feche assim mesmo: a diferença fica registrada para quem administra.")), linha("Contado", U.dinheiro(contado), "forte"), campo("O que pode ter acontecido", obs, { opcional: true }));
            return;
          }
          trocar(passo, h("p", { class: ["recado", bateu ? "recado-bom" : "recado-alerta"] }, icone(bateu ? "circle-check" : "triangle-alert"), h("span", null, bateu ? "O dinheiro bateu com as vendas." : d < 0 ? "Faltam " + U.dinheiro(-d) + " na gaveta." : "Sobram " + U.dinheiro(d) + " na gaveta.")),
            gaveta(c, r), linha("Contado", U.dinheiro(contado), "forte"), !bateu && h("div", null, h("button", { type: "button", class: "elo", onclick: contar }, "Contar de novo")), campo("Observação", obs, { opcional: true }));
        };
        contar();
        return passo;
      },
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Conferir", principal: true, ao: async () => {
        if (contado == null) { passo.conferir(); return undefined; }
        await D.fecharCaixa(c.id, contado, obs.value.trim());
        return true;
      } }],
    });
    if (fechado) await ver(D.est.caixas.get(c.id), "Caixa fechado");
  }

  async function ver(c, titulo) {
    const D = P.app.D, r = c.resumo || (await D.resumoCaixa(c));
    const x = await dialogo({
      titulo: titulo || "Caixa de " + U.dataBR(c.abertura), sub: [c.aparelho, c.operador, U.hora(c.abertura) + (c.fechamento ? " às " + U.hora(c.fechamento) : ", ainda aberto"), c.fechou && c.fechou !== c.operador ? "fechado por " + c.fechou : ""].filter(Boolean).join(", "),
      corpo: h("div", { class: "prosa" }, c.fechamento && h("p", null, seloDiferenca(c.diferenca)),
        h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", U.dinheiro(f.valor))), linha(U.plural(r.n, "venda", "vendas"), U.dinheiro(r.total), "forte")),
        h("h3", null, "Gaveta"), gaveta(c, r), c.fechamento && linha("Contado", U.dinheiro(c.contado), "forte"), movimentosDe(c, r), c.obs && h("p", { class: "nota" }, c.obs)),
      acoes: [{ texto: "Imprimir", icone: "printer", valor: "imprimir" }, { texto: "Fechar", principal: true, valor: "" }],
    });
    if (x === "imprimir") await P.impressao.caixa(c, r);
  }

  function montar(el) {
    const A = P.app, D = A.D, pagina = h("div", { class: "pagina" });
    let vivo = true, vez = 0;
    el.append(pagina);

    async function desenhar() {
      const eu = ++vez, c = D.caixaAberto();
      const caixas = Array.from(D.est.caixas.values()).sort((a, b) => (a.abertura < b.abertura ? 1 : -1));
      /* o faturamento dos outros dias é com quem administra: o atendente vê os fechamentos de que participou */
      const adm = A.adm(), eu2 = D.sessao.nome, outros = caixas.filter((x) => !x.fechamento && x !== c), fechados = caixas.filter((x) => x.fechamento && (adm || x.operador === eu2 || x.fechou === eu2));
      const r = c ? await D.resumoCaixa(c) : null;
      const vendas = c ? (await D.vendas(c.abertura, U.hoje())).filter((v) => v.caixa === c.id).reverse() : [];
      if (!vivo || eu !== vez) return;
      /* para quem ainda vai contar a gaveta, a tela não entrega quanto entrou em dinheiro */
      const emDinheiro = new Set(adm ? [] : vendas.flatMap((v) => v.pagamentos.filter((x) => x.tipo === "Dinheiro").map((x) => x.forma)));
      trocar(pagina,
        h("header", { class: "topo" }, h("h1", null, "Caixa"), h("div", { class: "topo-acoes" }, c ? [botao("Sangria", { icone: "arrow-up", ao: acao(() => mexer(c, "Sangria")) }), botao("Suprimento", { icone: "arrow-down", ao: acao(() => mexer(c, "Suprimento")) }), C.fiados().length > 0 && botao("Receber fiado", { icone: "hand-coins", ao: acao(receberFiado) }), botao("Fechar caixa", { tipo: "principal", icone: "lock", ao: acao(() => fechar(c)) })]
          : botao("Últimas vendas", { icone: "history", ao: acao(C.ultimasVendas) }))),
        !c && ui.cartao(null, ui.vazio(h("div", { class: "prosa" }, h("p", { class: "forte" }, "O caixa deste aparelho está fechado."), h("p", null, "Abra para conferir, no fim do dia, se o dinheiro da gaveta bate com as vendas.")), botao("Abrir caixa", { tipo: "principal", icone: "lock-open", ao: acao(async () => { if (await C.abrirCaixa()) aviso("Caixa aberto. Boas vendas."); }) }))),
        c && h("div", { class: "numeros" }, adm ? ui.numeroGrande("Vendido neste caixa", U.dinheiro(r.total), U.plural(r.n, "venda", "vendas") + (r.canceladas ? ", " + U.plural(r.canceladas, "cancelada", "canceladas") : ""))
            : ui.numeroGrande("Vendas neste caixa", U.num(r.n), r.canceladas ? "e " + U.plural(r.canceladas, "cancelada", "canceladas") : "desde a abertura"),
          adm ? ui.numeroGrande("Dinheiro na gaveta", U.dinheiro(r.esperado), "pelas contas do sistema") : ui.numeroGrande("Dinheiro na gaveta", "A contar", "o sistema confere quando você fechar"),
          ui.numeroGrande("Aberto desde", U.hora(c.abertura), (U.dia(c.abertura) === U.hoje() ? "hoje" : "em " + U.dataBR(c.abertura)) + (c.operador ? ", " + c.operador : ""))),
        c && h("div", { class: "colunas-2" }, ui.cartao("Recebido por forma de pagamento", r.formas.length ? h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", emDinheiro.has(f.nome) ? "a contar" : U.dinheiro(f.valor))), adm && linha("Total", U.dinheiro(r.total), "forte")) : ui.vazio("Nenhuma venda neste caixa ainda.")),
          ui.cartao("Entradas e saídas da gaveta", movimentosDe(c, r) || ui.vazio("Nada além das vendas em dinheiro."))),
        c && ui.cartao("Vendas deste caixa", C.tabelaVendas(vendas, { limite: 15, vazio: "As vendas aparecem aqui." })),
        outros.length > 0 && ui.cartao("Abertos em outros aparelhos", h("ul", { class: "lista-linhas" }, outros.map((x) => h("li", null, icone("monitor-smartphone"), h("div", null, h("strong", null, x.aparelho), h("small", null, "Desde " + U.dataHora(x.abertura) + (x.operador ? ", " + x.operador : ""))), adm && botao("Ver", { classe: "botao-pequeno", ao: acao(() => ver(x)) }), adm && botao("Fechar", { classe: "botao-pequeno", ao: acao(() => fechar(x)) })))), adm ? { sub: "Feche daqui só se aquele aparelho não estiver mais em uso." } : null),
        fechados.length > 0 && ui.cartao(adm ? "Fechamentos" : "Seus fechamentos", ui.tabela({ legenda: "Fechamentos de caixa", limite: 15, linhas: fechados, aoClicar: (x) => ver(x).catch(ui.erro), colunas: [
          { t: "Dia", v: (x) => [U.dataBR(x.abertura), h("small", null, U.hora(x.abertura) + " às " + U.hora(x.fechamento))] },
          { t: "Caixa", so: "medio", v: (x) => [x.operador || x.aparelho, x.operador && h("small", null, x.aparelho)] },
          { t: "Vendido", n: true, v: (x) => (x.resumo ? U.dinheiro(x.resumo.total) : "") }, { t: "Conferência", n: true, v: (x) => seloDiferenca(x.diferenca) }] })));
    }
    desenhar().catch(ui.erro);
    return { atualizar: () => desenhar().catch(ui.erro), sair: () => { vivo = false; } };
  }

  P.telas.caixa = { montar, ver };
})((globalThis.Padaria = globalThis.Padaria || {}));
