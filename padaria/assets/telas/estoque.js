/* Padaria: posição do estoque, validade, compras, produção, perdas e contagem. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;

  const TIPOS = {
    Compra: { titulo: "Entrada de compra", icone: "truck", dica: "O que chegou do fornecedor", botao: "Dar entrada", sinal: 1, filtro: (p) => p.tipo !== "Produção própria" || p.controla, feito: "Entrada registrada. O custo médio foi atualizado." },
    "Produção": { titulo: "Produção", icone: "chef-hat", dica: "O que saiu do forno", botao: "Registrar produção", sinal: 1, filtro: (p) => p.tipo === "Produção própria", feito: "Produção registrada." },
    Perda: { titulo: "Perda", icone: "trash-2", dica: "O que foi para o lixo ou para o consumo da casa", botao: "Registrar perda", sinal: -1, filtro: () => true, feito: "Perda registrada." },
    Contagem: { titulo: "Contagem", icone: "clipboard-list", dica: "O que há na prateleira agora", botao: "Acertar saldos", sinal: 0, filtro: () => true, feito: "Saldos acertados pela contagem." },
  };
  const seloSituacao = (s) => ({ negativo: ui.selo("Negativo", "critico"), zerado: ui.selo("Zerado", "critico"), baixo: ui.selo("Repor", "alerta"), ok: h("span", { class: "fraco" }, "Ok") }[s] || "");

  /* ---------------- lançar movimento ---------------- */
  async function movimento(tipo, comeco, liberou, porque) {
    const A = P.app, D = A.D, t = TIPOS[tipo], compra = tipo === "Compra", contagem = tipo === "Contagem";
    const verCusto = A.adm();
    const linhas = new Map(); // id do produto: { p, q: quantidade, total: valor pago }
    const lista = h("div", { class: "linhas-mov" }), rodape = h("div", { class: "prosa" });
    const produtos = () => Array.from(D.est.produtos.values()).filter((p) => t.filtro(p) && (p.ativo || p.tipo === "Insumo") && !linhas.has(p.id));
    const fornecedor = ui.sugestoes({}, (await D.ultimosMovimentos(400)).map((m) => m.fornecedor));
    const motivo = ui.escolha(["Sobra do dia", "Vencido", "Quebra", "Consumo da casa", "Doação", "Outro"], porque || "Sobra do dia");
    const aviso2 = h("p", { class: "conta forte" });
    const forma = ui.escolha([{ v: "depois", t: "Pagar depois" }].concat(C.formasAtivas().filter((f) => f.tipo !== "Fiado").map((f) => ({ v: f.nome, t: "Pago em " + f.nome })), { v: "nao", t: "Não lançar no financeiro" }), "depois", { onchange: () => total() });
    const vence = ui.data(U.somaDias(U.hoje(), 7)), cVence = campo("Vencimento", vence, { classe: "campo-6" });
    const doCaixa = ui.chave("Saiu da gaveta deste caixa", true), cCaixa = h("div", { class: "campo" }, doCaixa);

    /* A receita de cada produto diz o que a fornada tira do estoque */
    const usa = h("section", { class: "vai-usar" });
    function gastar() {
      const g = tipo === "Produção" ? R.gastoDaProducao(Array.from(linhas.values()).filter((l) => l.q > 0).map((l) => ({ p: l.p.id, qtd: l.q })), D.est.produtos) : [];
      usa.hidden = !g.length;
      trocar(usa, h("h3", null, "Sai do estoque de ingredientes"), h("ul", { class: "lista-compras" }, g.map((x) => { const p = D.est.produtos.get(x.p), tem = p.estoque || 0; return h("li", null, h("span", null, p.nome, x.qtd > tem && h("small", { class: "negativo" }, tem > 0 ? "só há " + U.saldo(tem, p.unidade) : "sem saldo")), h("strong", null, U.saldo(x.qtd, p.unidade))); })));
    }
    const soma = () => U.r2(U.soma(Array.from(linhas.values()), (l) => l.total || 0));
    function total() {
      gastar();
      const f = C.formasAtivas().find((x) => x.nome === forma.ler());
      aviso2.hidden = !compra;
      trocar(aviso2, h("span", null, "Total da compra"), h("strong", null, U.dinheiro(soma())));
      cVence.hidden = forma.ler() !== "depois";
      cCaixa.hidden = !(f && f.tipo === "Dinheiro" && D.caixaAberto());
    }
    function incluir(p, q) {
      const l = { p, q: q == null ? null : q, total: null, vence: compra && p.validade != null ? U.somaDias(U.hoje(), p.validade) : "" };
      linhas.set(p.id, l);
      const ajuda = h("small", null), acertar = () => {
        const saldo = p.controla ? p.estoque : 0;
        if (contagem) ajuda.textContent = l.q == null || !verCusto ? "por " + p.unidade : l.q === saldo ? "Confere com o sistema" : "No sistema: " + U.saldo(saldo, p.unidade) + ". Diferença: " + (l.q > saldo ? "+" : "") + U.saldo(l.q - saldo, p.unidade);
        else if (compra) ajuda.textContent = l.q > 0 && l.total > 0 ? "Sai a " + U.custoTxt(l.total / l.q) + " por " + p.unidade + (p.custo != null ? " (custo atual " + U.custoTxt(p.custo) + ")" : "") : "por " + p.unidade;
        else ajuda.textContent = (p.controla ? "Saldo: " + U.saldo(p.estoque, p.unidade) + (l.q > 0 ? ", fica " + U.saldo(p.estoque + t.sinal * l.q, p.unidade) : "") : "Sem controle de estoque") + (tipo === "Produção" && p.controla && p.validade != null ? ". Vence " + (p.validade ? "em " + U.dataCurta(U.somaDias(U.hoje(), p.validade)) : "hoje") : "");
        total();
      };
      const qtd = ui.numero({ casas: 0, casasMax: 3, valor: l.q, sufixo: p.unidade, rotulo: "Quantidade de " + p.nome, aoMudar: (v) => { l.q = v; acertar(); } });
      qtd.entrada.dataset.produto = p.id;
      const valor = compra && ui.dinheiro({ rotulo: "Valor pago em " + p.nome, dica: "total", aoMudar: (v) => { l.total = v; acertar(); } });
      const dia = compra && ui.data(l.vence, { "aria-label": "Validade de " + p.nome, min: U.hoje(), onchange: () => { l.vence = dia.ler(); } }), cDia = compra && h("label", { class: "linha-validade", hidden: !l.vence }, "Vence em", dia);
      const pedir = compra && h("button", { type: "button", class: "elo", hidden: !!l.vence, onclick: () => { pedir.hidden = true; cDia.hidden = false; dia.focus(); } }, "Informar validade");
      const linha = h("div", { class: ["linha-mov", !compra && "sem-custo"] }, h("div", null, h("strong", null, p.nome), ajuda, pedir, cDia), qtd, valor, ui.botaoIcone("x", "Tirar " + p.nome, () => { linhas.delete(p.id); linha.remove(); vazio.hidden = linhas.size > 0; total(); }));
      lista.append(linha);
      vazio.hidden = true;
      acertar();
      return qtd.entrada;
    }
    const vazio = ui.vazio(contagem ? "Procure o item ou escolha uma categoria inteira para contar." : "Procure o produto acima para começar.");
    const busca = C.buscaProduto({ produtos, rotulo: "Adicionar produto", dica: "Adicionar produto", nota: (p) => (p.controla ? U.saldo(p.estoque, p.unidade) : p.unidade), aoEscolher: (p) => setTimeout(() => { const e = incluir(p); e.focus(); e.scrollIntoView({ block: "nearest" }); }, 0) });
    C.andarComEnter(lista, busca);
    const categorias = contagem && h("select", { "aria-label": "Contar uma categoria inteira", onchange: (e) => { produtos().filter((p) => p.controla && (p.categoria || "Sem categoria") === e.target.value).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")).forEach((p) => incluir(p)); e.target.value = ""; } }, h("option", { value: "" }, "Contar uma categoria inteira"), Array.from(new Set(produtos().filter((p) => p.controla).map((p) => p.categoria || "Sem categoria"))).sort().map((c) => h("option", { value: c }, c)));
    if (compra) rodape.append(h("div", { class: "campos" }, campo("Fornecedor", fornecedor, { classe: "campo-6 campo-tudo", opcional: true }), campo("Pagamento", forma, { classe: "campo-6 campo-tudo" }), cVence, cCaixa), aviso2);
    if (tipo === "Perda") rodape.append(campo("Motivo", motivo));
    if (tipo === "Produção") rodape.append(usa);
    (comeco || []).forEach((x) => incluir(D.est.produtos.get(x.p), x.q));
    total();

    const ok = await dialogo({
      titulo: t.titulo, sub: t.dica, classe: "dialogo-movimento", foco: comeco && comeco.length ? lista.querySelector("input") : busca.entrada,
      corpo: h("div", { class: "prosa" }, busca, categorias, vazio, lista, rodape),
      acoes: [{ texto: "Voltar", valor: false }, { texto: t.botao, principal: true, ao: async () => {
        const prontas = Array.from(linhas.values()).filter((l) => l.q != null && (contagem || U.r3(l.q) !== 0));
        if (!prontas.length) throw new Error("Informe a quantidade de pelo menos um item.");
        if (prontas.some((l) => l.q < 0)) throw new Error("A quantidade não pode ser negativa.");
        const passou = prontas.find((l) => l.vence && l.vence < U.hoje());
        if (passou) throw new Error("A validade de " + passou.p.nome + " já passou. Confira a data.");
        const f = forma.ler(), pago = compra && f !== "depois" && f !== "nao", tipoForma = pago && C.formasAtivas().find((x) => x.nome === f).tipo;
        await D.movimentar({
          tipo, fornecedor: compra ? fornecedor.ler() : "", motivo: tipo === "Perda" ? motivo.ler() : "",
          linhas: prontas.map((l) => (contagem ? { p: l.p.id, contado: U.r3(l.q) } : Object.assign({ p: l.p.id, qtd: U.r3(l.q) }, compra && l.total > 0 && { custo: U.r4(l.total / l.q) }, l.vence && { vence: l.vence }))),
          conta: compra && f !== "nao" && soma() > 0 ? { valor: soma(), pago, forma: pago ? f : "", vencimento: pago ? U.hoje() : vence.ler() || U.hoje(), doCaixa: tipoForma === "Dinheiro" && doCaixa.ler() } : null,
        }, liberou);
        return true;
      } }],
    });
    if (ok) aviso(t.feito);
    return !!ok;
  }
  /* Compra mexe com custo e contagem apaga diferença: as duas são de quem administra */
  const abrir = (tipo, comeco, porque) => acao(async () => {
    const liberou = tipo === "Produção" || tipo === "Perda" || (await P.app.autorizar(TIPOS[tipo].titulo + " no estoque."));
    if (liberou) await movimento(tipo, comeco, liberou, porque);
  });

  /* ---------------- telas ---------------- */
  const filtro = { termo: "", ver: "todos", categoria: "", tipo: "" };

  async function historico(p) {
    const D = P.app.D, movs = (await D.movimentosDe(p.p)).sort((a, b) => (a.data < b.data ? 1 : -1));
    const r = await dialogo({ titulo: p.nome, sub: "Saldo: " + U.saldo(p.estoque, p.un) + (p.dias > 0 ? ". No ritmo atual, dura " + dura(p.dias) + "." : ""), classe: "dialogo-largo", foco: ".botao-icone",
      corpo: h("div", { class: "prosa" }, h("p", { class: "nota" }, "As vendas baixam o estoque sozinhas e não aparecem nesta lista."), tabelaMovimentos(movs, false)),
      acoes: [P.app.adm() && { texto: "Abrir cadastro", valor: "ficha" }, { texto: "Fechar", principal: true, valor: "" }].filter(Boolean) });
    if (r === "ficha") await P.telas.produtos.ficha(p.p);
  }
  /* ---------------- validade ---------------- */
  const quandoVence = (d) => (d < -1 ? "Venceu há " + -d + " dias" : d === -1 ? "Venceu ontem" : d === 0 ? "Vence hoje" : d === 1 ? "Vence amanhã" : "Vence em " + d + " dias");
  /* 180 dias de entradas: o bastante para achar o lote de quase tudo que uma padaria guarda */
  async function validades() { const D = P.app.D; return R.vencendo(Array.from(D.est.produtos.values()), await D.movimentos(U.somaDias(U.hoje(), -180), U.hoje()), U.hoje()); }
  function cartaoValidade(lotes, papel) {
    const foi = new Map();
    lotes.filter((l) => l.dias < 0).forEach((l) => foi.set(l.p, U.r3((foi.get(l.p) || 0) + l.qtd)));
    return ui.cartao(foi.size ? "Vencido ou perto de vencer" : "Perto de vencer", ui.tabela({ legenda: "Validade", densa: papel, limite: papel ? 0 : 12, linhas: lotes, colunas: [
      { t: "Produto", v: (l) => l.nome }, { t: "Quantidade", n: true, v: (l) => h("strong", null, U.saldo(l.qtd, l.un)) },
      { t: "Validade", v: (l) => [ui.selo(quandoVence(l.dias), l.dias < 0 ? "critico" : l.dias < 2 ? "alerta" : null), l.dias < -1 || l.dias > 1 ? h("small", null, U.dataBR(l.vence)) : null] },
      P.app.adm() && { t: "No custo", n: true, so: "medio", v: (l) => (l.valor == null ? "" : U.dinheiro(l.valor)) },
    ].filter(Boolean) }), { sub: "A conta supõe que o que chegou primeiro saiu primeiro. Confira na prateleira.", acoes: papel || !foi.size ? null : [botao("Registrar perda do vencido", { classe: "botao-pequeno", icone: "trash-2", ao: abrir("Perda", Array.from(foi, (e) => ({ p: e[0], q: e[1] })), "Vencido") })] });
  }
  const dura = (d) => (d <= 0 ? "acabou" : d < 1 ? "menos de 1 dia" : d > 99 ? "mais de 99 dias" : U.plural(Math.floor(d), "dia", "dias"));

  function tabelaMovimentos(lista, comNome) {
    return ui.tabela({ legenda: "Movimentos de estoque", linhas: lista, limite: 60, vazio: "Nenhum movimento ainda.", colunas: [
      { t: comNome ? "Produto" : "Quando", v: (m) => (comNome ? [m.nome, h("small", null, U.dataHora(m.data))] : U.dataHora(m.data)) },
      { t: "Movimento", v: (m) => [m.tipo === "Consumo" ? "Usado na produção" : m.tipo, h("small", null, [m.tipo !== "Consumo" && m.motivo, m.fornecedor, m.operador, m.vence && "vence em " + U.dataBR(m.vence)].filter(Boolean).join(", "))] },
      { t: "Quantidade", n: true, v: (m) => h("span", { class: m.qtd < 0 ? "negativo" : null }, (m.qtd > 0 ? "+" : "") + U.saldo(m.qtd, m.un)) },
      { t: "Saldo", n: true, so: "medio", v: (m) => (m.saldo == null ? "" : U.saldo(m.saldo, m.un)) },
      P.app.adm() && { t: "Valor", n: true, so: "medio", v: (m) => (m.custo == null ? "" : U.dinheiro(m.qtd * m.custo)) },
    ].filter(Boolean) });
  }

  function montar(el, partes) {
    const A = P.app, D = A.D, aba = partes[0] === "historico" ? "historico" : "posicao", corpo = h("div", { class: "prosa-larga" });
    let vivo = true, vez = 0, posicao = [];
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Estoque"), h("div", { class: "topo-acoes" }, Object.keys(TIPOS).map((k) => botao(k === "Compra" ? "Entrada" : k, { icone: TIPOS[k].icone, ao: abrir(k) })))),
      ui.abas([{ v: "posicao", t: "Posição" }, { v: "historico", t: "Histórico" }], aba, (v) => A.ir("estoque/" + v), "Estoque"), corpo));

    /* posição */
    const numeros = h("div", { class: "prosa-larga" }), lugar = h("section", { class: "cartao" });
    const busca = h("input", { type: "search", placeholder: "Buscar no estoque", "aria-label": "Buscar no estoque", value: filtro.termo, autocomplete: "off", oninput: () => { filtro.termo = busca.value; listar(); } });
    const ver = ui.escolha([{ v: "todos", t: "Tudo" }, { v: "repor", t: "Para repor" }, { v: "Insumo", t: "Insumos" }, { v: "Revenda", t: "Revenda" }, { v: "Produção própria", t: "Produção própria" }], filtro.ver, { "aria-label": "Mostrar", onchange: () => { filtro.ver = ver.value; listar(); } });
    function listar() {
      const ordem = { negativo: 0, zerado: 1, baixo: 2, ok: 3 };
      let lista = posicao.filter((p) => filtro.ver === "todos" || (filtro.ver === "repor" ? p.situacao !== "ok" : p.tipo === filtro.ver));
      if (filtro.termo.trim()) { const achou = new Set(C.procurar(lista.map((p) => ({ id: p.p, nome: p.nome, codigo: p.codigo, categoria: p.categoria, descricao: "", barras: "" })), filtro.termo).map((x) => x.id)); lista = lista.filter((p) => achou.has(p.p)); }
      lista = lista.slice().sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || a.nome.localeCompare(b.nome, "pt-BR"));
      trocar(lugar, h("div", { class: "tabela-solta" }, ui.tabela({
        legenda: "Posição do estoque", linhas: lista, limite: 150, aoClicar: (p) => historico(p).catch(ui.erro), vazio: posicao.length ? "Nada com esse filtro." : "Nenhum produto com controle de estoque. Ligue o controle na ficha do produto.",
        colunas: [
          { t: "Produto", v: (p) => [p.nome, h("small", null, p.minimo > 0 ? "mínimo " + U.saldo(p.minimo, p.un) : p.categoria)] },
          { t: "Saldo", n: true, v: (p) => h("strong", null, U.saldo(p.estoque, p.un)) },
          { t: "Situação", v: (p) => seloSituacao(p.situacao) },
          { t: "Sai por dia", n: true, so: "medio", v: (p) => (p.media > 0 ? U.saldo(U.r2(p.media), p.un) : "") },
          { t: "Dura", n: true, so: "medio", v: (p) => (p.dias == null ? "" : dura(p.dias)) },
          A.adm() && { t: "Valor no custo", n: true, so: "grande", v: (p) => (p.valor == null ? "sem custo" : U.dinheiro(p.valor)) },
        ].filter(Boolean),
      })));
    }
    async function desenhar() {
      const eu = ++vez;
      if (aba === "historico") {
        const movs = await D.ultimosMovimentos(300);
        if (vivo && eu === vez) trocar(corpo, h("section", { class: "cartao" }, h("div", { class: "tabela-solta" }, tabelaMovimentos(movs, true))));
        return;
      }
      const [vendas, movs, lotes] = await Promise.all([D.vendas(U.somaDias(U.hoje(), -28), U.somaDias(U.hoje(), -1)), D.movimentos(U.somaDias(U.hoje(), -28), U.somaDias(U.hoje(), -1)), validades()]);
      if (!vivo || eu !== vez) return;
      posicao = R.posicaoEstoque(Array.from(D.est.produtos.values()), vendas, movs);
      const conta = (s) => posicao.filter((p) => p.situacao === s).length, repor = posicao.filter((p) => p.situacao !== "ok"), comprar = repor.filter((p) => p.comprar > 0);
      trocar(numeros, h("div", { class: "numeros" },
        ui.numeroGrande("Para repor", U.num(repor.length), repor.length ? [conta("zerado") + conta("negativo") ? U.plural(conta("zerado") + conta("negativo"), "sem saldo", "sem saldo") : "", conta("baixo") ? U.num(conta("baixo")) + " no mínimo" : ""].filter(Boolean).join(", ") : "tudo acima do mínimo", { classe: repor.length ? "" : "numero-bom" }),
        A.adm() && ui.numeroGrande("Estoque no custo", U.dinheiro(U.soma(posicao, (p) => p.valor)), U.plural(posicao.length, "item controlado", "itens controlados")),
        A.adm() && ui.numeroGrande("Se vender tudo", U.dinheiro(U.soma(posicao, (p) => p.venda)), "sem contar insumos")),
      lotes.length > 0 && cartaoValidade(lotes),
      comprar.length > 0 && ui.cartao("Lista de compras", h("ul", { class: "lista-compras" }, comprar.map((p) => h("li", null, h("span", null, p.nome), h("strong", null, U.saldo(p.comprar, p.un))))), { sub: "Para voltar ao mínimo com uma semana de folga, no ritmo dos últimos 28 dias.", acoes: [botao("Copiar", { classe: "botao-pequeno", icone: "copy", ao: acao(async () => { if (await ui.copiar(comprar.map((p) => p.nome + ": " + U.saldo(p.comprar, p.un)).join("\n"))) aviso("Lista copiada."); }) }), botao("Já chegou", { classe: "botao-pequeno", icone: "truck", ao: abrir("Compra", comprar.map((p) => ({ p: p.p, q: p.comprar }))) })] }));
      listar();
      if (!lugar.isConnected) trocar(corpo, numeros, h("div", { class: "filtros" }, h("div", { class: "busca" }, icone("search"), busca), ver), lugar);
    }
    desenhar().catch(ui.erro);
    return { atualizar: () => desenhar().catch(ui.erro), sair: () => { vivo = false; } };
  }

  P.telas.estoque = { montar, movimento, dura, seloSituacao, validades, cartaoValidade };
})((globalThis.Padaria = globalThis.Padaria || {}));
