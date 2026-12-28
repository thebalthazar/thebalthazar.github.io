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
  const movimentosDe = (c) => (c.movs || []).slice().reverse().map((m) => h("li", null, icone(m.tipo === "Sangria" ? "arrow-up" : "arrow-down"), h("div", null, h("strong", null, m.tipo), h("small", null, U.hora(m.data) + (m.motivo ? ", " + m.motivo : ""))), h("span", { class: "forte" }, U.dinheiro(m.tipo === "Sangria" ? -m.valor : m.valor))));

  async function mexer(c, tipo) {
    const A = P.app, sangria = tipo === "Sangria";
    const v = ui.dinheiro(), motivo = ui.sugestoes({}, sangria ? ["Depósito no banco", "Cofre", "Pagamento a fornecedor"] : ["Troco", "Reforço da gaveta"]);
    await dialogo({
      titulo: sangria ? "Retirar dinheiro (sangria)" : "Colocar dinheiro (suprimento)", classe: "dialogo-pequeno",
      sub: sangria ? "Dinheiro que sai da gaveta sem ser troco." : "Dinheiro que entra na gaveta sem ser venda.",
      corpo: h("div", { class: "campos" }, campo("Valor", v), campo("Motivo", motivo, { opcional: true })),
      acoes: [{ texto: "Voltar" }, { texto: sangria ? "Retirar" : "Colocar", principal: true, ao: async () => {
        if (!(v.ler() > 0)) throw new Error("Informe o valor.");
        await A.D.mexerCaixa(c.id, tipo, v.ler(), motivo.ler());
        aviso(sangria ? "Retirada de " + U.dinheiro(v.ler()) + " registrada." : "Reforço de " + U.dinheiro(v.ler()) + " registrado.");
        return true;
      } }],
    });
  }

  /* Contagem às cegas: quem fecha conta primeiro e só depois vê quanto deveria haver */
  async function fechar(c) {
    const A = P.app, D = A.D, r = await D.resumoCaixa(c);
    let contado = null;
    const obs = h("input", { type: "text", autocomplete: "off" });
    const passo = h("div", { class: "prosa" });
    const v = ui.dinheiro({ aoMudar: () => {} });
    const fechado = await dialogo({
      titulo: "Fechar o caixa", sub: "Aberto em " + U.dataHora(c.abertura) + (c.operador ? " por " + c.operador : ""), classe: "dialogo-pequeno",
      corpo: ({ principal }) => {
        const rotulo = principal.querySelector("span");
        const contar = () => { contado = null; rotulo.textContent = "Conferir"; trocar(passo, h("p", null, "Conte todo o dinheiro da gaveta, com o fundo de troco junto."), campo("Dinheiro contado", v)); setTimeout(() => v.entrada.focus(), 0); };
        passo.conferir = () => {
          contado = v.ler();
          if (contado == null || contado < 0) { contado = null; throw new Error("Informe quanto há na gaveta. Se está vazia, digite 0."); }
          const d = U.r2(contado - r.esperado);
          rotulo.textContent = "Fechar caixa";
          trocar(passo, h("p", { class: ["recado", Math.abs(d) < 0.005 ? "recado-bom" : "recado-alerta"] }, icone(Math.abs(d) < 0.005 ? "circle-check" : "triangle-alert"), h("span", null, Math.abs(d) < 0.005 ? "O dinheiro bateu com as vendas." : d < 0 ? "Faltam " + U.dinheiro(-d) + " na gaveta." : "Sobram " + U.dinheiro(d) + " na gaveta.")),
            gaveta(c, r), linha("Contado", U.dinheiro(contado), "forte"), Math.abs(d) >= 0.005 && h("div", null, h("button", { type: "button", class: "elo", onclick: contar }, "Contar de novo")), campo("Observação", obs, { opcional: true }));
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
      titulo: titulo || "Caixa de " + U.dataBR(c.abertura), sub: [c.aparelho, c.operador, U.hora(c.abertura) + (c.fechamento ? " às " + U.hora(c.fechamento) : ", ainda aberto")].filter(Boolean).join(", "),
      corpo: h("div", { class: "prosa" }, c.fechamento && h("p", null, seloDiferenca(c.diferenca)),
        h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", U.dinheiro(f.valor))), linha(U.plural(r.n, "venda", "vendas"), U.dinheiro(r.total), "forte")),
        h("h3", null, "Gaveta"), gaveta(c, r), c.fechamento && linha("Contado", U.dinheiro(c.contado), "forte"), (c.movs || []).length > 0 && h("ul", { class: "lista-linhas" }, movimentosDe(c)), c.obs && h("p", { class: "nota" }, c.obs)),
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
      const outros = caixas.filter((x) => !x.fechamento && x !== c), fechados = caixas.filter((x) => x.fechamento);
      const r = c ? await D.resumoCaixa(c) : null;
      const vendas = c ? (await D.vendas(c.abertura, U.hoje())).filter((v) => v.caixa === c.id).reverse() : [];
      if (!vivo || eu !== vez) return;
      trocar(pagina,
        h("header", { class: "topo" }, h("h1", null, "Caixa"), h("div", { class: "topo-acoes" }, c ? [botao("Sangria", { icone: "arrow-up", ao: acao(() => mexer(c, "Sangria")) }), botao("Suprimento", { icone: "arrow-down", ao: acao(() => mexer(c, "Suprimento")) }), botao("Fechar caixa", { tipo: "principal", icone: "lock", ao: acao(() => fechar(c)) })]
          : botao("Últimas vendas", { icone: "history", ao: acao(C.ultimasVendas) }))),
        !c && ui.cartao(null, ui.vazio(h("div", { class: "prosa" }, h("p", { class: "forte" }, "O caixa deste aparelho está fechado."), h("p", null, "Abra para conferir, no fim do dia, se o dinheiro da gaveta bate com as vendas.")), botao("Abrir caixa", { tipo: "principal", icone: "lock-open", ao: acao(async () => { if (await C.abrirCaixa()) aviso("Caixa aberto. Boas vendas."); }) }))),
        c && h("div", { class: "numeros" }, ui.numeroGrande("Vendido neste caixa", U.dinheiro(r.total), U.plural(r.n, "venda", "vendas") + (r.canceladas ? ", " + U.plural(r.canceladas, "cancelada", "canceladas") : "")),
          A.gerencia() ? ui.numeroGrande("Dinheiro na gaveta", U.dinheiro(r.esperado), "pelas contas do sistema") : ui.numeroGrande("Dinheiro na gaveta", "Conte", "o valor aparece depois da contagem"),
          ui.numeroGrande("Aberto desde", U.hora(c.abertura), (U.dia(c.abertura) === U.hoje() ? "hoje" : "em " + U.dataBR(c.abertura)) + (c.operador ? ", " + c.operador : ""))),
        c && h("div", { class: "colunas-2" }, ui.cartao("Recebido por forma de pagamento", r.formas.length ? h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", U.dinheiro(f.valor))), linha("Total", U.dinheiro(r.total), "forte")) : ui.vazio("Nenhuma venda neste caixa ainda.")),
          ui.cartao("Entradas e saídas da gaveta", (c.movs || []).length ? h("ul", { class: "lista-linhas" }, movimentosDe(c)) : ui.vazio("Nenhuma sangria ou suprimento."))),
        c && ui.cartao("Vendas deste caixa", C.tabelaVendas(vendas, { limite: 15, vazio: "As vendas aparecem aqui." })),
        outros.length > 0 && ui.cartao("Abertos em outros aparelhos", h("ul", { class: "lista-linhas" }, outros.map((x) => h("li", null, icone("monitor-smartphone"), h("div", null, h("strong", null, x.aparelho), h("small", null, "Desde " + U.dataHora(x.abertura) + (x.operador ? ", " + x.operador : ""))), A.gerencia() && botao("Ver", { classe: "botao-pequeno", ao: acao(() => ver(x)) }), A.gerencia() && botao("Fechar", { classe: "botao-pequeno", ao: acao(() => fechar(x)) })))), { sub: "Feche daqui só se aquele aparelho não estiver mais em uso." }),
        fechados.length > 0 && ui.cartao("Fechamentos", ui.tabela({ legenda: "Fechamentos de caixa", limite: 15, linhas: fechados, aoClicar: (x) => ver(x).catch(ui.erro), colunas: [
          { t: "Dia", v: (x) => [U.dataBR(x.abertura), h("small", null, U.hora(x.abertura) + " às " + U.hora(x.fechamento))] },
          { t: "Caixa", so: "medio", v: (x) => [x.operador || x.aparelho, x.operador && h("small", null, x.aparelho)] },
          { t: "Vendido", n: true, v: (x) => (x.resumo ? U.dinheiro(x.resumo.total) : "") }, { t: "Conferência", n: true, v: (x) => seloDiferenca(x.diferenca) }] })));
    }
    desenhar().catch(ui.erro);
    return { atualizar: () => desenhar().catch(ui.erro), sair: () => { vivo = false; } };
  }

  P.telas.caixa = { montar, ver };
})((globalThis.Padaria = globalThis.Padaria || {}));
