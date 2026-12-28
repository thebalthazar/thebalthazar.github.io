/* Padaria: contas a pagar e a receber, e o fiado de cada cliente. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const ehFiado = (l) => /^fiado:/.test(l.origem || "");
  const vencida = (l) => !l.pago && l.vencimento < U.hoje();
  function quando(l) {
    const d = U.diasEntre(U.hoje(), l.vencimento);
    return d === 0 ? "vence hoje" : d === 1 ? "vence amanhã" : d === -1 ? "venceu ontem" : d < 0 ? "venceu há " + -d + " dias" : d <= 7 ? "vence em " + d + " dias" : "vence em " + U.dataBR(l.vencimento);
  }

  /* ---------------- nova conta ou edição ---------------- */
  async function conta(tipo, l) {
    const D = P.app.D, saida = tipo === "Saída";
    const v = l || { categoria: "", descricao: "", valor: null, vencimento: U.hoje(), pago: false, pagoEm: "", forma: "", obs: "" };
    const cats = D.est.categorias.filter((c) => c.tipo === tipo && c.nome !== "Fiado recebido").map((c) => c.nome);
    if (v.categoria && cats.indexOf(v.categoria) < 0) cats.push(v.categoria);
    const descricao = ui.sugestoes({ value: v.descricao }, Array.from(D.est.financeiro.values()).filter((x) => x.tipo === tipo && !x.origem).map((x) => x.descricao));
    const categoria = ui.escolha([{ v: "", t: "Escolha" }].concat(cats), v.categoria), valor = ui.dinheiro({ valor: v.valor }), vencimento = ui.data(v.vencimento), obs = ui.texto({ value: v.obs });
    const pago = ui.chave(saida ? "Já está paga" : "Já recebi", v.pago, { aoMudar: () => mudar() });
    const pagoEm = ui.data(v.pagoEm || U.hoje()), forma = ui.escolha(C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => f.nome), v.forma || (saida ? "Pix" : "")), vezes = ui.numero({ casas: 0, valor: 1 });
    const doCaixa = ui.chave(saida ? "Saiu da gaveta deste caixa" : "Entrou na gaveta deste caixa", l && l.pago ? !!l.caixa : true);
    const deOutroCaixa = () => !!(l && l.pago && l.caixa) && !(D.caixaAberto() && D.caixaAberto().id === l.caixa); // já contou em outra gaveta e continua lá
    const cDesc = campo("Descrição", descricao), cValor = campo("Valor", valor, { classe: "campo-6" }), cPagoEm = campo(saida ? "Paga em" : "Recebida em", pagoEm, { classe: "campo-6" }), cForma = campo("Forma", forma, { classe: "campo-6" }), cVezes = campo("Repetir por quantos meses", vezes, { classe: "campo-6", ajuda: "1 lança só esta. 12 lança um ano, todo mês no mesmo dia." }), cCaixa = h("div", { class: "campo" }, doCaixa);
    const mudar = () => { const f = C.formasAtivas().find((x) => x.nome === forma.ler()); cPagoEm.hidden = cForma.hidden = !pago.ler(); cVezes.hidden = !!l; cCaixa.hidden = !(pago.ler() && f && f.tipo === "Dinheiro" && D.caixaAberto()) || deOutroCaixa(); };
    forma.addEventListener("change", mudar);
    mudar();
    const r = await dialogo({
      titulo: l ? "Editar conta" : saida ? "Nova despesa" : "Nova receita", sub: l || saida ? "" : "O que entra sem passar pela venda, como uma encomenda paga à parte.",
      corpo: h("div", { class: "campos" }, cDesc, cValor, campo("Vencimento", vencimento, { classe: "campo-6" }), campo("Categoria", categoria), cVezes, h("div", { class: "campo" }, pago), cPagoEm, cForma, cCaixa, campo("Observação", obs, { opcional: true }), l && h("div", { class: "campo" }, C.historicoDe(l.id, "Quem lançou e quem mudou"))),
      acoes: [l && { texto: "Excluir", icone: "trash-2", valor: "excluir" }, { texto: "Salvar", principal: true, ao: async () => {
        if (!descricao.ler()) { cDesc.dizer("Diga do que é a conta.", "erro"); descricao.entrada.focus(); return undefined; }
        if (!(valor.ler() > 0)) { cValor.dizer("Informe o valor.", "erro"); valor.entrada.focus(); return undefined; }
        if (!vencimento.ler()) throw new Error("Informe o vencimento.");
        const caixa = !pago.ler() ? "" : !cCaixa.hidden ? (doCaixa.ler() ? D.caixaAberto().id : "") : l && l.pago && l.forma === forma.ler() ? l.caixa : "";
        await D.lancar(Object.assign({}, l, { tipo, descricao: descricao.ler(), categoria: categoria.ler(), valor: valor.ler(), vencimento: vencimento.ler(), pago: pago.ler(), pagoEm: pago.ler() ? pagoEm.ler() || U.hoje() : "", forma: pago.ler() ? forma.ler() : "", obs: obs.ler(), caixa }), l ? 1 : Math.min(60, Math.max(1, Math.round(vezes.ler() || 1))));
        return "ok";
      } }].filter(Boolean),
    });
    if (r === "ok") aviso(l ? "Conta salva." : saida ? "Despesa lançada." : "Receita lançada.");
    if (r === "excluir" && (await ui.confirmar({ titulo: "Excluir esta conta?", texto: l.descricao + ", " + U.dinheiro(l.valor) + ". Ela sai do fluxo de caixa e do resultado.", sim: "Excluir", perigo: true }))) { await D.excluirLancamento(l.id); aviso("Conta excluída."); }
  }

  /* ---------------- pagar, receber, receber fiado ---------------- */
  async function quitar(l) {
    const D = P.app.D, saida = l.tipo !== "Entrada";
    const forma = ui.escolha(C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => f.nome), "Pix"), em = ui.data(U.hoje(), { max: U.hoje() });
    const doCaixa = ui.chave(saida ? "Saiu da gaveta deste caixa" : "Entrou na gaveta deste caixa", true), cCaixa = h("div", { class: "campo" }, doCaixa);
    const mudar = () => { const f = C.formasAtivas().find((x) => x.nome === forma.ler()); cCaixa.hidden = !(f && f.tipo === "Dinheiro" && D.caixaAberto()); };
    forma.addEventListener("change", mudar); mudar();
    const ok = await dialogo({ titulo: (saida ? "Pagar " : "Receber ") + U.dinheiro(l.valor), sub: l.descricao, classe: "dialogo-pequeno", corpo: h("div", { class: "campos" }, campo("Forma", forma, { classe: "campo-6" }), campo("Data", em, { classe: "campo-6" }), cCaixa),
      acoes: [{ texto: "Voltar", valor: false }, { texto: saida ? "Confirmar pagamento" : "Confirmar recebimento", principal: true, ao: async () => { await D.quitar(l.id, { forma: forma.ler(), pagoEm: em.ler() || U.hoje(), doCaixa: !cCaixa.hidden && doCaixa.ler() }); return true; } }] });
    if (ok) aviso(saida ? "Pagamento registrado." : "Recebimento registrado.");
  }
  async function receberFiado(g) {
    const D = P.app.D, valor = ui.dinheiro({ valor: g.total }), forma = ui.escolha(C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => f.nome), "Dinheiro");
    const doCaixa = ui.chave("Entrou na gaveta deste caixa", true), cCaixa = h("div", { class: "campo" }, doCaixa);
    const mudar = () => { const f = C.formasAtivas().find((x) => x.nome === forma.ler()); cCaixa.hidden = !(f && f.tipo === "Dinheiro" && D.caixaAberto()); };
    forma.addEventListener("change", mudar); mudar();
    const ok = await dialogo({ titulo: "Receber de " + g.nome, sub: "Deve " + U.dinheiro(g.total) + " em " + U.plural(g.contas.length, "conta", "contas") + ".", classe: "dialogo-pequeno",
      corpo: h("div", { class: "campos" }, campo("Valor recebido", valor, { classe: "campo-6", ajuda: "Pode ser menos: o resto continua em aberto." }), campo("Forma", forma, { classe: "campo-6" }), cCaixa),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Receber", principal: true, ao: async () => { await D.receberFiado(g.contas.map((l) => l.id), valor.ler(), { forma: forma.ler(), doCaixa: !cCaixa.hidden && doCaixa.ler() }); return true; } }] });
    if (ok) aviso("Fiado de " + g.nome + " atualizado.");
  }

  /* ---------------- lista ---------------- */
  /* No cartão do cliente, o nome dele não se repete em cada conta */
  function itemConta(l, doCliente) {
    const nome = doCliente === true ? l.descricao.replace(/^Fiado de .+, venda /, "Venda ") : l.descricao || l.categoria;
    return h("li", null, h("div", null, h("button", { type: "button", class: "elo", onclick: acao(() => conta(l.tipo, l)) }, nome), h("small", { class: vencida(l) ? "negativo" : null }, quando(l), doCliente !== true && l.categoria && l.categoria !== nome ? " · " + l.categoria : "")),
      h("span", { class: "forte" }, U.dinheiro(l.valor)), !l.pago && botao(l.tipo === "Entrada" ? "Receber" : "Pagar", { classe: "botao-pequeno", ao: acao(() => quitar(l)) }));
  }
  function grupos(lista) {
    const h7 = U.somaDias(U.hoje(), 7), g = [["Vencidas", (l) => vencida(l)], ["Hoje", (l) => l.vencimento === U.hoje()], ["Próximos 7 dias", (l) => l.vencimento > U.hoje() && l.vencimento <= h7], ["Depois", (l) => l.vencimento > h7]];
    return g.map((x) => ({ nome: x[0], contas: lista.filter(x[1]) })).filter((x) => x.contas.length);
  }

  function montar(el, partes) {
    const A = P.app, D = A.D, ABAS = ["pagar", "receber", "fiado", "feitas"], aba = ABAS.indexOf(partes[0]) < 0 ? "pagar" : partes[0];
    const pagina = h("div", { class: "pagina" });
    el.append(pagina);
    function desenhar() {
      const todas = Array.from(D.est.financeiro.values()), abertas = todas.filter((l) => !l.pago).sort((a, b) => (a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0));
      const pagar = abertas.filter((l) => l.tipo !== "Entrada"), receber = abertas.filter((l) => l.tipo === "Entrada" && !ehFiado(l)), fiados = C.fiados(), venc = pagar.filter(vencida), h7 = U.somaDias(U.hoje(), 7), perto = pagar.filter((l) => l.vencimento >= U.hoje() && l.vencimento <= h7);
      const total = (l) => U.dinheiro(U.soma(l, (x) => x.valor));
      let corpo;
      if (aba === "fiado") corpo = fiados.length ? fiados.map((g) => ui.cartao(g.nome, h("ul", { class: "lista-linhas" }, g.contas.map((l) => itemConta(l, true))), { sub: "Deve " + U.dinheiro(g.total), acoes: [botao("Receber", { classe: "botao-pequeno", icone: "hand-coins", ao: acao(() => receberFiado(g)) })] })) : ui.cartao(null, ui.vazio("Ninguém deve fiado. Para vender fiado, escolha essa forma na hora de cobrar."));
      else if (aba === "feitas") {
        const feitas = todas.filter((l) => l.pago).sort((a, b) => (a.pagoEm < b.pagoEm ? 1 : -1));
        corpo = h("section", { class: "cartao" }, h("div", { class: "tabela-solta" }, ui.tabela({ legenda: "Contas pagas e recebidas", linhas: feitas, limite: 60, vazio: "Nada pago ou recebido ainda.", aoClicar: (l) => conta(l.tipo, l).catch(ui.erro), colunas: [{ t: "Conta", v: (l) => [(l.descricao || l.categoria).replace(/([A-Z])-(\d)/, "$1\u2011$2"), h("small", null, l.categoria, h("span", { class: "so-celular" }, " · " + U.dataBR(l.pagoEm)))] }, { t: "Data", so: "medio", v: (l) => U.dataBR(l.pagoEm) }, { t: "Forma", so: "medio", v: (l) => l.forma }, { t: "Valor", n: true, v: (l) => h("span", { class: l.tipo === "Entrada" ? "positivo" : null }, U.dinheiro(l.tipo === "Entrada" ? l.valor : -l.valor)) }] })));
      } else {
        const lista = aba === "pagar" ? pagar : receber;
        corpo = lista.length ? grupos(lista).map((g) => ui.cartao(g.nome, h("ul", { class: "lista-linhas" }, g.contas.slice(0, 80).map((l) => itemConta(l))), { sub: U.plural(g.contas.length, "conta", "contas") + ", " + total(g.contas) })) : ui.cartao(null, ui.vazio(aba === "pagar" ? "Nenhuma conta a pagar. Lance aluguel, luz, salários e fornecedores para o fluxo de caixa mostrar o que vem pela frente." : "Nada a receber além do fiado e dos cartões, que o sistema já acompanha."));
      }
      trocar(pagina, h("header", { class: "topo" }, h("h1", null, "Financeiro"), h("div", { class: "topo-acoes" }, botao("Nova receita", { icone: "plus", ao: acao(() => conta("Entrada")) }), botao("Nova despesa", { tipo: "principal", icone: "plus", ao: acao(() => conta("Saída")) }))),
        h("div", { class: "numeros" }, ui.numeroGrande("Vencidas", total(venc), venc.length ? U.plural(venc.length, "conta atrasada", "contas atrasadas") : "nada atrasado", { classe: venc.length ? "numero-critico" : "numero-bom" }), ui.numeroGrande("A pagar em 7 dias", total(perto), U.plural(perto.length, "conta", "contas")),
          ui.numeroGrande("Fiado a receber", U.dinheiro(U.soma(fiados, (g) => g.total)), U.plural(fiados.length, "cliente", "clientes")), ui.numeroGrande("Outras a receber", total(receber), U.plural(receber.length, "conta", "contas"))),
        ui.abas([{ v: "pagar", t: "A pagar", n: venc.length }, { v: "receber", t: "A receber" }, { v: "fiado", t: "Fiado" }, { v: "feitas", t: "Pagas e recebidas" }], aba, (v) => A.ir("financeiro/" + v), "Financeiro"), corpo);
    }
    desenhar();
    return { atualizar: desenhar };
  }
  P.telas.financeiro = { montar, receberFiado };
})((globalThis.Padaria = globalThis.Padaria || {}));
