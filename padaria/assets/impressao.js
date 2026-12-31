/* Padaria: impressão.
   O cupom é uma lista de linhas simples. A mesma lista vira papel pela janela de impressão
   do sistema ou comandos ESC/POS, que é a língua das impressoras térmicas. */
(function (P) {
  "use strict";
  const U = P.util, { COMUM } = P.regras;
  const { h, trocar } = P.ui;
  const COLUNAS = { 58: 32, 80: 48 };
  const PADRAO = { modo: "sistema", largura: 80, automatica: false, corte: true, gaveta: false, velocidade: 9600, logo: "junto" }; // logo: "junto" com o nome, "so" ela, "nao" sai
  /* Pontos da cabeça de impressão, 8 por milímetro. A logo ocupa pouco mais da metade da largura, para não gastar bobina */
  const LOGO = { 58: [272, 144], 80: [336, 176] };

  /* ---------------- modelos: { t: texto, c: no centro, f: forte, g: grande } ou { e: esquerda, d: direita } ou { fio } ou { logo } ---------------- */
  const fio = { fio: 1 };
  const comQtd = (i) => (U.fracionada(i.un) ? U.qtd(i.qtd, i.un) : U.saldo(i.qtd, i.un)) + " x " + U.valor(i.preco);

  function topo(cfg) {
    const contato = [cfg.telefone && "Tel. " + cfg.telefone, cfg.cnpj && "CNPJ " + cfg.cnpj].filter(Boolean);
    return (cfg.logo ? [{ logo: cfg.logo }] : []).concat({ t: cfg.nome || "Padaria", c: 1, f: 1, g: 1, casa: 1 }, cfg.endereco ? { t: cfg.endereco, c: 1 } : [], contato.map((t) => ({ t, c: 1 })));
  }
  function cupom(v, cfg, op) {
    const l = topo(cfg);
    l.push(fio, { e: "Venda " + v.numero, d: U.dataHora(v.data).replace(/\/\d\d(\d\d) /, "/$1 ") });
    if (v.operador) l.push({ t: "Atendimento: " + v.operador });
    if (op && op.segunda) l.push({ t: "Segunda via" });
    if (v.situacao === "cancelada") l.push({ t: "VENDA CANCELADA", c: 1, f: 1, g: 1 });
    l.push(fio);
    v.itens.forEach((i) => l.push({ t: i.nome, f: 1 }, { e: "  " + comQtd(i), d: U.valor(U.r2(i.total + i.desc)) }));
    l.push(fio);
    if (v.desconto > 0) l.push({ e: "Subtotal", d: U.valor(v.subtotal) }, { e: "Desconto", d: "-" + U.valor(v.desconto) });
    l.push({ e: "TOTAL", d: "R$ " + U.valor(v.total), f: 1, g: 1 });
    v.pagamentos.forEach((p) => l.push({ e: p.forma, d: U.valor(p.valor) }));
    const poupou = U.r2(U.soma(v.itens, (x) => (x.cheio > x.preco ? (x.cheio - x.preco) * x.qtd : 0)));
    if (poupou > 0) l.push({ t: "Você economizou R$ " + U.valor(poupou) + " em promoções" });
    if (v.troco > 0) l.push({ e: "Recebido em dinheiro", d: U.valor(v.recebido) }, { e: "Troco", d: U.valor(v.troco), f: 1 });
    (v.devolvidos || []).forEach((d) => l.push(fio, { t: "Devolvido em " + U.dataHora(d.data), f: 1 }, ...d.itens.map((x) => ({ e: "  " + U.saldo(x.qtd, x.un) + " " + x.nome, d: U.valor(x.valor) }))));
    const fiado = v.pagamentos.find((p) => p.tipo === "Fiado");
    if (fiado) l.push(fio, { t: "Fiado de " + (fiado.cliente || v.cliente) + ", a receber em " + U.dataBR(fiado.recebe) }, { t: "" }, { t: "" }, { t: "Assinatura: ".padEnd(30, "_") });
    l.push(fio);
    if (cfg.rodape) l.push({ t: cfg.rodape, c: 1 });
    l.push({ t: "Não é documento fiscal", c: 1 });
    return l;
  }
  /* Fica com o cliente ou vai presa na caixa do bolo */
  function encomenda(e, cfg) {
    const l = topo(cfg), dia = U.dia(e.entrega), s = e.sinal;
    l.push(fio, { t: "ENCOMENDA " + e.numero, c: 1, f: 1, g: 1 });
    if (e.situacao !== "aberta") l.push({ t: e.situacao === "cancelada" ? "CANCELADA" : "ENTREGUE", c: 1, f: 1 });
    l.push({ t: e.cliente, f: 1 });
    if (e.telefone) l.push({ t: "Tel. " + e.telefone });
    l.push({ e: "Entrega", d: U.dataBR(dia) + " " + U.hora(e.entrega), f: 1 }, { t: U.diaExtenso(dia) }, fio);
    e.itens.forEach((i) => l.push({ t: i.nome, f: 1 }, { e: "  " + comQtd(i), d: U.valor(U.r2(i.qtd * i.preco)) }));
    l.push(fio, { e: "TOTAL", d: "R$ " + U.valor(e.total), f: 1, g: 1 });
    if (s) l.push({ e: "Sinal (" + s.forma + ")", d: "-" + U.valor(s.valor) }, { e: "Falta pagar", d: U.valor(U.r2(e.total - s.valor)), f: 1 });
    if (e.obs) l.push(fio, { t: "Obs.: " + e.obs, f: 1 });
    l.push(fio, { t: "Anotada em " + U.dataHora(e.criada) + (e.operador ? " por " + e.operador : ""), c: 1 }, { t: "Não é documento fiscal", c: 1 });
    return l;
  }
  /* Para a produção: quanto de cada coisa e, embaixo, a hora e o cliente de cada pedido */
  function paraFazer(dia, lista) {
    const l = [{ t: "PARA FAZER", c: 1, f: 1, g: 1 }, { t: U.diaExtenso(dia) + ", " + U.dataBR(dia), c: 1, f: 1 }, fio];
    lista.forEach((x) => { l.push({ e: x.nome, d: U.saldo(x.qtd, x.un), f: 1 }); x.de.forEach((d) => l.push({ t: "  " + d.hora + " " + d.cliente + (x.de.length > 1 ? ": " + U.saldo(d.qtd, "") : "") + (d.obs ? ". " + d.obs : "") })); });
    return l.concat(fio, { t: "Impresso em " + U.dataHora(U.agora()), c: 1 });
  }
  function fechamento(c, r, cfg) {
    const l = topo(cfg), vale = (e, d, op) => l.push(Object.assign({ e, d: U.valor(d) }, op));
    l.push(fio, { t: c.fechamento ? "FECHAMENTO DE CAIXA" : "CAIXA ABERTO, PARCIAL", c: 1, f: 1 }, { e: "Aparelho", d: c.aparelho });
    l.push({ e: "Abriu", d: U.dataHora(c.abertura) }, { t: "  " + c.operador });
    if (c.fechamento) l.push({ e: "Fechou", d: U.dataHora(c.fechamento) }, { t: "  " + (c.fechou || c.operador) });
    l.push(fio, { t: U.plural(r.n, "venda", "vendas"), f: 1 });
    r.formas.forEach((f) => vale(f.nome + " (" + f.n + ")", f.valor));
    vale("Total vendido", r.total, { f: 1 });
    l.push(fio, { t: "Dinheiro na gaveta", f: 1 });
    vale("Começou com", c.fundo, { f: 1 });
    vale("Vendas em dinheiro", r.dinheiro);
    if (r.suprimentos) vale("Suprimentos", r.suprimentos);
    if (r.recebidos) vale("Fiado e contas recebidos", r.recebidos);
    if (r.sangrias) l.push({ e: "Sangrias", d: "-" + U.valor(r.sangrias) });
    if (r.pagos) l.push({ e: "Contas pagas", d: "-" + U.valor(r.pagos) });
    vale(c.fechamento ? "Devia ter" : "Deve ter agora", c.fechamento ? c.esperado : r.esperado, { f: 1 });
    if (c.fechamento) {
      const ficou = COMUM.naGaveta(c);
      vale("Terminou com", c.contado, { f: 1 });
      vale(c.diferenca < 0 ? "Falta" : c.diferenca > 0 ? "Sobra" : "Diferença", Math.abs(c.diferenca), { f: 1 });
      if (ficou !== c.contado) { l.push({ e: "Retirado depois de fechar", d: "-" + U.valor(c.contado - ficou) }); vale("Ficou na gaveta", ficou, { f: 1 }); }
    }
    (c.movs || []).map((m) => [U.hora(m.data) + " " + m.tipo, m.valor, [m.por, m.motivo].filter(Boolean).join(", ")]).concat((r.contas || []).map((x) => [x.tipo === "Entrada" ? "Conta recebida" : "Conta paga", x.valor, x.descricao]))
      .forEach((m, k) => { if (!k) l.push(fio); l.push({ e: m[0], d: U.valor(m[1]) }); if (m[2]) l.push({ t: "  " + m[2] }); });
    if (c.obs) l.push(fio, { t: "Obs.: " + c.obs });
    l.push(fio, { t: "Impresso em " + U.dataHora(U.agora()), c: 1 });
    return l;
  }
  /* Vai junto com o dinheiro para o cofre ou o banco, com a assinatura de quem levou */
  function sangria(c, m, cfg) {
    const l = topo(cfg), tirou = m.tipo === "Sangria";
    l.push(fio, { t: tirou ? "SANGRIA DO CAIXA" : "SUPRIMENTO DO CAIXA", c: 1, f: 1 }, { e: "Data", d: U.dataHora(m.data) }, { e: "Aparelho", d: c.aparelho }, { e: "VALOR", d: "R$ " + U.valor(m.valor), f: 1, g: 1 }, { e: tirou ? "Retirou" : "Colocou", d: m.por, f: 1 });
    if (m.acesso) l.push({ e: "No acesso de", d: m.acesso });
    if (m.motivo) l.push({ t: "Motivo: " + m.motivo });
    return l.concat({ t: "" }, { t: "" }, { t: "Assinatura: ".padEnd(30, "_") }, fio, { t: "Não é documento fiscal", c: 1 });
  }
  const teste = (cfg) => topo(cfg).concat(fio, { t: "Teste de impressão", c: 1, f: 1 }, { t: "ção, é, ã, R$ 1.234,56" }, { e: "Esquerda", d: "Direita" }, { e: "TOTAL", d: "R$ 9,90", f: 1, g: 1 }, fio, { t: "Se as duas pontas da linha acima couberam no papel, a largura está certa.", c: 1 });

  /* ---------------- papel pela janela do sistema ---------------- */
  /* Quando a logo já traz o nome da casa, ele não precisa sair de novo embaixo */
  function comLogo(linhas, qual) {
    const tem = linhas.some((l) => l.logo);
    return linhas.filter((l) => (l.logo ? qual !== "nao" : !(l.casa && tem && qual === "so")));
  }
  function folhaCupom(linhas, largura) {
    return h("div", { class: "cupom cupom-" + largura }, comLogo(linhas, opcoes().logo).map((l) => {
      if (l.fio || l.corte) return h("hr", { class: l.corte && "cupom-corte" });
      if (l.barras) return h("div", { class: "etiqueta-barras", style: { "--n": U.r2(Math.min(0.375 * (l.barras.bits.length + 2 * l.barras.margem), largura === 58 ? 48 : 72)) } }, P.barras.svg(l.barras), h("p", null, l.barras.texto));
      if (l.logo) return h("img", { class: "cupom-logo", src: l.logo, alt: "" });
      const classe = [l.c && "centro", l.f && "forte", l.g === 1 && "grande", l.inverso && "inverso"];
      if (l.g > 1) return h("p", { class: classe.concat("cupom-preco"), style: { "font-size": U.r2(Math.min(l.g * 6, (largura === 58 ? 46 : 70) / comprimento(l.t, LETRA))) + "mm" } }, l.t);
      return l.e != null ? h("p", { class: ["par"].concat(classe) }, h("span", null, l.e.trim()), h("span", null, l.d)) : h("p", { class: classe }, l.t || "\u00a0");
    }));
  }
  let regra = null;
  function pagina(css) {
    if (!regra) { regra = new CSSStyleSheet(); document.adoptedStyleSheets = document.adoptedStyleSheets.concat(regra); }
    regra.replaceSync("@page { " + css + " }");
  }
  async function imprimirNo(no, css) {
    const area = document.getElementById("impressao");
    trocar(area, no);
    /* a imagem precisa estar pronta antes: a altura do papel conta com ela */
    await Promise.all(Array.from(area.querySelectorAll("img"), (i) => i.decode().catch(() => i.remove())));
    pagina(typeof css === "function" ? css(area) : css);
    window.print();
  }
  const pelaJanela = (linhas, largura) => imprimirNo(folhaCupom(linhas, largura), (area) => {
    /* a altura da página acompanha a do cupom, para a bobina não correr em branco */
    area.classList.add("medindo");
    const mm = Math.ceil((area.firstChild.getBoundingClientRect().height / 96) * 25.4) + 4;
    area.classList.remove("medindo");
    return "size: " + largura + "mm " + Math.max(mm, 40) + "mm; margin: 0";
  });

  /* Relatório em folha A4. blocos: nós já montados. deitada: a folha na horizontal */
  function relatorio(d) {
    const cfg = P.app.D.est.config;
    return imprimirNo(h("div", { class: "folha" }, h("header", null, cfg.logo && h("img", { src: cfg.logo, alt: "" }), h("div", null, h("p", { class: "folha-casa" }, cfg.nome || "Padaria"), h("h1", null, d.titulo)), h("p", null, d.periodo, h("br"), "Impresso em " + U.dataHora(U.agora()))), d.blocos),
      (d.deitada ? "size: A4 landscape; margin: 11mm 11mm 13mm;" : "size: A4; margin: 13mm 12mm 16mm;") + ' @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt sans-serif; color: #6b5a4f; }');
  }

  /* ---------------- etiquetas e plaquinhas ---------------- */

  /* Em milímetros. A folha A4, com margem de 10, deixa 190 × 277. Nas grandes, a logo e o código vão no pé; na alta, a unidade vai embaixo do preço. */
  const TAMANHOS = {
    pequena: { l: 63.3, a: 39, colunas: 3, folha: 21 }, media: { l: 95, a: 55, colunas: 2, folha: 10 }, placa: { l: 190, a: 136, colunas: 1, folha: 2, grande: true },
    cartaz: { l: 190, a: 275, colunas: 1, folha: 1, grande: true, alta: true }, rolo: { l: 60, a: 40, colunas: 1, folha: 1 },
  };
  const POR = { un: "a unidade", kg: "o quilo", g: "o grama", dz: "a dúzia", pct: "o pacote", cx: "a caixa", L: "o litro", ml: "o ml", fatia: "a fatia" };
  const medida = (j) => Object.assign({}, TAMANHOS[j.tamanho], j.tamanho === "rolo" && { l: j.rolo.l, a: j.rolo.a });
  /* Largura do texto, em letras de corpo 1, medida na fonte de verdade: é o que deixa o preço encher a etiqueta sem passar da borda */
  const LETRA = '700 100px "Barlow Condensed"', TEXTO = '600 100px "Public Sans"';
  let regua;
  /* a letra que ainda não apareceu na tela não foi carregada, e a medida sairia com outra */
  const letras = () => Promise.all([LETRA, TEXTO].map((f) => document.fonts.load(f).catch(() => {})));
  function comprimento(t, fonte) { regua = regua || document.createElement("canvas").getContext("2d"); regua.font = fonte; return regua.measureText(t).width / 100; }
  function linhasDe(t, fonte, cabe) {
    let n = 1, l = 0;
    t.split(/\s+/).forEach((p) => { const w = comprimento(p, fonte); if (l && l + 0.25 + w > cabe) { n++; l = w; } else l += (l ? 0.25 : 0) + w; if (w > cabe) n += Math.floor(w / cabe); });
    return n;
  }

  /* O que vai escrito, igual no papel e na bobina. j: tipo ("preco", "promocao" ou "embalado"), faixa, descricao, barras, logo, feito, dias */
  function dizeres(p, j, peso) {
    const promo = j.tipo === "promocao", preco = promo ? p.promoPreco : j.tipo === "embalado" ? COMUM.precoDe(p, U.hoje()) : p.preco, pesado = j.tipo === "embalado" && peso > 0 && U.fracionada(p.unidade);
    const r = { nome: p.nome, faixa: promo ? j.faixa || "Promoção" : "", nota: j.descricao ? p.descricao : "", antes: promo ? "R$ " + U.valor(p.preco) : "", preco: U.valor(pesado ? U.r2(preco * peso) : preco), por: pesado ? "" : POR[p.unidade] || "por " + p.unidade, pe: [], barras: null };
    if (promo && p.promoAte) r.pe.push((p.promoDe > U.hoje() ? "Vale de " + U.dataBR(p.promoDe) + " a " : "Vale até ") + U.dataBR(p.promoAte));
    if (j.tipo === "embalado") {
      const dias = p.validade == null ? j.dias : p.validade;
      if (pesado) r.pe.push("Peso " + U.qtd(peso, p.unidade) + ", a " + U.dinheiro(preco) + "/" + p.unidade);
      r.pe.push("Feito em " + U.dataBR(j.feito), dias == null ? "" : "Vale até " + U.dataBR(U.somaDias(j.feito, dias)));
      r.pe = r.pe.filter(Boolean);
    }
    if (j.barras) r.barras = P.barras.ler((pesado && P.telas.vender.codigoPesado(p, peso)) || p.barras || p.codigo);
    return r;
  }
  /* As medidas de uma etiqueta com as letras em certo tamanho (f, de 1 para baixo). As alturas são somadas aqui, para nada ficar cortado: o que
     sobra é do preço, até onde a largura deixa. O código de barras vai ao lado do preço ou embaixo, o que deixar o preço maior. */
  function medir(m, d, logo, base, f) {
    const g = base * f * (m.alta ? 1.75 : 1), k = base * f * (m.alta ? 1.3 : 1); // na folha alta sobra altura: o nome e a faixa crescem mais que o resto
    const r = { lado: 3.2 * base, alto: 2.2 * base, faixa: d.faixa ? 7.4 * g : 0, nome: 5.2 * g, nota: Math.max(2.1, 2.5 * k), antes: Math.max(2.6, 3.5 * k), pe: Math.max(2.1, 2.5 * k), unidade: Math.max(2.1, 2.7 * k), barra: d.barras ? Math.min(9.5 * base, 15) : 0, n: 0, vao: 0 };
    const util = m.l - 2 * r.lado, dPreco = comprimento(d.preco, LETRA) + 0.46, un = d.por ? comprimento(d.por, TEXTO) * r.unidade : 0;
    if (d.barras) { const modulos = d.barras.bits.length + d.barras.margem * 2; r.n = modulos * Math.max(0.25, Math.min(0.33, (util * 0.45) / modulos)); }
    r.logoa = logo ? r.nome * (m.alta ? 1.1 : m.grande ? 1.5 : 1.8) : 0; r.logol = r.logoa * 2.4;
    const cabeNome = util - (logo && !m.grande ? r.logol + 2 * base : 0), nomes = linhasDe(d.nome, LETRA, cabeNome / r.nome);
    let cabe = nomes <= 2;
    const pes = (sobra) => { if (!d.pe.length) return 0; if (d.pe.some((t) => t.split(" ").some((x) => comprimento(x, TEXTO) * r.pe > sobra))) cabe = false; return linhasDe(d.pe.join("  "), TEXTO, sobra / r.pe) * 1.3 * r.pe + 0.8 * k; };
    r.notas = d.nota ? Math.min(m.a < 45 ? 1 : 2, linhasDe(d.nota, TEXTO, cabeNome / r.nota)) : 0;
    const topo = Math.max(Math.min(nomes, 2) * r.nome * 1.05 + (r.notas ? (r.notas * 1.25 + 0.2) * r.nota : 0), m.grande ? 0 : r.logoa), livre = m.a - 0.6 - r.faixa - 2 * r.alto - topo - 0.6 * k - (d.antes ? r.antes * 1.25 : 0);
    if (m.grande) {
      const ocupa = (r.n ? r.n + r.lado * 0.9 : 0) + (r.logol ? r.logol + r.lado * 0.9 : 0);
      r.valor = Math.min((livre - Math.max(r.barra + base, r.logoa, (m.alta ? 1.5 * r.unidade : 0) + pes(util - ocupa)) - base) / 0.9, (util - (m.alta ? 0 : un)) / dPreco);
    } else {
      const lado = r.n ? r.n + 2 * base : 0, em = Math.min((livre - pes(util) - (r.n ? r.barra + 0.8 * base : 0)) / 0.9, (util - un) / dPreco), ao = lado ? Math.min((livre - pes(util - lado)) / 0.9, (util - lado - un) / dPreco) : 0;
      r.valor = Math.max(em, ao);
      if (ao > em) r.vao = lado;
    }
    return { r, cabe };
  }
  /* O preço vem primeiro: enquanto ele não chega a um quarto da altura, ou perto da borda, o resto diminui um pouco */
  function etiqueta(p, j, peso) {
    const m = medida(j), d = dizeres(p, j, peso), logo = j.logo && P.app.D.est.config.logo, base = Math.min(m.l / 63.3, m.a / 39), meta = Math.min(m.a * 0.25, ((m.l - 6.4 * base) * (d.barras && !m.grande ? 0.5 : 0.8)) / (comprimento(d.preco, LETRA) + 0.46));
    let r, nota = -1;
    for (let f = 1; f > 0.68; f -= 0.05) {
      const x = medir(m, d, logo, base, f), n = (x.cabe ? 1 : 0.3) * Math.min(1, x.r.valor / meta) * (0.5 + 0.5 * f);
      if (n > nota) { nota = n; r = x.r; }
    }
    r.valor = Math.max(3 * base, r.valor);
    const estilo = { "--l": m.l, "--a": m.a };
    Object.keys(r).forEach((x) => { estilo["--" + x] = U.r2(r[x]); });
    const faixa = d.faixa && Math.min(r.faixa * 0.74, (m.l - 2 * r.lado) / (comprimento(d.faixa.toUpperCase(), LETRA) + d.faixa.length * 0.06));
    const pe = d.pe.length > 0 && h("p", { class: "etiqueta-pe" }, d.pe.map((t) => h("span", null, t))), barras = d.barras && h("div", { class: "etiqueta-barras" }, P.barras.svg(d.barras), h("p", null, d.barras.texto)), marca = logo && h("img", { src: logo, alt: "" }), por = d.por && h("span", { class: "etiqueta-por" }, d.por);
    return h("div", { class: ["etiqueta", "cor-" + (j.cor || "branca"), j.economia && d.faixa && j.cor && j.cor !== "branca" && "etiqueta-so-faixa", r.vao > 0 && "etiqueta-ao-lado", j.tamanho === "rolo" && "etiqueta-solta"], style: estilo },
      d.faixa && h("p", { class: "etiqueta-faixa" }, h("span", { style: { "font-size": "calc(" + U.r2(faixa) + " * var(--u))" } }, d.faixa)),
      h("div", { class: "etiqueta-corpo" },
        h("div", { class: "etiqueta-topo" }, h("div", null, h("p", { class: "etiqueta-nome" }, d.nome), d.nota && h("p", { class: "etiqueta-nota" }, d.nota)), !m.grande && marca),
        h("div", { class: "etiqueta-fim" }, d.antes && h("p", { class: "etiqueta-antes" }, "de ", h("s", null, d.antes), " por"),
          h("p", { class: "etiqueta-preco" }, h("span", null, "R$"), h("strong", null, d.preco), !m.alta && por),
          m.grande ? h("div", { class: "etiqueta-rodape" }, h("div", null, m.alta && por && h("p", null, por), pe), barras, marca) : [pe, barras])));
  }
  /* Na bobina do cupom, uma embaixo da outra, em preto */
  function naBobina(p, j, peso, largura) {
    const d = dizeres(p, j, peso), logo = j.logo && P.app.D.est.config.logo, preco = "R$ " + d.preco;
    return [].concat(logo ? { logo } : [], d.faixa ? { t: d.faixa.toUpperCase(), c: 1, f: 1, g: 1, inverso: 1 } : [], { t: d.nome, c: 1, f: 1, g: 1 }, d.nota ? { t: d.nota, c: 1 } : [], d.antes ? { t: "de " + d.antes + " por", c: 1 } : [],
      { t: preco, c: 1, f: 1, g: Math.max(2, Math.min(5, Math.floor(COLUNAS[largura] / preco.length))) }, d.por ? { t: d.por, c: 1 } : [], d.pe.map((t) => ({ t, c: 1 })), d.barras ? { barras: d.barras } : [], { corte: 1 });
  }
  /* lista: [{ p, n, peso }], com quantas de cada. As folhas já vão separadas: deixar a quebra com o navegador corta etiqueta ao meio */
  async function etiquetas(lista, j) {
    await letras();
    const todas = lista.flatMap((x) => Array.from({ length: x.n }, () => x)), folhas = [];
    if (j.tamanho === "bobina") return imprimir(todas.flatMap((x) => naBobina(x.p, j, x.peso, opcoes().largura)));
    const m = medida(j);
    for (let k = 0; k < todas.length; k += m.folha) folhas.push(h("div", { class: "etiquetas", style: { "--colunas": m.colunas } }, todas.slice(k, k + m.folha).map((x) => etiqueta(x.p, j, x.peso))));
    return imprimirNo(h("div", { class: "em-folhas" }, folhas), j.tamanho === "rolo" ? "size: " + m.l + "mm " + m.a + "mm; margin: 0" : "size: A4; margin: 10mm");
  }

  /* ---------------- impressora térmica: ESC/POS ---------------- */
  function quebrar(txt, n) {
    const r = [];
    let linha = "";
    const recuo = (/^ +/.exec(txt) || [""])[0];
    txt.trim().split(/\s+/).forEach((p) => {
      while (p.length > n - recuo.length) { if (linha) { r.push(recuo + linha); linha = ""; } r.push(recuo + p.slice(0, n - recuo.length)); p = p.slice(n - recuo.length); }
      if (linha && recuo.length + linha.length + 1 + p.length > n) { r.push(recuo + linha); linha = p; } else linha += (linha ? " " : "") + p;
    });
    if (linha || !r.length) r.push(recuo + linha);
    return r;
  }
  function emTexto(l, n) {
    if (l.logo || l.barras) return [];
    if (l.fio || l.corte) return [(l.corte ? "- " : "-").repeat(n).slice(0, n)];
    if (l.e == null) return quebrar(U.semAcento(l.t || ""), n);
    const d = U.semAcento(l.d), partes = quebrar(U.semAcento(l.e), Math.max(8, n - d.length - 1)), fim = partes.pop();
    return partes.concat(fim + " ".repeat(Math.max(1, n - fim.length - d.length)) + d);
  }
  /* "g: 1" é a letra dupla do cupom; de 2 em diante, quantas vezes ela aumenta */
  const vezes = (l) => (l.g === 1 ? 2 : l.g || 1);
  const texto = (linhas, largura) => linhas.filter((l) => !l.logo && !l.barras).map((l) => emTexto(l, Math.floor(COLUNAS[largura] / vezes(l))).join("\n")).join("\n");
  /* a própria impressora desenha as barras, com os números embaixo */
  function barrasEscpos(c) {
    const tipo = { "EAN-13": 67, "EAN-8": 68 }[c.tipo] || 73, dados = Array.from((tipo === 73 ? "{B" : "") + (c.texto.length === 12 ? "0" : "") + c.texto, (x) => x.charCodeAt(0));
    return [0x1b, 0x61, 1, 0x1d, 0x68, 70, 0x1d, 0x77, 2, 0x1d, 0x48, 2, 0x1d, 0x6b, tipo, dados.length].concat(dados, 0x0a);
  }
  /* op.pontos: a logo já em preto e branco, de P.logo.pontos */
  function escpos(linhas, op) {
    const b = [0x1b, 0x40];
    linhas.forEach((l, k) => {
      if (l.logo) {
        const i = op.pontos;
        if (!i) return;
        b.push(0x1b, 0x61, 1);
        /* em faixas de 64 linhas: impressora simples não guarda a imagem inteira na memória */
        for (let y = 0; y < i.altura; y += 64) { const n = Math.min(64, i.altura - y); b.push(0x1d, 0x76, 0x30, 0, i.bytes & 255, i.bytes >> 8, n & 255, n >> 8); i.dados.subarray(y * i.bytes, (y + n) * i.bytes).forEach((x) => b.push(x)); }
        b.push(0x0a);
        return;
      }
      if (l.barras) { barrasEscpos(l.barras).forEach((x) => b.push(x)); return; }
      const n = vezes(l);
      b.push(0x1b, 0x61, l.c ? 1 : 0, 0x1b, 0x45, l.f ? 1 : 0, 0x1d, 0x21, (n - 1) * 17);
      if (l.inverso) b.push(0x1d, 0x42, 1);
      emTexto(l, Math.floor(COLUNAS[op.largura] / n)).forEach((s) => { if (l.inverso) s = " " + s + " "; for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i)); b.push(0x0a); });
      if (l.inverso) b.push(0x1d, 0x42, 0);
      if (l.corte) { b.push(0x0a, 0x0a); if (op.corte && k < linhas.length - 1) b.push(0x1d, 0x56, 0x42, 0); }
    });
    b.push(0x1d, 0x21, 0, 0x1b, 0x45, 0, 0x1b, 0x61, 0, 0x1b, 0x64, op.corte ? 3 : 4);
    if (op.corte) b.push(0x1d, 0x56, 0x42, 0);
    if (op.gaveta) b.push(0x1b, 0x70, 0, 0x19, 0xfa);
    return new Uint8Array(b);
  }

  /* Cabo USB que cria porta COM e impressora Bluetooth pareada, no Chrome e no Edge */
  async function porta(escolher) {
    if (!navigator.serial) throw new Error("Este navegador não conversa direto com a impressora. Use o Chrome ou o Edge, ou mude para a janela de impressão do sistema.");
    const ja = escolher ? [] : await navigator.serial.getPorts();
    return ja[0] || navigator.serial.requestPort();
  }
  async function pelaPorta(bytes, op) {
    const p = await porta();
    await p.open({ baudRate: Number(op.velocidade) || 9600 });
    try {
      const w = p.writable.getWriter();
      for (let i = 0; i < bytes.length; i += 256) await w.write(bytes.slice(i, i + 256));
      await w.close();
    } finally {
      await p.close();
    }
  }
  /* Aplicativo RawBT, no Android: recebe os bytes e fala com a impressora Bluetooth, USB ou de rede */
  function peloRawbt(bytes) {
    let s = "";
    bytes.forEach((x) => { s += String.fromCharCode(x); });
    location.href = "intent:base64," + btoa(s) + "#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;";
  }

  const opcoes = () => Object.assign({}, PADRAO, P.app.prefs.impressao);
  async function imprimir(linhas, dinheiro) {
    const op = opcoes();
    if (op.modo === "sistema") { await pelaJanela(linhas, op.largura); return; }
    const logo = op.logo !== "nao" && (linhas.find((l) => l.logo) || {}).logo;
    const pontos = logo ? await P.logo.pontos(logo, LOGO[op.largura][0], LOGO[op.largura][1]).catch(() => null) : null; // sem a logo o cupom sai do mesmo jeito, com o nome
    const bytes = escpos(comLogo(linhas, pontos ? op.logo : "nao"), Object.assign({}, op, { gaveta: op.gaveta && !!dinheiro, pontos }));
    if (op.modo === "rawbt") peloRawbt(bytes);
    else {
      try { await pelaPorta(bytes, op); } catch (e) {
        if (e.name === "NotFoundError") throw new Error("Nenhuma impressora escolhida.");
        if (e.name === "NetworkError" || e.name === "InvalidStateError") throw new Error("A impressora não respondeu. Confira se está ligada, pareada e livre de outro programa.");
        throw e;
      }
    }
  }
  const venda = (v, op) => imprimir(cupom(v, P.app.D.est.config, op), !(op && op.segunda) && v.pagamentos.some((p) => p.tipo === "Dinheiro"));
  const caixa = (c, r) => imprimir(fechamento(c, r, P.app.D.est.config));
  const retirada = (c, m) => imprimir(sangria(c, m, P.app.D.est.config));

  P.impressao = { PADRAO, cupom, fechamento, teste, comanda: encomenda, listaParaFazer: paraFazer, encomenda: (e) => imprimir(encomenda(e, P.app.D.est.config)), paraFazer: (dia, lista) => imprimir(paraFazer(dia, lista)), folhaCupom, texto, escpos, porta, opcoes, imprimir, venda, caixa, comprovante: sangria, sangria: retirada, relatorio, letras, etiqueta, etiquetas, naBobina, dizeres, TAMANHOS, comLogo };
})((globalThis.Padaria = globalThis.Padaria || {}));
