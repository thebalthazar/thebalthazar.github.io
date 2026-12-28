/* Padaria: cadastro de produtos, preços e margens. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, aviso, acao, dialogo, campo } = ui;
  const nada = (p) => p.preco == null || !(p.preco > 0);

  /* Margem com o recado de cor quando fica abaixo do mínimo */
  function seloMargem(p, geral) {
    if (p.tipo === "Insumo") return h("span", { class: "fraco" }, "não vende");
    const m = R.margem(p.preco, p.custo);
    if (nada(p)) return ui.selo("Sem preço", "critico");
    if (m == null) return ui.selo("Sem custo", "alerta");
    const min = R.minimoDe({ min: p.margemMinima }, geral);
    return m < min - 1e-9 ? ui.selo(U.pct(m), m < 0 ? "critico" : "alerta", "triangle-alert") : U.pct(m);
  }
  function seloEstoque(p) {
    const s = R.situacaoEstoque(p), q = U.saldo(p.estoque, p.unidade);
    return s === "livre" ? h("span", { class: "fraco" }, "não controla") : s === "negativo" || s === "zerado" ? ui.selo(q, "critico") : s === "baixo" ? ui.selo(q, "alerta") : q;
  }

  /* ---------------- ficha ---------------- */
  async function ficha(id, inicial) {
    const A = P.app, D = A.D, p = id ? D.est.produtos.get(id) : null, geral = D.est.config.margemMinima;
    if (id && !p) { aviso("Esse produto não existe mais.", { tipo: "alerta" }); return null; }
    const v = Object.assign(R.produtoVazio(""), { tipo: "Produção própria", codigo: "" }, inicial, p);
    const todos = Array.from(D.est.produtos.values());
    const nome = ui.texto({ value: v.nome, maxlength: 80, autocapitalize: "sentences" }), codigo = ui.texto({ value: v.codigo, placeholder: p ? "" : D.proximoCodigo(), maxlength: 20 }), barras = ui.texto({ value: v.barras, inputmode: "numeric", maxlength: 20 });
    const descricao = h("textarea", { maxlength: 300, rows: 2 }, v.descricao);
    const categoria = ui.sugestoes({ value: v.categoria, placeholder: "Pães, Salgados, Bebidas..." }, todos.map((x) => x.categoria).sort());
    const tipo = ui.segmentos(R.TIPOS, v.tipo, () => mudar(), "Tipo do produto");
    const unidade = ui.escolha(R.UNIDADES.concat(R.UNIDADES.indexOf(v.unidade) < 0 ? v.unidade : []).map((u) => ({ v: u, t: { un: "un (unidade)", dz: "dz (dúzia)", pct: "pct (pacote)", cx: "cx (caixa)" }[u] || u })), v.unidade, { onchange: () => mudar() });
    const preco = ui.dinheiro({ valor: v.preco || null, aoMudar: () => mudar() }), custo = ui.numero({ prefixo: "R$", casas: 2, casasMax: 4, valor: v.custo, aoMudar: () => mudar() }), minima = ui.numero({ casas: 0, casasMax: 1, sufixo: "%", valor: v.margemMinima, dica: U.num(geral, geral % 1 ? 1 : 0), aoMudar: () => mudar() });
    const controla = ui.chave("Controlar o estoque", v.controla, { ajuda: "Desligue para o que é feito na hora, como café e misto.", aoMudar: () => mudar() });
    const saldo = ui.numero({ casas: 0, casasMax: 3, valor: p && p.controla ? p.estoque : null, aoMudar: () => { mexeuSaldo = true; } }), minimo = ui.numero({ casas: 0, casasMax: 3, valor: v.minimo || null });
    const perguntar = ui.chave("Perguntar a quantidade na venda", v.perguntar, { ajuda: "Ao tocar no produto aparecem os botões de quantidade e a opção por valor, como em “R$ 5 de pão”. Bom para o que sai de vários em vários." });
    const ativo = ui.chave("À venda", v.ativo, { ajuda: "Desligado, some da tela de venda e continua nos relatórios." });
    let mexeuSaldo = false;
    const cNome = campo("Nome", nome, { classe: "campo-8 campo-tudo" }), cCodigo = campo("Código", codigo, { classe: "campo-4" }), cBarras = campo("Código de barras", barras, { classe: "campo-6 campo-tudo", opcional: true });
    const cPreco = campo("Preço de venda", preco, { classe: "campo-4" }), cCusto = campo("Custo", custo, { classe: "campo-4" }), cMinima = campo("Margem mínima", minima, { classe: "campo-4 campo-tudo", ajuda: "Vazio usa a da padaria." });
    const conta = h("div", { class: "recado", "aria-live": "polite" }), blocoVenda = h("div", null, conta), linhaEstoque = h("div", { class: "campos" });
    const cSaldo = campo(p && p.controla ? "Estoque agora" : "Estoque inicial", saldo, { classe: "campo-6", ajuda: p && p.controla ? "Mudar aqui vale como contagem." : "" }), cMinimo = campo("Avisar quando chegar a", minimo, { classe: "campo-6" });
    linhaEstoque.append(cSaldo, cMinimo);

    function mudar() {
      const insumo = tipo.ler() === "Insumo", un = unidade.ler(), pr = preco.ler(), cu = custo.ler(), min = minima.ler() == null ? geral : minima.ler();
      cPreco.hidden = cMinima.hidden = blocoVenda.hidden = ativo.hidden = insumo;
      cPreco.querySelector("label").textContent = "Preço de venda por " + un;
      cCusto.querySelector("label").textContent = "Custo por " + un;
      linhaEstoque.hidden = !controla.ler();
      perguntar.hidden = insumo || U.fracionada(un); // o que é vendido por peso já pergunta sempre
      if (insumo) return;
      const m = R.margem(pr, cu), sugerido = cu > 0 ? R.precoParaMargem(cu, min) : null;
      conta.className = "recado" + (m == null ? "" : m < min ? " recado-alerta" : " recado-bom");
      trocar(conta, icone(m == null ? "percent" : m < min ? "triangle-alert" : "circle-check"), h("div", null, m == null ? (cu == null ? "Informe o custo para o sistema calcular a margem e proteger os descontos." : "Informe o preço para ver a margem.") : [h("strong", null, "Margem de " + U.pct(m)), ": de cada " + un + " vendida sobram " + U.dinheiro(pr - cu) + ". "],
        sugerido != null && (m == null || m < min) && h("div", null, "Para ganhar " + U.num(min, min % 1 ? 1 : 0) + "%, venda por " + U.dinheiro(sugerido) + ". ", h("button", { type: "button", class: "elo", onclick: () => preco.por(sugerido) }, "Usar esse preço"))));
    }
    mudar();

    const r = await dialogo({
      titulo: p ? p.nome : "Novo produto", sub: p ? "Código " + p.codigo : "", classe: "dialogo-ficha", foco: p ? preco.entrada : nome,
      corpo: h("div", { class: "campos" }, cNome, cCodigo, campo("Descrição", descricao, { opcional: true }), campo("Tipo", tipo, { ajuda: "Insumo é ingrediente: entra no estoque e não aparece na venda." }), campo("Categoria", categoria, { classe: "campo-6" }), campo("Unidade", unidade, { classe: "campo-6" }),
        cPreco, cCusto, cMinima, blocoVenda, cBarras, h("div", { class: "campo" }, controla), linhaEstoque, h("div", { class: "campo" }, perguntar, ativo), p && h("div", { class: "campo" }, C.historicoDe(p.id, "Histórico de preço e de cadastro"))),
      acoes: [p && { texto: "Excluir", icone: "trash-2", valor: "excluir" }, { texto: "Salvar", principal: true, ao: async () => {
        const insumo = tipo.ler() === "Insumo", cod = codigo.ler() || (p ? p.codigo : D.proximoCodigo());
        [cNome, cCodigo, cPreco, cCusto].forEach((c) => c.dizer(""));
        const falha = (c, e, t) => { c.dizer(t, "erro"); (e.entrada || e).focus(); throw new Error(t); };
        if (!nome.ler()) falha(cNome, nome, "Dê um nome ao produto.");
        const outro = todos.find((x) => x.id !== id && x.codigo === cod);
        if (outro) falha(cCodigo, codigo, "O código " + cod + " já é de " + outro.nome + ".");
        const mesmo = barras.ler() && todos.find((x) => x.id !== id && x.barras === barras.ler());
        if (mesmo) falha(cBarras, barras, "Esse código de barras já é de " + mesmo.nome + ".");
        if (!insumo && preco.ler() < 0) falha(cPreco, preco, "O preço não pode ser negativo.");
        if (custo.ler() < 0) falha(cCusto, custo, "O custo não pode ser negativo.");
        if (minima.ler() >= 100) falha(cMinima, minima, "A margem precisa ser menor que 100%.");
        await D.salvarProduto(id, {
          nome: nome.ler(), codigo: cod, descricao: descricao.value.trim(), barras: barras.ler(), categoria: categoria.ler(), tipo: tipo.ler(), unidade: unidade.ler(), preco: insumo ? (p ? p.preco : 0) : U.r2(preco.ler() || 0),
          custo: custo.ler() == null ? null : U.r4(custo.ler()), margemMinima: minima.ler(), controla: controla.ler(), minimo: U.r3(minimo.ler() || 0), perguntar: perguntar.ler(), ativo: ativo.ler(),
        }, !controla.ler() ? null : p && p.controla ? (mexeuSaldo ? saldo.ler() : null) : saldo.ler() || 0); // apagar o campo não zera o saldo
        return "ok";
      } }].filter(Boolean),
    });
    /* preço novo pede etiqueta nova no balcão */
    const agora = p && D.est.produtos.get(p.id);
    if (r === "ok" && agora && agora.preco !== v.preco && agora.ativo && agora.tipo !== "Insumo" && agora.preco > 0) aviso("“" + agora.nome + "” agora custa " + U.dinheiro(agora.preco) + ".", { acao: { texto: "Fazer etiqueta", ao: () => P.etiquetas.abrir([p.id]).catch(ui.erro) } });
    else if (r === "ok") aviso(p ? "Produto salvo." : "“" + nome.ler() + "” cadastrado.", p ? null : { acao: { texto: "Cadastrar outro", ao: () => ficha(null, { tipo: tipo.ler(), categoria: categoria.ler(), unidade: unidade.ler() }) } });
    if (r === "excluir") await excluir(p);
    return r;
  }
  async function excluir(p) {
    const D = P.app.D;
    const r = await dialogo({ titulo: "Excluir “" + p.nome + "”?", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, h("p", null, "As vendas já feitas continuam nos relatórios. O cadastro e o saldo de estoque somem."), p.ativo && p.tipo !== "Insumo" && h("p", null, "Se ele só saiu do cardápio por um tempo, tire de venda em vez de excluir.")),
      acoes: [{ texto: "Voltar", valor: "" }, p.ativo && p.tipo !== "Insumo" && { texto: "Tirar de venda", valor: "tirar" }, { texto: "Excluir", tipo: "perigo", principal: true, valor: "excluir" }].filter(Boolean) });
    if (r === "tirar") { await D.salvarProduto(p.id, { ativo: false }); aviso("“" + p.nome + "” saiu da tela de venda."); }
    if (r === "excluir") { await D.excluirProduto(p.id); aviso("“" + p.nome + "” excluído."); }
  }

  /* ---------------- lista ---------------- */
  const filtro = { termo: "", categoria: "", ver: "todos" };
  function montar(el, partes) {
    const A = P.app, D = A.D, lugar = h("div"), numeros = h("div");
    const busca = h("input", { type: "search", placeholder: "Nome, código ou categoria", "aria-label": "Buscar produto", value: filtro.termo, autocomplete: "off", oninput: () => { filtro.termo = busca.value; listar(); } });
    const categorias = h("select", { "aria-label": "Categoria", onchange: () => { filtro.categoria = categorias.value; listar(); } });
    const ver = ui.escolha([{ v: "todos", t: "Todos" }, { v: "venda", t: "À venda" }, { v: "insumos", t: "Insumos" }, { v: "margem", t: "Margem abaixo do mínimo" }, { v: "custo", t: "Sem custo ou sem preço" }, { v: "fora", t: "Fora de venda" }], filtro.ver, { "aria-label": "Mostrar", onchange: () => { filtro.ver = ver.value; listar(); } });
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Produtos"), h("div", { class: "topo-acoes" }, botao("Exportar", { icone: "download", ao: exportar }), botao("Etiquetas", { icone: "tags", ao: acao(() => P.etiquetas.abrir()) }), botao("Novo produto", { tipo: "principal", icone: "plus", ao: acao(() => ficha(null)) }))),
      numeros, h("div", { class: "filtros" }, h("div", { class: "busca" }, icone("search"), busca), categorias, ver), h("section", { class: "cartao" }, lugar)));

    const geral = () => D.est.config.margemMinima;
    const baixa = (p) => { const m = R.margem(p.preco, p.custo); return p.ativo && p.tipo !== "Insumo" && m != null && m < R.minimoDe({ min: p.margemMinima }, geral()) - 1e-9; };
    const incompleto = (p) => p.ativo && (p.custo == null || (p.tipo !== "Insumo" && nada(p)));
    const PENEIRA = { todos: () => true, venda: (p) => p.ativo && p.tipo !== "Insumo", insumos: (p) => p.tipo === "Insumo", margem: baixa, custo: incompleto, fora: (p) => !p.ativo };
    function listar() {
      const todos = Array.from(D.est.produtos.values());
      let lista = todos.filter((p) => PENEIRA[filtro.ver](p) && (!filtro.categoria || p.categoria === filtro.categoria));
      lista = filtro.termo.trim() ? C.procurar(lista, filtro.termo) : lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      trocar(lugar, h("div", { class: "tabela-solta" }, ui.tabela({
        legenda: "Produtos", linhas: lista, limite: 150, aoClicar: (p) => ficha(p.id).catch(ui.erro), classe: (p) => !p.ativo && "linha-apagada",
        vazio: todos.length ? "Nenhum produto com esse filtro." : "Cadastre o primeiro produto aqui, ou preencha a aba Produtos da planilha: tanto faz por onde começar.",
        colunas: [
          { t: "Produto", v: (p) => [p.nome, h("small", null, [p.codigo, p.categoria, !p.ativo && "fora de venda"].filter(Boolean).join(" · "))] },
          { t: "Custo", n: true, so: "medio", v: (p) => (p.custo == null ? "" : U.custoTxt(p.custo)) },
          { t: "Preço", n: true, v: (p) => (p.tipo === "Insumo" ? "" : [U.dinheiro(p.preco), h("small", null, "por " + p.unidade)]) },
          { t: "Margem", n: true, v: (p) => seloMargem(p, geral()) },
          { t: "Estoque", n: true, so: "medio", v: seloEstoque },
        ],
      })));
    }
    function topo() {
      const todos = Array.from(D.est.produtos.values()), nomes = Array.from(new Set(todos.map((p) => p.categoria).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"));
      if (nomes.indexOf(filtro.categoria) < 0) filtro.categoria = "";
      trocar(categorias, h("option", { value: "" }, "Todas as categorias"), nomes.map((n) => h("option", { value: n, selected: n === filtro.categoria }, n)));
      const abaixo = todos.filter(baixa).length, falta = todos.filter(incompleto).length;
      const recado = (n, texto, qual) => n > 0 && h("p", { class: "recado recado-alerta" }, icone("triangle-alert"), h("span", null, texto, " ", h("button", { type: "button", class: "elo", onclick: () => { filtro.ver = ver.value = qual; listar(); } }, "Ver quais")));
      trocar(numeros, h("div", { class: "prosa" }, recado(abaixo, (abaixo === 1 ? "1 produto vende" : U.num(abaixo) + " produtos vendem") + " com margem abaixo do mínimo.", "margem"), recado(falta, (falta === 1 ? "1 produto está" : U.num(falta) + " produtos estão") + " sem custo ou sem preço.", "custo")));
      numeros.hidden = !abaixo && !falta;
    }
    function exportar() {
      const lista = Array.from(D.est.produtos.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      ui.baixar("produtos-" + U.hoje() + ".csv", U.csv([["Código", "Nome", "Descrição", "Categoria", "Tipo", "Unidade", "Preço", "Custo", "Margem %", "Margem mínima %", "Estoque", "Estoque mínimo", "Código de barras", "Pergunta a quantidade", "À venda"]].concat(lista.map((p) => { const m = R.margem(p.preco, p.custo); return [p.codigo, p.nome, p.descricao, p.categoria, p.tipo, p.unidade, p.preco, p.custo, m == null ? null : U.r2(m), p.margemMinima, p.controla ? p.estoque : null, p.minimo, p.barras, p.perguntar ? "Sim" : "Não", p.ativo ? "Sim" : "Não"]; }))), "text/csv;charset=utf-8");
    }
    topo(); listar();
    if (partes[0]) { A.trocarRota("produtos"); ficha(partes[0] === "novo" ? null : partes[0]).catch(ui.erro); }
    return { atualizar: () => { topo(); listar(); } };
  }

  P.telas.produtos = { montar, ficha, seloMargem };
})((globalThis.Padaria = globalThis.Padaria || {}));
