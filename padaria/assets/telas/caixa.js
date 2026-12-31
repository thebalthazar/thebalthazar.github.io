/* Padaria: o caixa. Começa com o que se conta na gaveta, anota o que entra e o que sai, e termina com outra contagem. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum, { COMUM } = P.regras;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const linha = (e, d, classe) => h("div", { class: ["conta", classe] }, h("span", null, e), h("span", null, d));
  const seloDiferenca = (d) => (Math.abs(d) < 0.005 ? ui.selo("Bateu", "bom", "check") : d < 0 ? ui.selo("Faltou " + U.dinheiro(-d), "critico") : ui.selo("Sobrou " + U.dinheiro(d), "alerta"));
  const depois = (c, m) => !!c.fechamento && m.data > c.fechamento; // levado da gaveta com o caixa já fechado

  /* A conta da gaveta, na ordem em que a pessoa pensa: começou com, entrou, saiu, devia ter */
  function gaveta(c, r) {
    return h("div", null, linha("Começou com", U.dinheiro(c.fundo)), linha("Vendas em dinheiro", U.dinheiro(r.dinheiro)),
      r.suprimentos > 0 && linha("Dinheiro colocado (suprimento)", U.dinheiro(r.suprimentos)), r.recebidos > 0 && linha("Fiado e contas recebidos", U.dinheiro(r.recebidos)),
      r.sangrias > 0 && linha("Dinheiro retirado (sangria)", U.dinheiro(-r.sangrias)), r.pagos > 0 && linha("Contas pagas com a gaveta", U.dinheiro(-r.pagos)),
      linha(c.fechamento ? "Devia ter" : "Deve ter agora", U.dinheiro(c.fechamento ? c.esperado : r.esperado), "forte"));
  }
  function movimentosDe(c, r) {
    const li = (sai, nome, nota, valor) => h("li", null, icone(sai ? "arrow-up" : "arrow-down"), h("div", null, h("strong", null, nome), h("small", null, nota)), h("span", { class: "forte" }, U.dinheiro(sai ? -valor : valor)));
    const linhas = (c.movs || []).slice().reverse().map((m) => li(m.tipo === "Sangria", m.tipo, [U.hora(m.data) + (depois(c, m) ? ", depois de fechar" : ""), m.por, m.acesso && "no acesso de " + m.acesso, m.motivo].filter(Boolean).join(", "), m.valor))
      .concat((r.contas || []).map((x) => li(x.tipo !== "Entrada", x.tipo === "Entrada" ? "Recebido" : "Despesa paga", x.descricao, x.valor)));
    return linhas.length ? h("ul", { class: "lista-linhas" }, linhas) : null;
  }

  /* ---------------- retirar e colocar ---------------- */

  /* Sangria pede a senha de quem está levando o dinheiro, mesmo de quem já entrou: é o nome dessa pessoa que fica no
     histórico. Com o caixa já fechado, é o que sai da gaveta antes de guardar o troco do dia seguinte. */
  async function mexer(c, tipo) {
    const A = P.app, D = A.D, sangria = tipo === "Sangria", fechado = !!c.fechamento, eu = D.sessao;
    const pessoas = sangria ? D.quemRetira().filter((u) => u.acesso && !u.acesso.trocar) : [], certo = pessoas.find((u) => u.id === eu.id) || (pessoas.length === 1 && pessoas[0]);
    if (sangria && !pessoas.length) throw new Error("Ninguém está autorizado a fazer sangria. Um administrador escolhe quem pode no menu Funcionários.");
    /* só quem administra vê, antes da contagem, quanto há na gaveta. Depois de fechado, todos sabem: foi contado */
    const tem = fechado ? COMUM.naGaveta(c) : A.adm() ? (await D.resumoCaixa(c)).esperado : null;
    let rotulo = null;
    const v = ui.dinheiro({ aoMudar: (x) => { mostrar(x); if (fechado) fica.entrada.value = x == null ? "" : U.valor(U.r2(tem - x)); } }), cValor = campo(fechado ? "Retirar" : "Valor", v, { classe: fechado && "campo-6" });
    const fica = ui.dinheiro({ valor: fechado ? tem : null, aoMudar: (x) => { const y = x == null ? null : U.r2(tem - x); v.entrada.value = y == null ? "" : U.valor(y); cValor.dizer(""); mostrar(y); } });
    const sobra = h("div", { "aria-live": "polite" });
    function mostrar(x) {
      if (rotulo) rotulo.textContent = (sangria ? "Retirar" : "Colocar") + (x > 0 ? " " + U.dinheiro(x) : "");
      if (sangria && tem != null && x > tem) cValor.dizer(fechado ? "Na gaveta há " + U.dinheiro(tem) + "." : "Pelas contas do sistema, há " + U.dinheiro(tem) + " na gaveta.", fechado ? "erro" : "alerta"); else cValor.dizer("");
      if (tem != null && !fechado) trocar(sobra, linha(sangria ? "Fica na gaveta" : "Vai para", U.dinheiro(U.r2(tem + (sangria ? -1 : 1) * (x || 0))), "fraco"));
    }
    const motivo = ui.sugestoes({ maxlength: 100 }, sangria ? ["Depósito no banco", "Cofre", "Excesso de dinheiro na gaveta"] : ["Troco", "Reforço da gaveta"]), cMotivo = campo("Motivo", motivo, { opcional: true });
    /* Pagar algo com o dinheiro da gaveta é despesa: precisa chegar ao fluxo de caixa e ao resultado */
    const antigas = A.adm() ? Array.from(D.est.financeiro.values()).filter((l) => l.tipo === "Saída" && !l.origem).map((l) => l.descricao) : [];
    const oque = ui.sugestoes({ placeholder: "Gelo, gás, entrega...", maxlength: 100 }, antigas), cOque = campo("O que foi pago", oque);
    const categoria = ui.escolha([{ v: "", t: "Escolha" }].concat(D.est.categorias.filter((x) => x.tipo === "Saída").map((x) => x.nome)), ""), cCategoria = campo("Categoria", categoria);
    const destino = sangria && !fechado && ui.segmentos([{ v: "guardar", t: "Guardar" }, { v: "pagar", t: "Pagar despesa" }], "guardar", () => mudar(), "Para que é o dinheiro");
    const paga = () => !!destino && destino.ler() === "pagar";
    const mudar = () => { cMotivo.hidden = paga(); cOque.hidden = cCategoria.hidden = !paga(); };
    mudar();
    const quem = ui.escolha((certo ? [] : [{ v: "", t: "Escolha" }]).concat(pessoas.map((u) => ({ v: u.login, t: u.nome }))), certo ? certo.login : ""), s = P.entrada.senha({ autocomplete: "off" });
    const cQuem = campo("Quem está retirando", quem), cSenha = campo("Senha", s, { ajuda: D.exemplo ? "No exemplo, a senha é “" + P.entrada.SENHA_EXEMPLO + "”." : "A retirada fica registrada no nome dessa pessoa." });
    quem.addEventListener("change", () => { s.entrada.value = ""; cSenha.dizer(""); s.entrada.focus(); });

    async function gravar() {
      const valor = v.ler();
      if (!(valor > 0)) throw Object.assign(new Error("Informe o valor."), { campo: "valor" });
      if (fechado && valor > tem) throw Object.assign(new Error("Na gaveta há " + U.dinheiro(tem) + "."), { campo: "valor" });
      if (paga() && !oque.ler()) throw Object.assign(new Error("Diga o que foi pago."), { campo: "oque" });
      if (!sangria) { await D.mexerCaixa(c.id, tipo, valor, motivo.ler()); return true; }
      if (!quem.ler()) throw Object.assign(new Error("Escolha quem está retirando."), { campo: "login" });
      const como = await A.acesso.paraRetirar(quem.ler(), s.ler());
      if (paga()) {
        const f = D.est.formas.find((x) => x.tipo === "Dinheiro");
        await D.lancar({ tipo: "Saída", categoria: categoria.ler(), descricao: oque.ler(), valor, vencimento: U.hoje(), pago: true, pagoEm: U.hoje(), forma: f ? f.nome : "Dinheiro", caixa: c.id, obs: como.id === eu.id ? "" : "Retirado por " + como.nome + ", no acesso de " + eu.nome }, 1, como);
      } else await D.mexerCaixa(c.id, tipo, valor, motivo.ler(), como);
      return { por: como.nome, valor, pagou: paga() };
    }
    const r = await dialogo({
      titulo: sangria ? "Retirar dinheiro (sangria)" : "Colocar dinheiro (suprimento)", classe: "dialogo-pequeno", foco: v.entrada,
      sub: !sangria ? "Dinheiro que entra na gaveta sem ser venda, como mais troco." : fechado ? "Escolha quanto levar e quanto deixar para o próximo caixa." : "Dinheiro que sai da gaveta sem ser troco de venda.",
      corpo: ({ principal }) => { rotulo = principal.querySelector("span"); return h("div", { class: "campos" }, fechado ? [cValor, campo("Deixar na gaveta", fica, { classe: "campo-6" })] : [cValor, tem != null && h("div", { class: "campo" }, sobra)], destino && h("div", { class: "campo" }, destino), cMotivo, cOque, cCategoria, sangria && [cQuem, cSenha]); },
      acoes: [{ texto: "Voltar", valor: false }, { texto: sangria ? "Retirar" : "Colocar", icone: sangria ? "key-round" : null, principal: true, ao: () => P.entrada.tentar({ valor: cValor, oque: cOque, login: cQuem, senha: cSenha }, gravar) }],
    });
    if (!r) return false;
    if (!sangria) aviso(U.dinheiro(v.ler()) + " colocados na gaveta.");
    else if (r.pagou) aviso("Despesa de " + U.dinheiro(r.valor) + " paga com o dinheiro da gaveta, em nome de " + r.por + ".");
    else aviso("Retirada de " + U.dinheiro(r.valor) + " registrada em nome de " + r.por + ".", { tempo: 9000, acao: { texto: "Imprimir", ao: () => { const n = D.est.caixas.get(c.id); P.impressao.sangria(n, n.movs[n.movs.length - 1]).catch(ui.erro); } } });
    return true;
  }

  /* Quem deve fiado costuma pagar no balcão, então quem está no caixa também recebe */
  async function receberFiado() {
    const g = await dialogo({ titulo: "Receber fiado", classe: "dialogo-pequeno", corpo: ({ fechar }) => h("ul", { class: "lista-linhas" }, C.fiados().map((x) => h("li", null, h("div", null, h("strong", null, x.nome), h("small", null, U.plural(x.contas.length, "conta", "contas"))), h("span", { class: "forte" }, U.dinheiro(x.total)), botao("Receber", { classe: "botao-pequeno", ao: () => fechar(x) })))) });
    if (g) await P.telas.financeiro.receberFiado(g);
  }

  /* ---------------- fechar ---------------- */

  /* Outro aparelho que vendeu neste caixa e está há tempo sem falar com a planilha pode ter venda que ainda não chegou */
  async function calados(c) {
    const D = P.app.D;
    if (!D.conexao) return [];
    const nomes = new Set((await D.vendas(c.abertura, U.hoje())).filter((v) => v.caixa === c.id && v.aparelho !== D.aparelho.nome).map((v) => v.aparelho)), limite = Date.parse(U.agora() + "Z") - 30 * 60000;
    return D.aparelhos.filter((a) => nomes.has(a.nome) && a.visto && Date.parse(a.visto.slice(0, 19) + "Z") < limite);
  }

  /* Contagem às cegas: quem fecha conta primeiro e só depois vê quanto devia ter. Quem é Usuário sabe
     que não bateu e conta outra vez, mas o tamanho da diferença só aparece com o caixa já fechado:
     quem visse "sobram R$ 20" antes poderia contar de novo sem eles. */
  async function fechar(c) {
    const A = P.app, D = A.D, adm = A.adm(), mudos = await calados(c);
    let contado = null, errou = false;
    /* enquanto a pessoa conta, chegam as vendas que outros aparelhos fizeram nesta gaveta */
    const chegou = D.conexao ? Promise.race([A.S.agora(), new Promise((ok) => setTimeout(ok, 8000))]).catch(() => {}) : Promise.resolve();
    const obs = h("input", { type: "text", autocomplete: "off", maxlength: 300 }), passo = h("div", { class: "prosa" }), v = ui.dinheiro();
    const fechado = await dialogo({
      titulo: "Fechar o caixa", sub: "Aberto " + C.quando(c.abertura) + (c.operador ? ", por " + c.operador : "") + ", com " + U.dinheiro(c.fundo) + ".", classe: "dialogo-pequeno",
      corpo: ({ principal }) => {
        const rotulo = principal.querySelector("span");
        const contar = () => {
          contado = null; rotulo.textContent = "Conferir";
          trocar(passo, mudos.length > 0 && !errou && h("p", { class: "recado recado-alerta" }, icone("cloud-off"), h("span", null, U.juntar(mudos.map((a) => "“" + a.nome + "”")) + (mudos.length > 1 ? " venderam" : " vendeu") + " neste caixa e " + (mudos.length > 1 ? "não falam" : "não fala") + " com a planilha desde " + C.quando(mudos[0].visto) + ". Abra o aplicativo lá antes de fechar, para nenhuma venda ficar de fora.")),
            errou ? h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, "Não bateu com as vendas. Conte mais uma vez, com calma.")) : h("p", null, "Conte todo o dinheiro que está na gaveta, inclusive o que já estava nela quando o caixa abriu."), campo("Quanto dinheiro tem na gaveta", v));
          setTimeout(() => { v.entrada.focus(); v.entrada.select(); }, 0);
        };
        passo.conferir = async () => {
          const n = v.ler();
          if (n == null || n < 0) throw new Error("Informe quanto há na gaveta. Se está vazia, digite 0.");
          await chegou;
          const r = await D.resumoCaixa(D.est.caixas.get(c.id)), d = U.r2(n - r.esperado), bateu = Math.abs(d) < 0.005;
          if (!adm && !bateu && !errou) { errou = true; contar(); return; }
          contado = n;
          rotulo.textContent = "Fechar o caixa";
          if (!adm && !bateu) {
            trocar(passo, h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, "Continua sem bater. Feche assim mesmo: a diferença fica registrada para quem administra.")), linha("Contado", U.dinheiro(contado), "forte"), campo("O que pode ter acontecido", obs, { opcional: true }));
            return;
          }
          trocar(passo, h("p", { class: ["recado", bateu ? "recado-bom" : "recado-alerta"] }, icone(bateu ? "circle-check" : "triangle-alert"), h("span", null, bateu ? "O dinheiro bateu com as vendas." : d < 0 ? "Faltam " + U.dinheiro(-d) + " na gaveta." : "Sobram " + U.dinheiro(d) + " na gaveta.")),
            gaveta(c, r), linha("Terminou com (contado)", U.dinheiro(contado), "forte"), !bateu && h("div", null, h("button", { type: "button", class: "elo", onclick: contar }, "Contar de novo")), campo("Observação", obs, { opcional: true }));
        };
        contar();
        return passo;
      },
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Conferir", principal: true, ao: async () => {
        if (contado == null) { await passo.conferir(); return undefined; }
        await D.fecharCaixa(c.id, contado, obs.value.trim());
        return true;
      } }],
    });
    if (fechado) await terminou(D.est.caixas.get(c.id));
  }

  /* O caixa fechou. Falta decidir o dinheiro: guardar uma parte agora ou deixar tudo na gaveta. */
  async function terminou(c) {
    const D = P.app.D, tem = COMUM.naGaveta(c);
    const x = await dialogo({
      titulo: "Caixa fechado", sub: "Por " + (c.fechou || c.operador) + ", às " + U.hora(c.fechamento) + ".", foco: ".dialogo-pe .botao-principal",
      corpo: h("div", { class: "prosa" }, h("p", null, seloDiferenca(c.diferenca)), h("div", null, linha("Começou com", U.dinheiro(c.fundo)), linha("Terminou com", U.dinheiro(c.contado), "forte")),
        tem > 0 && h("p", null, "Vai guardar parte desse dinheiro agora? O que ficar na gaveta é com o que o próximo caixa começa.")),
      acoes: [{ texto: "Imprimir", icone: "printer", ao: async () => { await P.impressao.caixa(c, c.resumo); } }, tem > 0 && { texto: "Retirar dinheiro", icone: "arrow-up", valor: "retirar" }, { texto: tem > 0 ? "Deixar na gaveta" : "Pronto", principal: true, valor: "" }].filter(Boolean),
    });
    if (x === "retirar") await mexer(D.est.caixas.get(c.id), "Sangria");
  }

  async function ver(c) {
    const D = P.app.D, r = c.resumo || (await D.resumoCaixa(c)), tirou = U.r2(c.fechamento ? c.contado - COMUM.naGaveta(c) : 0);
    const x = await dialogo({
      titulo: "Caixa de " + U.dataBR(c.abertura), sub: c.aparelho,
      corpo: h("div", { class: "prosa" }, c.fechamento && h("p", null, seloDiferenca(c.diferenca)),
        h("div", null, linha("Abriu", c.operador + ", às " + U.hora(c.abertura)), c.fechamento ? linha("Fechou", (c.fechou || c.operador) + ", " + (U.dia(c.fechamento) === U.dia(c.abertura) ? "" : "em " + U.dataBR(c.fechamento) + ", ") + "às " + U.hora(c.fechamento)) : linha("Fechou", "ainda aberto")),
        h("h3", null, "Dinheiro na gaveta"), h("div", null, gaveta(c, r), c.fechamento && [linha("Terminou com (contado)", U.dinheiro(c.contado), "forte"), tirou > 0 && linha("Retirado depois de fechar", U.dinheiro(-tirou)), linha("Ficou na gaveta", U.dinheiro(COMUM.naGaveta(c)), tirou > 0 ? "forte" : null)]),
        movimentosDe(c, r), h("h3", null, "Vendas"), h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", U.dinheiro(f.valor))), linha(U.plural(r.n, "venda", "vendas"), U.dinheiro(r.total), "forte")),
        (c.tarde || []).length > 0 && h("p", { class: "nota" }, U.plural(c.tarde.length, "registro chegou", "registros chegaram") + " de outro aparelho depois do fechamento, e a conta foi refeita. O histórico mostra qual."), c.obs && h("p", { class: "nota" }, c.obs)),
      acoes: [{ texto: "Imprimir", icone: "printer", valor: "imprimir" }, { texto: "Fechar", principal: true, valor: "" }],
    });
    if (x === "imprimir") await P.impressao.caixa(c, r);
  }

  /* ---------------- a tela ---------------- */

  function montar(el) {
    const A = P.app, D = A.D, pagina = h("div", { class: "pagina" });
    let vivo = true, vez = 0;
    el.append(pagina);
    const abrir = acao(C.abrirCaixa), atual = () => { const c = D.caixaAberto(); if (!c) throw new Error("O caixa já foi fechado."); return c; };

    /* Fechado: o que fazer agora e quanto ficou na gaveta da última vez */
    function parado() {
      const u = D.ultimoFechamento(), tem = u ? COMUM.naGaveta(u) : 0, tirou = u ? U.r2(u.contado - tem) : 0;
      return h("div", { class: ["colunas-2", "caixa-parado"] },
        ui.cartao(null, h("div", { class: "caixa-convite" }, icone("lock"), h("h2", null, "O caixa está fechado"), h("p", null, C.semCaixa()), botao("Abrir o caixa", { tipo: "principal", icone: "lock-open", ao: abrir }))),
        u && ui.cartao("Último fechamento", h("div", null, linha("Terminou com", U.dinheiro(u.contado)), tirou > 0 && linha("Retirado depois de fechar", U.dinheiro(-tirou)), linha("Está na gaveta", U.dinheiro(tem), "forte"), tem > 0 && h("div", { class: "acoes-form" }, botao("Retirar dinheiro", { classe: "botao-pequeno", icone: "arrow-up", ao: acao(() => mexer(D.ultimoFechamento(), "Sangria")) }))),
          { sub: C.quando(u.fechamento).replace(/^./, (x) => x.toUpperCase()) + ", por " + (u.fechou || u.operador) }));
    }
    /* Aberto: começou com, entrou, saiu e quanto deve ter. Para quem ainda vai contar a gaveta, a tela não entrega quanto entrou em dinheiro */
    function andando(c, r, adm) {
      const saiu = U.r2(r.sangrias + r.pagos), entrou = U.r2(r.dinheiro + r.suprimentos + r.recebidos), n = (c.movs || []).filter((m) => m.tipo === "Sangria").length + r.contas.filter((x) => x.tipo !== "Entrada").length;
      return h("div", { class: "numeros" }, ui.numeroGrande("Começou com", U.dinheiro(c.fundo), C.quando(c.abertura) + (c.operador ? ", por " + c.operador : "")),
        adm ? ui.numeroGrande("Entrou em dinheiro", U.dinheiro(entrou), "vendas" + (r.recebidos ? ", fiado recebido" : "") + (r.suprimentos ? ", suprimento" : "")) : ui.numeroGrande("Vendas", U.num(r.n), r.canceladas ? "e " + U.plural(r.canceladas, "cancelada", "canceladas") : "desde a abertura"),
        ui.numeroGrande("Saiu", U.dinheiro(saiu), n ? U.plural(n, "retirada", "retiradas") : "nada ainda"),
        adm ? ui.numeroGrande("Deve ter agora", U.dinheiro(r.esperado), "pelas contas do sistema") : ui.numeroGrande("Deve ter agora", "A contar", "o sistema confere no fechamento"));
    }

    async function desenhar() {
      const eu = ++vez, c = D.caixaAberto(), adm = A.adm(), nome = D.sessao.nome;
      const caixas = Array.from(D.est.caixas.values()).sort((a, b) => (a.abertura < b.abertura ? 1 : -1));
      /* o faturamento dos outros dias é com quem administra: o atendente vê os caixas de que participou */
      const outros = caixas.filter((x) => !x.fechamento && x !== c), dias = caixas.filter((x) => x.fechamento && (adm || x.operador === nome || x.fechou === nome));
      const r = c ? await D.resumoCaixa(c) : null, vendas = c ? (await D.vendas(c.abertura, U.hoje())).filter((v) => v.caixa === c.id).reverse() : [];
      if (!vivo || eu !== vez) return;
      const emDinheiro = new Set(adm ? [] : vendas.flatMap((v) => v.pagamentos.filter((x) => x.tipo === "Dinheiro").map((x) => x.forma)));
      const deFora = caixas.some((x) => COMUM.gavetaDe(x) !== D.aparelho.id || x.aparelhoId !== D.aparelho.id);
      trocar(pagina,
        h("header", { class: "topo" }, h("h1", null, "Caixa ", c ? ui.selo("Aberto", "bom", "lock-open") : ui.selo("Fechado", "", "lock")), h("div", { class: "topo-acoes" }, c ? [botao("Sangria", { icone: "arrow-up", dica: "Retirar dinheiro da gaveta, com senha", ao: acao(() => mexer(atual(), "Sangria")) }), botao("Suprimento", { icone: "arrow-down", dica: "Colocar dinheiro na gaveta", ao: acao(() => mexer(atual(), "Suprimento")) }), C.fiados().length > 0 && botao("Receber fiado", { icone: "hand-coins", ao: acao(receberFiado) }), botao("Fechar o caixa", { tipo: "principal", icone: "lock", ao: acao(() => fechar(atual())) })]
          : botao("Últimas vendas", { icone: "history", ao: acao(C.ultimasVendas) }))),
        c ? andando(c, r, adm) : parado(),
        c && h("div", { class: "colunas-2" }, ui.cartao("Recebido por forma de pagamento", r.formas.length ? h("div", null, r.formas.map((f) => linha(f.nome + " (" + f.n + ")", emDinheiro.has(f.nome) ? "a contar" : U.dinheiro(f.valor))), adm && linha(U.plural(r.n, "venda", "vendas") + (r.canceladas ? " e " + U.plural(r.canceladas, "cancelada", "canceladas") : ""), U.dinheiro(r.total), "forte")) : ui.vazio("Nenhuma venda neste caixa ainda.")),
          ui.cartao("Entradas e saídas da gaveta", movimentosDe(c, r) || ui.vazio("Nada além das vendas em dinheiro."))),
        c && ui.cartao("Vendas deste caixa", C.tabelaVendas(vendas, { limite: 15, vazio: "As vendas aparecem aqui." })),
        outros.length > 0 && ui.cartao("Abertos em outra gaveta", h("ul", { class: "lista-linhas" }, outros.map((x) => h("li", null, icone("monitor-smartphone"), h("div", null, h("strong", null, x.aparelho), h("small", null, "Aberto " + C.quando(x.abertura) + (x.operador ? ", por " + x.operador : ""))), adm && botao("Ver", { classe: "botao-pequeno", ao: acao(() => ver(x)) }), adm && botao("Fechar", { classe: "botao-pequeno", ao: acao(() => fechar(x)) })))), adm ? { sub: "Feche daqui só se aquele aparelho não estiver mais em uso." } : null),
        dias.length > 0 && ui.cartao(adm ? "Aberturas e fechamentos" : "Suas aberturas e fechamentos", ui.tabela({ legenda: "Aberturas e fechamentos do caixa", limite: 15, linhas: dias, aoClicar: (x) => ver(x).catch(ui.erro), colunas: [
          { t: "Dia", v: (x) => [U.dataBR(x.abertura), h("small", null, U.hora(x.abertura) + " às " + U.hora(x.fechamento))] },
          { t: "Abriu e fechou", so: "medio", v: (x) => [x.operador + (x.fechou && x.fechou !== x.operador ? " e " + x.fechou : ""), h("small", null, x.aparelho)] },
          { t: "Vendido", n: true, so: "grande", v: (x) => (x.resumo ? U.dinheiro(x.resumo.total) : "") },
          { t: "Começou com", n: true, v: (x) => U.dinheiro(x.fundo) }, { t: "Terminou com", n: true, v: (x) => [U.dinheiro(x.contado), h("span", { class: "so-celular quebra" }, seloDiferenca(x.diferenca))] }, { t: "Diferença", n: true, so: "medio", v: (x) => seloDiferenca(x.diferenca) }] })),
        (deFora || D.aparelhos.length > 1) && h("p", { class: "nota" }, icone("wallet"), " Este aparelho usa " + C.nomeGaveta() + ". ", h("button", { type: "button", class: "elo", onclick: acao(() => C.escolherGaveta(true)) }, "Mudar")));
    }
    desenhar().catch(ui.erro);
    return { atualizar: () => desenhar().catch(ui.erro), sair: () => { vivo = false; } };
  }

  P.telas.caixa = { montar, ver };
})((globalThis.Padaria = globalThis.Padaria || {}));
