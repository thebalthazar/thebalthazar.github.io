/* Padaria: peças que mais de uma tela usa. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui;
  const { h, trocar, icone, aviso, dialogo, campo } = ui;
  P.telas = P.telas || {};

  const SIMBOLO = { Dinheiro: "banknote", Pix: "qr-code", "Cartão": "credit-card", Vale: "ticket", Fiado: "notebook-pen", Outro: "wallet" };
  const formasAtivas = () => P.app.D.est.formas.filter((f) => f.ativa);

  /* ---------------- procurar produto ---------------- */

  /* Código exato primeiro, depois nome que começa igual, palavra que começa igual, pedaço do nome */
  function procurar(produtos, termo, procura) {
    const t = U.normalizar(termo);
    if (!t) return [];
    const partes = t.split(" ");
    const nota = (p) => {
      const nome = U.normalizar(p.nome), cod = U.normalizar(p.codigo);
      if (cod === t || (p.barras && p.barras === t)) return 100;
      if (nome.indexOf(t) === 0) return 80;
      const palavras = nome.split(" ");
      if (partes.every((x) => palavras.some((w) => w.indexOf(x) === 0))) return 60;
      if (partes.every((x) => nome.indexOf(x) >= 0)) return 40;
      if (cod.indexOf(t) === 0) return 30;
      const resto = U.normalizar(p.descricao + " " + p.categoria);
      return partes.every((x) => resto.indexOf(x) >= 0) ? 10 : 0;
    };
    const vezes = (p) => (procura && procura.get(p.id)) || 0;
    return produtos.map((p) => ({ p, nota: nota(p) })).filter((x) => x.nota).sort((a, b) => b.nota - a.nota || vezes(b.p) - vezes(a.p) || a.p.nome.localeCompare(b.p.nome, "pt-BR")).map((x) => x.p);
  }

  /* Campo de busca com lista embaixo: setas e Enter escolhem. op: produtos(), aoEscolher(p), nota(p), rotulo */
  function buscaProduto(op) {
    const id = ui.novoNome("lista"), lista = h("div", { class: "resultados", id, role: "listbox", hidden: true });
    let achados = [], marcado = 0;
    const e = h("input", { type: "search", placeholder: op.dica || "Nome, código ou código de barras", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-expanded": "false", "aria-controls": id, "aria-label": op.rotulo || "Buscar produto" });
    const escolher = (p) => { e.value = ""; desenhar(); op.aoEscolher(p); };
    const marcar = (k) => { marcado = k; Array.from(lista.children).forEach((b, i) => { b.classList.toggle("marcado", i === k); b.setAttribute("aria-selected", String(i === k)); if (i === k) b.scrollIntoView({ block: "nearest" }); }); };
    const desenhar = () => {
      achados = procurar(op.produtos(), e.value).slice(0, 12);
      lista.hidden = !e.value.trim();
      e.setAttribute("aria-expanded", String(!lista.hidden));
      trocar(lista, achados.length ? achados.map((p) => h("button", { type: "button", role: "option", tabindex: "-1", onclick: () => escolher(p) }, h("span", null, p.nome), h("span", null, op.nota ? op.nota(p) : p.codigo))) : h("p", { class: "vazio" }, "Nada encontrado."));
      if (achados.length) marcar(0);
    };
    e.addEventListener("input", desenhar);
    e.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); if (e.value.trim() && achados[marcado]) escolher(achados[marcado]); }
      else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (achados.length) marcar((marcado + (ev.key === "ArrowDown" ? 1 : -1) + achados.length) % achados.length); }
      else if (ev.key === "Escape" && e.value) { ev.preventDefault(); ev.stopPropagation(); e.value = ""; desenhar(); }
    });
    const caixa = h("div", null, h("div", { class: "busca" }, icone("search"), e), lista);
    caixa.entrada = e;
    return caixa;
  }

  /* ---------------- venda registrada ---------------- */

  const comoPagou = (v) => U.juntar(Array.from(new Set(v.pagamentos.map((p) => p.forma)))) || "Sem cobrança";

  async function verVenda(id) {
    const A = P.app, D = A.D, v = await D.venda(id);
    if (!v) { aviso("Não encontrei essa venda neste aparelho.", { tipo: "alerta" }); return; }
    const linha = (e, d, classe) => h("div", { class: ["conta", classe] }, h("span", null, e), h("span", null, d));
    const cancelada = v.situacao === "cancelada";
    const r = await dialogo({
      titulo: "Venda " + v.numero, sub: [U.dataHora(v.data), v.operador, v.aparelho].filter(Boolean).join(", "),
      corpo: h("div", { class: "prosa" },
        cancelada && h("p", { class: "recado recado-critico" }, icone("circle-alert"), h("span", null, "Cancelada em " + U.dataHora(v.cancelada.data) + (v.cancelada.operador ? " por " + v.cancelada.operador : "") + (v.cancelada.motivo ? ". Motivo: " + v.cancelada.motivo : "") + ".")),
        h("ul", { class: "lista-linhas" }, v.itens.map((i) => h("li", null, h("div", null, h("strong", null, i.nome), h("small", null, U.qtd(i.qtd, i.un) + " × " + U.dinheiro(i.preco) + (i.desc > 0 ? ", desconto de " + U.dinheiro(i.desc) : ""))), h("span", { class: "forte" }, U.dinheiro(i.total))))),
        h("div", null,
          v.desconto > 0 && [linha("Subtotal", U.dinheiro(v.subtotal)), linha("Descontos", U.dinheiro(-v.desconto))],
          linha("Total", h("strong", null, U.dinheiro(v.total)), "forte"),
          v.pagamentos.map((p) => linha(p.forma + (p.cliente ? " de " + p.cliente : ""), U.dinheiro(p.valor))),
          v.troco > 0 && linha("Troco para " + U.dinheiro(v.recebido), U.dinheiro(v.troco)),
          A.gerencia() && v.total > v.semCusto && linha("Lucro bruto", U.dinheiro(U.r2(v.total - v.semCusto - v.custo)) + " (" + U.pct(R.margem(v.total - v.semCusto, v.custo)) + ")", "fraco"),
          v.liberada && linha("Margem mínima", "liberada pela gerência", "fraco"))),
      acoes: [!cancelada && { texto: "Cancelar venda", icone: "undo-2", valor: "cancelar" }, { texto: "Imprimir", icone: "printer", valor: "imprimir" }, { texto: "Fechar", principal: true, valor: "" }].filter(Boolean),
    });
    if (r === "imprimir") await P.impressao.venda(v, { segunda: true });
    if (r === "cancelar") await cancelarVenda(v);
  }

  async function cancelarVenda(v) {
    const A = P.app, outro = A.D.caixaDeOutro(v);
    if (outro) {
      await dialogo({ titulo: "Cancele pelo outro aparelho", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, h("p", null, "Esta venda foi paga em dinheiro no caixa de “" + outro.aparelho + "”, que ainda está aberto. O dinheiro está naquela gaveta."), h("p", null, "Cancele por lá. Se aquele aparelho não está mais em uso, feche antes o caixa dele, na tela Caixa.")), acoes: [{ texto: "Entendi", principal: true }] });
      return false;
    }
    if (!(await A.autorizar("Cancelar a venda " + v.numero + " precisa da gerência."))) return false;
    const motivo = ui.sugestoes({ placeholder: "Escolha ou escreva" }, ["Erro no registro", "Cliente desistiu", "Produto com problema", "Pagamento não aprovado"]);
    /* o que o cliente já pagou, na hora ou depois, quando era fiado */
    const fiado = Array.from(A.D.est.financeiro.values()).filter((l) => l.origem === "fiado:" + v.id && l.tipo === "Entrada"), pagou = new Map();
    v.pagamentos.filter((p) => p.tipo !== "Fiado" && p.valor > 0).concat(fiado.filter((l) => l.pago)).forEach((p) => pagou.set(p.forma, U.r2((pagou.get(p.forma) || 0) + p.valor)));
    const devolver = Array.from(pagou).map((x) => U.dinheiro(x[1]) + " em " + (x[0] || "dinheiro").toLowerCase()), deve = U.soma(fiado.filter((l) => !l.pago), (l) => l.valor);
    const ok = await dialogo({
      titulo: "Cancelar a venda " + v.numero + "?", classe: "dialogo-pequeno",
      corpo: h("div", { class: "prosa" }, h("p", null, "Os itens voltam para o estoque e a venda sai dos relatórios. O registro continua guardado como cancelado."),
        devolver.length > 0 && h("p", { class: "recado recado-alerta" }, icone("coins"), h("span", null, "Devolva ao cliente " + U.juntar(devolver) + "." + (v.pagamentos.some((p) => p.tipo === "Cartão" || p.tipo === "Vale") ? " Cartão precisa de estorno na maquininha." : ""))),
        deve > 0 && h("p", null, "O fiado de " + U.dinheiro(deve) + " deixa de ser cobrado."), campo("Motivo", motivo)),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Cancelar venda", tipo: "perigo", principal: true, ao: async () => { await A.D.cancelarVenda(v.id, { motivo: motivo.ler(), operador: A.operador() }); return true; } }],
    });
    if (ok) aviso("Venda " + v.numero + " cancelada. O estoque foi devolvido.");
    return !!ok;
  }

  function tabelaVendas(vendas, op) {
    return ui.tabela(Object.assign({
      legenda: "Vendas", linhas: vendas, aoClicar: (v) => verVenda(v.id).catch(ui.erro), classe: (v) => v.situacao === "cancelada" && "linha-cancelada",
      colunas: [
        { t: "Venda", v: (v) => [v.numero, h("small", null, op && op.comData ? U.dataHora(v.data) : U.hora(v.data))] },
        { t: "Itens", so: "medio", v: (v) => U.juntar(v.itens.slice(0, 2).map((i) => i.nome)) + (v.itens.length > 2 ? " e mais " + (v.itens.length - 2) : "") },
        { t: "Pagamento", v: (v) => (v.situacao === "cancelada" ? ui.selo("Cancelada", "critico") : comoPagou(v)) },
        { t: "Total", n: true, v: (v) => h("span", { class: "riscar" }, U.dinheiro(v.total)) },
      ],
    }, op));
  }
  async function ultimasVendas() {
    const vendas = await P.app.D.ultimasVendas(30);
    await dialogo({ titulo: "Últimas vendas", sub: "Toque em uma venda para ver, imprimir de novo ou cancelar.", classe: "dialogo-largo", foco: ".botao-icone",
      corpo: ({ fechar }) => tabelaVendas(vendas, { comData: true, vazio: "Nenhuma venda registrada ainda.", aoClicar: (v) => { fechar(); verVenda(v.id).catch(ui.erro); } }) });
  }

  /* ---------------- caixa ---------------- */

  async function abrirCaixa() {
    const D = P.app.D;
    const caixas = Array.from(D.est.caixas.values()).sort((a, b) => (a.abertura < b.abertura ? 1 : -1));
    const antes = caixas.find((c) => c.aparelhoId === D.aparelho.id && c.fechamento);
    const fundo = ui.dinheiro({ valor: 0 });
    const quem = ui.sugestoes({ value: (antes && antes.operador) || "" }, caixas.map((c) => c.operador));
    const r = await dialogo({
      titulo: "Abrir o caixa", sub: "Conte o dinheiro que já está na gaveta para dar troco.", classe: "dialogo-pequeno", foco: fundo.entrada,
      corpo: h("div", { class: "campos" }, campo("Fundo de troco", fundo, { ajuda: antes ? "No último fechamento havia " + U.dinheiro(antes.contado) + " na gaveta." : "Pode ser zero." }), campo("Quem está no caixa", quem, { opcional: true })),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Abrir caixa", principal: true, ao: async () => {
        const v = fundo.ler();
        if (v != null && v < 0) throw new Error("O fundo de troco não pode ser negativo.");
        await D.abrirCaixa(v || 0, quem.ler());
        return true;
      } }],
    });
    return !!r;
  }

  /* ---------------- fiado por cliente ---------------- */
  function fiados() {
    const m = new Map();
    P.app.D.est.financeiro.forEach((l) => {
      if (l.pago || l.tipo !== "Entrada" || !/^fiado:/.test(l.origem || "")) return;
      const nome = (/^Fiado de (.+), venda /.exec(l.descricao) || [0, l.descricao])[1], k = U.normalizar(nome);
      if (!m.has(k)) m.set(k, { nome, total: 0, contas: [] });
      const g = m.get(k);
      g.total = U.r2(g.total + l.valor);
      g.contas.push(l);
    });
    const lista = Array.from(m.values());
    lista.forEach((g) => g.contas.sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1)));
    return lista.sort((a, b) => b.total - a.total);
  }
  /* Quem já comprou fiado, para o nome sair sempre igual */
  function clientesFiado() {
    const m = new Map();
    P.app.D.est.financeiro.forEach((l) => { const x = /^Fiado de (.+), venda /.exec(l.descricao || ""); if (x) m.set(U.normalizar(x[1]), x[1]); });
    return Array.from(m.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  /* QR code em SVG, com a margem branca que a câmera precisa */
  P.qr = function (txt) {
    const q = qrcode(0, "M");
    q.addData(txt);
    q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z";
    return h("svg", { viewBox: "0 0 " + (n + 8) + " " + (n + 8), role: "img", "aria-label": "QR code", "shape-rendering": "crispEdges" }, h("rect", { width: n + 8, height: n + 8, fill: "#fff" }), h("path", { d, fill: "#000" }));
  };

  P.comum = { SIMBOLO, formasAtivas, procurar, buscaProduto, comoPagou, verVenda, cancelarVenda, tabelaVendas, ultimasVendas, abrirCaixa, fiados, clientesFiado };
})((globalThis.Padaria = globalThis.Padaria || {}));
