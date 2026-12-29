/* Padaria: etiquetas e plaquinhas. A pessoa escolhe os produtos, quantas de cada, o tipo, o tamanho e a cor, e vê antes de imprimir.
   Quando um preço muda, a etiqueta do balcão precisa mudar junto: por isso a de preço já vem com os que mudaram. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum;
  const { h, trocar, icone, botao, botaoIcone, acao, campo } = ui;

  const TIPOS = [{ v: "preco", t: "Preço" }, { v: "promocao", t: "Promoção" }, { v: "embalado", t: "Embalado" }];
  const TAMANHOS = [
    { v: "pequena", t: "Pequena, 6,3 × 3,9 cm" }, { v: "media", t: "Média, 9,5 × 5,5 cm" }, { v: "placa", t: "Placa, 19 × 13,6 cm" }, { v: "cartaz", t: "Cartaz, a folha inteira" },
    { v: "rolo", t: "Rolo de etiqueta adesiva" }, { v: "bobina", t: "Bobina do cupom" },
  ];
  const CORES = [{ v: "branca", t: "Sem cor" }, { v: "amarela", t: "Amarela" }, { v: "vermelha", t: "Vermelha" }, { v: "laranja", t: "Laranja" }, { v: "verde", t: "Verde" }, { v: "azul", t: "Azul" }];
  const DIAS = 7;
  const PADRAO = {
    preco: { tamanho: "media", cor: "branca" }, promocao: { tamanho: "media", cor: "amarela", faixa: "Promoção" }, embalado: { tamanho: "media", cor: "branca", descricao: true, barras: true, dias: null },
    rolo: { l: 60, a: 40 },
  };

  /* Quantas de cada, por tipo. Fica enquanto o aplicativo está aberto: ir a outra tela e voltar não perde a escolha */
  let tipo = "preco", escolhas = {}, pesos = new Map(), jeitos = null;
  const rapidas = () => { escolhas = {}; pesos = new Map(); };
  /* Leva à tela já com estes escolhidos */
  function abrir(ids, qual) {
    tipo = qual || "preco";
    if (ids) escolhas[tipo] = new Map(ids.map((id) => [id, 1]));
    P.app.ir("etiquetas");
  }

  function montar(el) {
    const A = P.app, D = A.D;
    let mexidos = new Set(), primeiros = new Set(), peneira = "", vendo = 0, feito = U.hoje(), pronta = false;
    const topo = h("div", { class: "topo-acoes" }), corpo = h("div", { class: "etiquetar" });
    el.append(h("div", { class: "pagina" }, h("header", { class: "topo" }, h("h1", null, "Etiquetas"), topo), corpo));

    const jeito = () => Object.assign({ tipo, feito, rolo: jeitos.rolo }, PADRAO[tipo], jeitos[tipo]);
    const mudarJeito = (m, redesenha) => { jeitos = Object.assign({}, jeitos, m.rolo ? m : { [tipo]: Object.assign({}, PADRAO[tipo], jeitos[tipo], m) }); D.guardarPref("etiquetas", jeitos).catch(ui.erro); if (redesenha) ver(); else mostrar(); };
    const emPromo = P.telas.produtos.temPromocao;
    const produtos = () => Array.from(D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo" && p.preco > 0 && (tipo !== "promocao" || emPromo(p))).sort((a, b) => primeiros.has(b.id) - primeiros.has(a.id) || a.nome.localeCompare(b.nome, "pt-BR"));
    /* a primeira vez em cada tipo já traz o que mais se quer: preço que mudou, ou o que está em promoção */
    const escolha = () => escolhas[tipo] || (escolhas[tipo] = new Map(produtos().filter((p) => (tipo === "promocao" ? true : tipo === "preco" && mexidos.has(p.id))).map((p) => [p.id, 1])));
    const lista = () => produtos().filter((p) => escolha().get(p.id) > 0).map((p) => ({ p, n: escolha().get(p.id), peso: tipo === "embalado" ? pesos.get(p.id) : null }));
    const quantas = () => U.soma(lista(), (x) => x.n);

    /* ---- escolher ---- */
    const linhas = h("div", { class: "marcaveis escolher" }), tudo = h("button", { type: "button", class: "elo", onclick: () => { const v = vistos(), e = escolha(), tirar = v.every((p) => e.has(p.id)); v.forEach((p) => (tirar ? e.delete(p.id) : e.has(p.id) || e.set(p.id, 1))); listar(); } });
    const busca = h("input", { type: "search", placeholder: "Nome, código ou categoria", "aria-label": "Buscar produto", autocomplete: "off", oninput: () => listar() }), lugarFiltro = h("span");
    const cada = passos(1, "Quantas de cada", (n) => { escolha().forEach((x, id) => escolha().set(id, n)); listar(); }, 1);
    function passos(n, rotulo, ao, minimo) {
      const b = h("b", { "aria-live": "polite" }, n), por = (x) => { n = Math.max(minimo, Math.min(500, x)); b.textContent = n; ao(n); };
      return h("div", { class: "passos", role: "group", "aria-label": rotulo }, h("button", { type: "button", "aria-label": rotulo + ": menos uma", onclick: () => por(n - 1) }, icone("minus")), b, h("button", { type: "button", "aria-label": rotulo + ": mais uma", onclick: () => por(n + 1) }, icone("plus")));
    }
    function vistos() {
      const l = produtos(), e = escolha();
      const v = peneira === "novos" ? l.filter((p) => mexidos.has(p.id)) : peneira === "marcados" ? l.filter((p) => e.has(p.id)) : peneira ? l.filter((p) => p.categoria === peneira.slice(2)) : l;
      return busca.value.trim() ? C.procurar(v, busca.value) : v;
    }
    function filtrar() {
      const l = produtos(), novos = l.filter((p) => mexidos.has(p.id)).length, n = l.filter((p) => escolha().has(p.id)).length, cats = Array.from(new Set(l.map((p) => p.categoria).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"));
      const op = [{ v: "", t: (tipo === "promocao" ? "Todos em promoção (" : "Todos à venda (") + l.length + ")" }, novos > 0 && { v: "novos", t: "Preço mudou nos últimos " + DIAS + " dias (" + novos + ")" }, n > 0 && { v: "marcados", t: "Só os escolhidos (" + n + ")" }].filter(Boolean).concat(cats.length > 1 ? cats.map((c) => ({ v: "c:" + c, t: c })) : []);
      if (!op.some((o) => o.v === peneira)) peneira = "";
      const s = ui.escolha(op, peneira, { "aria-label": "Mostrar", onchange: () => { peneira = s.value; listar(); } });
      trocar(lugarFiltro, s);
    }
    function listar() {
      const e = escolha(), v = vistos();
      trocar(linhas, v.length ? v.map((p) => {
        const n = e.get(p.id), c = h("input", { type: "checkbox", checked: !!n, onchange: () => { if (c.checked) e.set(p.id, 1); else e.delete(p.id); listar(); } });
        const preco = tipo === "promocao" ? [h("s", null, U.dinheiro(p.preco)), " ", h("span", { class: "promocao" }, U.dinheiro(p.promoPreco)), " ", P.telas.produtos.quando(p)] : U.dinheiro(p.preco) + " por " + p.unidade;
        const peso = n && tipo === "embalado" && U.fracionada(p.unidade) && ui.numero({ casas: 0, casasMax: 3, peso: /^(kg|l)$/i.test(p.unidade), sufixo: p.unidade, dica: "peso", valor: pesos.get(p.id) || null, rotulo: "Peso de cada pacote de " + p.nome, aoMudar: (x) => { pesos.set(p.id, x); mostrar(); } });
        return h("div", { class: ["escolher-linha", peso && "com-peso"] }, h("label", null, c, h("span", null, p.nome, h("small", null, preco))), peso, n > 0 && passos(n, "Etiquetas de " + p.nome, (x) => { e.set(p.id, x); vendo = Math.max(0, lista().findIndex((y) => y.p.id === p.id)); mostrar(); }, 1));
      }) : h("p", { class: "vazio" }, "Nenhum produto com esse filtro."));
      tudo.textContent = v.length && v.every((p) => e.has(p.id)) ? "Desmarcar todos" : "Marcar todos";
      tudo.disabled = !v.length;
      filtrar(); mostrar();
    }

    /* ---- como vai sair ---- */
    const previa = h("div", { class: "previa-etiqueta" }), folheia = h("div", { class: "folheia" }), conta = h("p", { class: "nota", "aria-live": "polite" }), opcoes = h("div", { class: "prosa" });
    const imprimir = botao("Imprimir", { tipo: "principal", icone: "printer", classe: "botao-largo", ao: acao(() => P.impressao.etiquetas(lista(), jeito())) }), seguir = botao("Escolher o modelo", { tipo: "principal", classe: "so-estreita botao-largo", ao: () => passo(2) });
    const passo = (n) => { corpo.classList.toggle("no-modelo", n === 2); el.scrollTop = 0; };
    function mostrar() {
      if (!pronta) return;
      const j = jeito(), l = lista(), n = quantas(), t = P.impressao.TAMANHOS[j.tamanho], amostra = l.length ? l : produtos().slice(0, 1).map((p) => ({ p, n: 1 }));
      vendo = Math.max(0, Math.min(vendo, amostra.length - 1));
      const x = amostra[vendo];
      previa.className = "previa-etiqueta" + (l.length ? "" : " amostra");
      if (!x) trocar(previa);
      else if (j.tamanho === "bobina") { const larg = P.impressao.opcoes().largura; previa.style.setProperty("width", "max-content"); trocar(previa, P.impressao.folhaCupom(P.impressao.naBobina(x.p, j, x.peso, larg), larg)); }
      else { const m = j.tamanho === "rolo" ? j.rolo : t; previa.style.setProperty("width", "min(100%, " + U.r2((m.l / m.a) * 17) + "rem)"); trocar(previa, P.impressao.etiqueta(x.p, j, x.peso)); }
      trocar(folheia, l.length > 1 && [botaoIcone("chevron-left", "Etiqueta anterior", () => { vendo = (vendo + l.length - 1) % l.length; mostrar(); }), h("span", null, vendo + 1 + " de " + l.length), botaoIcone("chevron-right", "Próxima etiqueta", () => { vendo = (vendo + 1) % l.length; mostrar(); })]);
      const folhas = Math.ceil(n / ((t && t.folha) || 1));
      conta.textContent = !n ? "Marque os produtos. Acima, um exemplo de como fica." : j.tamanho === "bobina" ? "Sai na impressora de cupom, uma embaixo da outra." : j.tamanho === "rolo" ? "Uma por vez, na impressora de etiquetas." : U.plural(folhas, "folha", "folhas") + " A4, com linha pontilhada para recortar." + (folhas * t.folha - n > 0 && t.folha > 1 ? " Ainda " + (folhas * t.folha - n === 1 ? "cabe 1." : "cabem " + (folhas * t.folha - n) + ".") : "");
      imprimir.lastChild.textContent = n ? "Imprimir " + U.plural(n, "etiqueta", "etiquetas") : "Imprimir";
      imprimir.disabled = seguir.disabled = !n;
      seguir.lastChild.textContent = n ? "Continuar com " + U.plural(n, "etiqueta", "etiquetas") : "Marque os produtos";
    }
    function desenharOpcoes() {
      const j = jeito(), liga = (nome, texto, ajuda) => ui.chave(texto, !!j[nome], { ajuda, aoMudar: (v) => mudarJeito({ [nome]: v }) });
      const cores = h("div", { class: "cores", role: "radiogroup", "aria-label": "Cor" }, CORES.map((c) => h("label", { class: "cor-" + c.v }, h("input", { type: "radio", name: "cor-da-etiqueta", checked: c.v === j.cor, onchange: () => mudarJeito({ cor: c.v }, true) }), h("span", null, c.t))));
      const tamanho = ui.escolha(TAMANHOS, j.tamanho, { onchange: () => mudarJeito({ tamanho: tamanho.value }, true) });
      const lado = (qual, rotulo) => campo(rotulo, ui.numero({ casas: 0, sufixo: "mm", valor: j.rolo[qual], aoMudar: (v) => { if (v >= 20 && v <= 210) mudarJeito({ rolo: Object.assign({}, jeito().rolo, { [qual]: v }) }); } }), { classe: "campo-6" });
      const faixa = ui.sugestoes({ value: j.faixa, maxlength: 24, oninput: () => mudarJeito({ faixa: faixa.ler() }) }, ["Promoção", "Oferta", "Oferta do dia", "Só hoje", "Leve mais", "Novidade"]);
      const data = ui.data(feito, { onchange: () => { feito = data.ler() || U.hoje(); mostrar(); } });
      trocar(opcoes, campo("Tamanho", tamanho), j.tamanho === "rolo" && h("div", { class: "campos" }, lado("l", "Largura"), lado("a", "Altura")),
        j.tamanho !== "bobina" && h("div", { class: "campo" }, h("p", { class: "rotulo" }, "Cor"), cores), tipo === "promocao" && campo("Texto da faixa", faixa),
        tipo === "embalado" && h("div", { class: "campos" }, campo("Feito em", data, { classe: "campo-6" }), campo("Vale por", ui.numero({ casas: 0, sufixo: "dias", valor: j.dias, aoMudar: (v) => mudarJeito({ dias: v == null ? null : Math.max(0, Math.round(v)) }) }), { classe: "campo-6", ajuda: "Para o que não tem validade no cadastro." })),
        h("div", null, tipo === "promocao" && j.cor !== "branca" && j.tamanho !== "bobina" && liga("economia", "Colorir só a faixa", "Gasta bem menos tinta."),
          liga("descricao", tipo === "embalado" ? "Descrição ou ingredientes" : "Descrição do produto", tipo === "embalado" ? "Usa o que está em Descrição, no cadastro." : ""), liga("barras", "Código de barras", "O leitor do balcão reconhece. Sem código de barras no cadastro, usa o código do produto."), D.est.config.logo && liga("logo", "Logo da padaria")),
        tipo === "embalado" && h("p", { class: "nota" }, "Esta etiqueta ajuda no balcão e no controle. Ela não substitui o rótulo exigido para alimento embalado, com ingredientes, alérgicos e tabela nutricional: confirme com a vigilância sanitária."));
    }

    /* ---- a tela ---- */
    function ver() {
      const nenhum = tipo === "promocao" && !produtos().length;
      if (nenhum) passo(1);
      trocar(topo, A.adm() && botao(nenhum ? "Criar promoção" : "Nova promoção", { icone: "badge-percent", tipo: nenhum ? "principal" : "", ao: acao(async () => { const ids = await P.telas.produtos.promover(tipo === "promocao" ? [] : Array.from(escolha().keys())); if (ids) { delete escolhas.promocao; tipo = "promocao"; seg.por(tipo); ver(); } }) }));
      escolher.hidden = nenhum; modelo.hidden = nenhum; vazio.hidden = !nenhum; barra.hidden = nenhum;
      if (nenhum) return;
      primeiros = new Set(escolha().keys()); // o que já vem marcado fica à vista; depois a ordem não muda mais, para nada pular enquanto a pessoa marca
      busca.closest(".filtros").hidden = produtos().length < 8;
      listar(); desenharOpcoes();
    }
    const seg = ui.segmentos(TIPOS, tipo, (v) => { tipo = v; peneira = ""; busca.value = ""; vendo = 0; ver(); }, "Tipo de etiqueta");
    const vazio = h("section", { class: "cartao" }, h("div", { class: "vazio" }, icone("badge-percent"), h("p", null, "Nenhum produto em promoção agora. ", A.adm() ? "Crie a promoção e a plaquinha sai com o preço de antes e o novo." : "Quem administra cadastra a promoção, e ela aparece aqui.")));
    const escolher = h("section", { class: "cartao etiquetar-produtos" }, h("div", { class: "filtros" }, h("div", { class: "busca" }, icone("search"), busca), lugarFiltro), h("div", { class: "escolher-topo" }, tudo, h("span", { class: "escolher-cada" }, "Quantas de cada", cada)), linhas);
    const modelo = h("section", { class: "cartao etiquetar-modelo" }, h("div", { class: "etiquetar-previa" }, previa, folheia, conta));
    const barra = h("div", { class: "etiquetar-barra" }, botao("Produtos", { icone: "chevron-left", classe: "so-estreita voltar", ao: () => passo(1) }), seguir, imprimir);
    modelo.append(barra, opcoes);

    (async () => {
      const [g, alt] = await Promise.all([D.pref("etiquetas"), D.alteracoes(U.somaDias(U.hoje(), -DIAS), U.hoje()), P.impressao.letras()]);
      if (!el.isConnected) return;
      jeitos = Object.assign({ rolo: PADRAO.rolo }, jeitos || g);
      mexidos = new Set(alt.filter((r) => r.tipo === "Produto" && r.mudou.some((m) => m[0] === "Preço")).map((r) => r.alvo));
      pronta = true;
      /* só agora: um toque antes de saber o jeito guardado e o que mudou de preço cairia no vazio */
      trocar(corpo, h("div", { class: "etiquetar-tipo" }, seg), vazio, escolher, modelo);
      ver();
    })().catch(ui.erro);
    return { atualizar: () => { if (pronta && !linhas.contains(document.activeElement)) ver(); else if (pronta) mostrar(); } };
  }

  P.telas.etiquetas = { montar };
  P.etiquetas = { abrir, esvaziar: rapidas };
})((globalThis.Padaria = globalThis.Padaria || {}));
