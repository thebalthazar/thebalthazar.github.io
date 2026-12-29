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

  /* ---------------- promoção ---------------- */

  /* Vale hoje, ou começa outro dia: é o que ainda não acabou */
  const temPromocao = (p) => p.promoPreco > 0 && p.promoPreco < p.preco && !(p.promoAte && p.promoAte < U.hoje());
  const quando = (p) => (p.promoDe > U.hoje() ? "de " + U.dataCurta(p.promoDe) + (p.promoAte ? " a " + U.dataCurta(p.promoAte) : " em diante") : p.promoAte ? "até " + U.dataCurta(p.promoAte) : "sem data para acabar");
  /* Quanto cai, e se ainda sobra a margem mínima */
  function contaPromocao(cheio, preco, custo, min) {
    const m = R.margem(preco, custo), abaixo = m != null && m < min - 1e-9;
    return { abaixo, texto: U.num((1 - preco / cheio) * 100, 0) + "% mais barato" + (m == null ? "" : m < 0 ? ", com prejuízo de " + U.dinheiro(custo - preco) + " em cada um" : ", margem de " + U.pct(m) + (abaixo ? ", abaixo do mínimo de " + U.pct(min, 0) : "")) };
  }
  /* Vários produtos de uma vez. Devolve os ids que ficaram em promoção */
  async function promover(ids) {
    const D = P.app.D, geral = D.est.config.margemMinima, linhas = [];
    const lista = h("ul", { class: "lista-linhas promover" }), vazio = h("p", { class: "fraco" }, "Procure os produtos que entram na promoção.");
    const de = ui.data("", { "aria-label": "Começa em" }), ate = ui.data("", { "aria-label": "Vai até" }), pct = ui.numero({ casas: 0, casasMax: 1, sufixo: "%", rotulo: "Desconto em %" });
    const cDe = campo("Começa em", de, { classe: "campo-6", opcional: true }), cAte = campo("Vai até", ate, { classe: "campo-6", opcional: true });
    function incluir(p) {
      if (linhas.some((l) => l.p.id === p.id)) return;
      const nota = h("small"), preco = ui.dinheiro({ valor: temPromocao(p) ? p.promoPreco : null, rotulo: "Preço de " + p.nome + " na promoção", dica: U.valor(p.preco), aoMudar: () => contar() });
      const contar = () => { const v = preco.ler(), c = v > 0 && v < p.preco ? contaPromocao(p.preco, v, p.custo, R.minimoDe({ min: p.margemMinima }, geral)) : null; nota.className = c && c.abaixo ? "alerta" : v != null && !c ? "negativo" : ""; nota.textContent = c ? c.texto : v == null ? "Hoje " + U.dinheiro(p.preco) + " por " + p.unidade : "Precisa ser menor que " + U.dinheiro(p.preco); };
      const l = { p, preco, li: h("li", null, h("div", null, h("strong", null, p.nome), nota), preco, ui.botaoIcone("x", "Tirar " + p.nome + " da lista", () => { linhas.splice(linhas.indexOf(l), 1); l.li.remove(); vazio.hidden = linhas.length > 0; })) };
      preco.entrada.dataset.produto = p.id;
      contar();
      linhas.push(l); lista.append(l.li); vazio.hidden = true;
      return l;
    }
    const venda = () => Array.from(D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo" && p.preco > 0);
    venda().filter((p) => (ids || []).includes(p.id)).forEach(incluir);
    vazio.hidden = linhas.length > 0;
    const busca = C.buscaProduto({ produtos: () => venda().filter((p) => !linhas.some((l) => l.p.id === p.id)), rotulo: "Pôr um produto na promoção", nota: (p) => U.dinheiro(p.preco), aoEscolher: (p) => { const l = incluir(p); if (l) l.preco.entrada.focus(); } });
    C.andarComEnter(lista, busca);
    /* arredonda para cinco centavos, que é como preço de balcão costuma ser */
    const aplicar = () => { const v = pct.ler(); if (!(v > 0 && v < 100)) { aviso("Digite um desconto entre 1% e 99%.", { tipo: "alerta" }); return; } linhas.forEach((l) => l.preco.por(Math.max(0.01, U.r2(Math.round((l.p.preco * (1 - v / 100)) / 0.05) * 0.05) || U.r2(l.p.preco * (1 - v / 100))))); };
    const ok = await dialogo({ titulo: "Promoção", sub: "O preço volta ao normal sozinho no dia seguinte ao fim", classe: "dialogo-largo", foco: ui.toque() ? null : busca.entrada,
      corpo: h("div", { class: "prosa" }, busca, h("div", { class: "filtros" }, h("span", null, "Desconto igual para todos"), h("span", { class: "curto" }, pct), botao("Aplicar", { classe: "botao-pequeno", ao: aplicar })), vazio, lista, h("div", { class: "campos" }, cDe, cAte)),
      acoes: [{ texto: "Voltar", valor: null }, { texto: "Salvar promoção", principal: true, ao: async () => {
        [cDe, cAte].forEach((c) => c.dizer(""));
        if (!linhas.length) { busca.entrada.focus(); throw new Error("Escolha ao menos um produto."); }
        const ruim = linhas.find((l) => !(l.preco.ler() > 0 && U.r2(l.preco.ler()) < l.p.preco));
        if (ruim) { ruim.preco.entrada.focus(); throw new Error("O preço de " + ruim.p.nome + " na promoção precisa ser menor que " + U.dinheiro(ruim.p.preco) + "."); }
        if (ate.ler() && ate.ler() < (de.ler() || U.hoje())) { cAte.dizer(de.ler() ? "O fim vem antes do começo." : "Essa data já passou.", "erro"); ate.focus(); throw new Error("Confira as datas."); }
        for (const l of linhas) await D.salvarProduto(l.p.id, { promoPreco: U.r2(l.preco.ler()), promoDe: de.ler(), promoAte: ate.ler() });
        return linhas.map((l) => l.p.id);
      } }] });
    if (ok) aviso(ok.length === 1 ? "Promoção salva." : ok.length + " produtos em promoção.", { acao: { texto: "Fazer plaquinha", ao: () => P.etiquetas.abrir(ok, "promocao") } });
    return ok || null;
  }

  /* ---------------- ficha técnica ---------------- */

  /* O que o produto leva. Recebe e devolve o texto que fica no cadastro; vazio quando não há ficha */
  async function fichaTecnica(texto, dono) {
    const D = P.app.D, r = R.COMUM.lerReceita(texto) || { rende: null, itens: [] }, linhas = [];
    const rende = ui.numero({ casas: 0, casasMax: 3, valor: r.rende, sufixo: dono.unidade, rotulo: "Quanto rende", aoMudar: () => contar() }), cRende = campo("A receita rende", rende, { classe: "campo-6 campo-tudo", ajuda: "Quanto sai de uma massa ou fornada inteira." });
    const lista = h("ul", { class: "lista-linhas promover" }), conta = h("div", { class: "recado", "aria-live": "polite" });
    const ler = () => ({ rende: rende.ler(), itens: linhas.map((l) => ({ p: l.p, nome: l.nome, un: l.un, qtd: l.qtd.ler() })) });
    function contar() {
      const c = R.custoDaReceita(R.COMUM.textoReceita(ler()), D.est.produtos);
      linhas.forEach((l) => { const x = D.est.produtos.get(l.p), q = l.qtd.ler(); l.nota.textContent = !x ? "Saiu do cadastro" : x.custo == null ? "Sem custo no cadastro" : q > 0 ? U.dinheiro(x.custo * q) : U.custoTxt(x.custo) + " por " + x.unidade; l.nota.className = x && x.custo != null ? "" : "alerta"; });
      conta.className = "recado" + (c && !c.faltam.length ? " recado-bom" : "");
      trocar(conta, icone("chef-hat"), h("div", null, !c ? "Diga quanto rende e o que leva para ver o custo." : [h("strong", null, U.custoTxt(c.custo) + " por " + dono.unidade), " só de ingredientes. ", c.faltam.length ? "Falta o custo de " + U.juntar(c.faltam) + ", então a conta sai menor que a real." : ""]));
    }
    function incluir(i, foco) {
      if (linhas.some((l) => l.p === i.p)) return;
      const nota = h("small"), qtd = ui.numero({ casas: 0, casasMax: 4, peso: /^(kg|l)$/i.test(i.un), sufixo: i.un, valor: i.qtd || null, rotulo: "Quantidade de " + i.nome, aoMudar: () => contar() });
      const l = { p: i.p, nome: i.nome, un: i.un, qtd, nota };
      l.li = h("li", null, h("div", null, h("strong", null, i.nome), nota), qtd, ui.botaoIcone("x", "Tirar " + i.nome, () => { linhas.splice(linhas.indexOf(l), 1); l.li.remove(); contar(); }));
      qtd.entrada.dataset.produto = i.p;
      linhas.push(l); lista.append(l.li); contar();
      if (foco) qtd.entrada.focus();
    }
    const busca = C.buscaProduto({ produtos: () => Array.from(D.est.produtos.values()).filter((p) => p.id !== dono.id && !linhas.some((l) => l.p === p.id)).sort((a, b) => (b.tipo === "Insumo") - (a.tipo === "Insumo")), rotulo: "Pôr um ingrediente", dica: "Procure o ingrediente: farinha, leite...", nota: (p) => p.unidade, aoEscolher: (p) => incluir({ p: p.id, nome: p.nome, un: p.unidade }, true) });
    C.andarComEnter(lista, busca);
    r.itens.forEach((i) => { const p = D.est.produtos.get(i.p); incluir(p ? { p: p.id, nome: p.nome, un: p.unidade, qtd: i.qtd } : i); });
    contar();
    return dialogo({ titulo: "Ficha técnica", sub: dono.nome, classe: "dialogo-largo", foco: rende.entrada,
      corpo: h("div", { class: "prosa" }, h("div", { class: "campos" }, cRende), h("div", { class: "campo" }, h("p", { class: "rotulo" }, "O que leva"), busca), lista, conta, h("p", { class: "nota" }, "Ao lançar a produção, os ingredientes saem do estoque sozinhos. O que não controla estoque, como o misto quente, gasta os ingredientes na venda.")),
      acoes: [texto && { texto: "Tirar a ficha", icone: "trash-2", valor: "" }, { texto: "Pronto", principal: true, ao: () => {
        if (!linhas.length) return "";
        if (!(rende.ler() > 0)) { cRende.dizer("Diga quanto a receita rende.", "erro"); rende.entrada.focus(); throw new Error("Diga quanto a receita rende."); }
        const vazia = linhas.find((l) => !(l.qtd.ler() > 0));
        if (vazia) { vazia.qtd.entrada.focus(); throw new Error("Diga quanto vai de " + vazia.nome + "."); }
        return R.COMUM.textoReceita(ler());
      } }].filter(Boolean) });
  }

  /* ---------------- ficha ---------------- */
  async function ficha(id, inicial) {
    const A = P.app, D = A.D, p = id ? D.est.produtos.get(id) : null, geral = D.est.config.margemMinima;
    if (id && !p) { aviso("Esse produto não existe mais.", { tipo: "alerta" }); return null; }
    const v = Object.assign(R.produtoVazio(""), { tipo: "Produção própria", codigo: "" }, inicial, p);
    const todos = Array.from(D.est.produtos.values());
    const nome = ui.texto({ value: v.nome, maxlength: 80, autocapitalize: "sentences" }), codigo = ui.texto({ value: v.codigo, placeholder: p ? "" : D.proximoCodigo(), maxlength: 20 }), barras = ui.texto({ value: v.barras, inputmode: "numeric", maxlength: 20, "data-leitor": "" });
    /* o Enter do leitor não pode salvar o cadastro pela metade, e o código vem para cá mesmo com o cursor em outro campo */
    barras.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
    barras.addEventListener("leitor", (e) => { barras.value = e.detail; barras.dispatchEvent(new Event("input", { bubbles: true })); aviso("Código de barras anotado: " + e.detail + "."); });
    const descricao = h("textarea", { maxlength: 300, rows: 2 }, v.descricao);
    const categoria = ui.sugestoes({ value: v.categoria, placeholder: "Pães, Salgados, Bebidas..." }, todos.map((x) => x.categoria).sort());
    const tipo = ui.segmentos(R.TIPOS, v.tipo, () => mudar(), "Tipo do produto");
    const unidade = ui.escolha(R.UNIDADES.concat(R.UNIDADES.indexOf(v.unidade) < 0 ? v.unidade : []).map((u) => ({ v: u, t: { un: "un (unidade)", dz: "dz (dúzia)", pct: "pct (pacote)", cx: "cx (caixa)" }[u] || u })), v.unidade, { onchange: () => mudar() });
    const preco = ui.dinheiro({ valor: v.preco || null, aoMudar: () => mudar() }), custo = ui.numero({ prefixo: "R$", casas: 2, casasMax: 4, valor: v.custo, aoMudar: () => mudar() }), minima = ui.numero({ casas: 0, casasMax: 1, sufixo: "%", valor: v.margemMinima, dica: U.num(geral, geral % 1 ? 1 : 0), aoMudar: () => mudar() });
    const controla = ui.chave("Controlar o estoque", v.controla, { ajuda: "Desligue para o que é feito na hora, como café e misto.", aoMudar: () => mudar() });
    const saldo = ui.numero({ casas: 0, casasMax: 3, valor: p && p.controla ? p.estoque : null, aoMudar: () => { mexeuSaldo = true; } }), minimo = ui.numero({ casas: 0, casasMax: 3, valor: v.minimo || null });
    const perguntar = ui.chave("Perguntar a quantidade na venda", v.perguntar, { ajuda: "Ao tocar no produto aparecem os botões de quantidade e a opção por valor, como em “R$ 5 de pão”. Bom para o que sai de vários em vários." });
    const ativo = ui.chave("À venda", v.ativo, { ajuda: "Desligado, some da tela de venda e continua nos relatórios." });
    let mexeuSaldo = false, receita = v.receita || "";
    /* promoção, validade e ficha técnica */
    const vale = temPromocao(v), promo = ui.chave("Em promoção", vale, { ajuda: "Outro preço por um tempo. No dia seguinte ao fim, volta ao normal sozinho.", aoMudar: (liga) => { mudar(); if (liga && !promoPreco.ler()) promoPreco.entrada.focus(); } });
    const promoPreco = ui.dinheiro({ valor: v.promoPreco || null, aoMudar: () => mudar() }), promoDe = ui.data(vale ? v.promoDe : ""), promoAte = ui.data(vale ? v.promoAte : "");
    const cPromo = campo("Preço na promoção", promoPreco, { classe: "campo-4 campo-tudo" }), cAte = campo("Até", promoAte, { classe: "campo-4", opcional: true }), linhaPromo = h("div", { class: "campos" }, cPromo, campo("De", promoDe, { classe: "campo-4", opcional: true }), cAte);
    const validade = ui.numero({ casas: 0, valor: v.validade, sufixo: "dias", dica: "0" }), cValidade = campo("Validade", validade, { classe: "campo-6 campo-tudo", opcional: true, ajuda: "Quantos dias dura depois de feito. Sai na etiqueta do embalado e avisa o que está perto de vencer." });
    const textoFicha = h("span"), usarCusto = h("button", { type: "button", class: "elo", onclick: () => custo.por(R.custoDaReceita(receita, D.est.produtos).custo) }, "Usar como custo");
    const blocoFicha = h("div", { class: "recado" }, icone("chef-hat"), h("div", null, h("strong", null, "Ficha técnica"), h("div", null, textoFicha, " ", h("button", { type: "button", class: "elo", onclick: acao(async () => { const r = await fichaTecnica(receita, { id: v.id, nome: nome.ler() || "Produto novo", unidade: unidade.ler() }); if (typeof r === "string") { receita = r; mudar(); } }) }, "Abrir a ficha"), " ", usarCusto)));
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
      promo.hidden = blocoFicha.hidden = insumo;
      linhaPromo.hidden = insumo || !promo.ler();
      if (insumo) return;
      const pp = promoPreco.ler(), cp = pp > 0 && pp < pr ? contaPromocao(pr, pp, cu, min) : null;
      cPromo.dizer(cp ? cp.texto + "." : pp > 0 && pr > 0 ? "Precisa ser menor que " + U.dinheiro(pr) + "." : "", cp && !cp.abaixo ? "" : "alerta");
      const f = R.COMUM.lerReceita(receita), cf = f && R.custoDaReceita(receita, D.est.produtos);
      textoFicha.textContent = f ? "Rende " + U.qtd(f.rende, un) + ", leva " + U.plural(f.itens.length, "ingrediente", "ingredientes") + " e custa " + U.custoTxt(cf.custo) + " por " + un + "." + (cf.faltam.length ? " Falta o custo de " + U.juntar(cf.faltam) + "." : "") : "O que ele leva. Dá o custo e baixa os ingredientes do estoque a cada produção.";
      usarCusto.hidden = !f || cf.faltam.length > 0 || !(cf.custo > 0) || cu === cf.custo;
      const m = R.margem(pr, cu), sugerido = cu > 0 ? R.precoParaMargem(cu, min) : null;
      conta.className = "recado" + (m == null ? "" : m < min ? " recado-alerta" : " recado-bom");
      trocar(conta, icone(m == null ? "percent" : m < min ? "triangle-alert" : "circle-check"), h("div", null, m == null ? (cu == null ? "Informe o custo para o sistema calcular a margem e proteger os descontos." : "Informe o preço para ver a margem.") : [h("strong", null, "Margem de " + U.pct(m)), ": de cada " + un + " vendida sobram " + U.dinheiro(pr - cu) + ". "],
        sugerido != null && (m == null || m < min) && h("div", null, "Para ganhar " + U.num(min, min % 1 ? 1 : 0) + "%, venda por " + U.dinheiro(sugerido) + ". ", h("button", { type: "button", class: "elo", onclick: () => preco.por(sugerido) }, "Usar esse preço"))));
    }
    mudar();

    const r = await dialogo({
      titulo: p ? p.nome : "Novo produto", sub: p ? "Código " + p.codigo : "", classe: "dialogo-ficha", foco: p ? preco.entrada : nome,
      corpo: h("div", { class: "campos" }, cNome, cCodigo, campo("Descrição", descricao, { opcional: true }), campo("Tipo", tipo, { ajuda: "Insumo é ingrediente: entra no estoque e não aparece na venda." }), campo("Categoria", categoria, { classe: "campo-6" }), campo("Unidade", unidade, { classe: "campo-6" }),
        cPreco, cCusto, cMinima, blocoVenda, h("div", { class: "campo" }, promo), linhaPromo, blocoFicha, cBarras, h("div", { class: "campo" }, controla), linhaEstoque, cValidade, h("div", { class: "campo" }, perguntar, ativo), p && h("div", { class: "campo" }, C.historicoDe(p.id, "Histórico de preço e de cadastro"))),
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
        const emPromo = !insumo && promo.ler();
        if (emPromo && !(promoPreco.ler() > 0 && U.r2(promoPreco.ler()) < U.r2(preco.ler() || 0))) falha(cPromo, promoPreco, "O preço na promoção precisa ser menor que o normal.");
        if (emPromo && promoAte.ler() && promoAte.ler() < (promoDe.ler() || U.hoje())) falha(cAte, promoAte, promoDe.ler() ? "O fim vem antes do começo." : "Essa data já passou.");
        if (validade.ler() < 0 || validade.ler() > 3650) falha(cValidade, validade, "Confira a validade.");
        await D.salvarProduto(id, {
          nome: nome.ler(), codigo: cod, descricao: descricao.value.trim(), barras: barras.ler(), categoria: categoria.ler(), tipo: tipo.ler(), unidade: unidade.ler(), preco: insumo ? (p ? p.preco : 0) : U.r2(preco.ler() || 0),
          custo: custo.ler() == null ? null : U.r4(custo.ler()), margemMinima: minima.ler(), controla: controla.ler(), minimo: U.r3(minimo.ler() || 0), perguntar: perguntar.ler(), ativo: ativo.ler(),
          promoPreco: emPromo ? U.r2(promoPreco.ler()) : null, promoDe: emPromo ? promoDe.ler() : "", promoAte: emPromo ? promoAte.ler() : "", validade: validade.ler() == null ? null : Math.round(validade.ler()), receita: insumo ? "" : receita,
        }, !controla.ler() ? null : p && p.controla ? (mexeuSaldo ? saldo.ler() : null) : saldo.ler() || 0); // apagar o campo não zera o saldo
        return "ok";
      } }].filter(Boolean),
    });
    /* preço novo pede etiqueta nova no balcão, e promoção nova pede plaquinha */
    const agora = p && D.est.produtos.get(p.id);
    if (r === "ok" && agora && agora.ativo && temPromocao(agora) && (!vale || agora.promoPreco !== v.promoPreco)) aviso("“" + agora.nome + "” em promoção por " + U.dinheiro(agora.promoPreco) + ", " + quando(agora) + ".", { acao: { texto: "Fazer plaquinha", ao: () => P.etiquetas.abrir([p.id], "promocao") } });
    else if (r === "ok" && agora && agora.preco !== v.preco && agora.ativo && agora.tipo !== "Insumo" && agora.preco > 0) aviso("“" + agora.nome + "” agora custa " + U.dinheiro(agora.preco) + ".", { acao: { texto: "Fazer etiqueta", ao: () => P.etiquetas.abrir([p.id]) } });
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
    const ver = ui.escolha([{ v: "todos", t: "Todos" }, { v: "venda", t: "À venda" }, { v: "promocao", t: "Em promoção" }, { v: "insumos", t: "Insumos" }, { v: "margem", t: "Margem abaixo do mínimo" }, { v: "custo", t: "Sem custo ou sem preço" }, { v: "fora", t: "Fora de venda" }], filtro.ver, { "aria-label": "Mostrar", onchange: () => { filtro.ver = ver.value; listar(); } });
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Produtos"), h("div", { class: "topo-acoes" }, botao("Exportar", { icone: "download", ao: exportar }), botao("Promoção", { icone: "badge-percent", ao: acao(() => promover([])) }), botao("Novo produto", { tipo: "principal", icone: "plus", ao: acao(() => ficha(null)) }))),
      numeros, h("div", { class: "filtros" }, h("div", { class: "busca" }, icone("search"), busca), categorias, ver), h("section", { class: "cartao" }, lugar)));

    const geral = () => D.est.config.margemMinima;
    const baixa = (p) => { const m = R.margem(p.preco, p.custo); return p.ativo && p.tipo !== "Insumo" && m != null && m < R.minimoDe({ min: p.margemMinima }, geral()) - 1e-9; };
    const incompleto = (p) => p.ativo && (p.custo == null || (p.tipo !== "Insumo" && nada(p)));
    const PENEIRA = { todos: () => true, venda: (p) => p.ativo && p.tipo !== "Insumo", promocao: (p) => p.ativo && temPromocao(p), insumos: (p) => p.tipo === "Insumo", margem: baixa, custo: incompleto, fora: (p) => !p.ativo };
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
          { t: "Preço", n: true, v: (p) => (p.tipo === "Insumo" ? "" : temPromocao(p) ? [h("span", { class: "promocao" }, U.dinheiro(p.promoPreco)), h("small", null, h("s", null, U.dinheiro(p.preco)), " " + quando(p))] : [U.dinheiro(p.preco), h("small", null, "por " + p.unidade)]) },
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
      ui.baixar("produtos-" + U.hoje() + ".csv", U.csv([["Código", "Nome", "Descrição", "Categoria", "Tipo", "Unidade", "Preço", "Custo", "Margem %", "Margem mínima %", "Estoque", "Estoque mínimo", "Código de barras", "Pergunta a quantidade", "À venda", "Preço promocional", "Promoção de", "Promoção até", "Validade (dias)"]].concat(lista.map((p) => { const m = R.margem(p.preco, p.custo); return [p.codigo, p.nome, p.descricao, p.categoria, p.tipo, p.unidade, p.preco, p.custo, m == null ? null : U.r2(m), p.margemMinima, p.controla ? p.estoque : null, p.minimo, p.barras, p.perguntar ? "Sim" : "Não", p.ativo ? "Sim" : "Não", p.promoPreco, U.dataBR(p.promoDe), U.dataBR(p.promoAte), p.validade]; }))), "text/csv;charset=utf-8");
    }
    topo(); listar();
    if (partes[0]) { A.trocarRota("produtos"); ficha(partes[0] === "novo" ? null : partes[0]).catch(ui.erro); }
    return { atualizar: () => { topo(); listar(); } };
  }

  P.telas.produtos = { montar, ficha, promover, temPromocao, quando, seloMargem };
})((globalThis.Padaria = globalThis.Padaria || {}));
