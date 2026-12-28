/* Padaria: impressão.
   O cupom é uma lista de linhas simples. A mesma lista vira papel pela janela de impressão
   do sistema ou comandos ESC/POS, que é a língua das impressoras térmicas. */
(function (P) {
  "use strict";
  const U = P.util;
  const { h, trocar } = P.ui;
  const COLUNAS = { 58: 32, 80: 48 };
  const PADRAO = { modo: "sistema", largura: 80, automatica: false, corte: true, gaveta: false, velocidade: 9600 };

  /* ---------------- modelos: { t: texto, c: no centro, f: forte, g: grande } ou { e: esquerda, d: direita } ou { fio } ---------------- */
  const fio = { fio: 1 };
  const comQtd = (i) => (U.fracionada(i.un) ? U.qtd(i.qtd, i.un) : U.saldo(i.qtd, i.un)) + " x " + U.valor(i.preco);

  function topo(cfg) {
    const contato = [cfg.telefone && "Tel. " + cfg.telefone, cfg.cnpj && "CNPJ " + cfg.cnpj].filter(Boolean);
    return [{ t: cfg.nome || "Padaria", c: 1, f: 1, g: 1 }].concat(cfg.endereco ? { t: cfg.endereco, c: 1 } : [], contato.map((t) => ({ t, c: 1 })));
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
    if (v.troco > 0) l.push({ e: "Recebido em dinheiro", d: U.valor(v.recebido) }, { e: "Troco", d: U.valor(v.troco), f: 1 });
    const fiado = v.pagamentos.find((p) => p.tipo === "Fiado");
    if (fiado) l.push(fio, { t: "Fiado de " + (fiado.cliente || v.cliente) + ", a receber em " + U.dataBR(fiado.recebe) }, { t: "" }, { t: "" }, { t: "Assinatura: ".padEnd(30, "_") });
    l.push(fio);
    if (cfg.rodape) l.push({ t: cfg.rodape, c: 1 });
    l.push({ t: "Não é documento fiscal", c: 1 });
    return l;
  }
  function fechamento(c, r, cfg) {
    const l = topo(cfg), vale = (e, d, op) => l.push(Object.assign({ e, d: U.valor(d) }, op));
    l.push(fio, { t: c.fechamento ? "FECHAMENTO DE CAIXA" : "CAIXA ABERTO, PARCIAL", c: 1, f: 1 }, { e: "Aparelho", d: c.aparelho });
    if (c.operador) l.push({ e: "Atendimento", d: c.operador });
    l.push({ e: "Abertura", d: U.dataHora(c.abertura) });
    if (c.fechamento) l.push({ e: "Fechamento", d: U.dataHora(c.fechamento) });
    l.push(fio, { t: U.plural(r.n, "venda", "vendas"), f: 1 });
    r.formas.forEach((f) => vale(f.nome + " (" + f.n + ")", f.valor));
    vale("Total vendido", r.total, { f: 1 });
    l.push(fio, { t: "Dinheiro na gaveta", f: 1 });
    vale("Fundo de troco", c.fundo);
    vale("Vendas em dinheiro", r.dinheiro);
    if (r.suprimentos) vale("Suprimentos", r.suprimentos);
    if (r.recebidos) vale("Contas recebidas", r.recebidos);
    if (r.sangrias) l.push({ e: "Sangrias", d: "-" + U.valor(r.sangrias) });
    if (r.pagos) l.push({ e: "Contas pagas", d: "-" + U.valor(r.pagos) });
    vale("Esperado", c.fechamento ? c.esperado : r.esperado, { f: 1 });
    if (c.fechamento) { vale("Contado", c.contado, { f: 1 }); vale(c.diferenca < 0 ? "Falta" : c.diferenca > 0 ? "Sobra" : "Diferença", Math.abs(c.diferenca), { f: 1 }); }
    (c.movs || []).map((m) => [U.hora(m.data) + " " + m.tipo, m.valor, m.motivo]).concat((r.contas || []).map((x) => [x.tipo === "Entrada" ? "Conta recebida" : "Conta paga", x.valor, x.descricao]))
      .forEach((m, k) => { if (!k) l.push(fio); l.push({ e: m[0], d: U.valor(m[1]) }); if (m[2]) l.push({ t: "  " + m[2] }); });
    if (c.obs) l.push(fio, { t: "Obs.: " + c.obs });
    l.push(fio, { t: "Impresso em " + U.dataHora(U.agora()), c: 1 });
    return l;
  }
  const teste = (cfg) => topo(cfg).concat(fio, { t: "Teste de impressão", c: 1, f: 1 }, { t: "ção, é, ã, R$ 1.234,56" }, { e: "Esquerda", d: "Direita" }, { e: "TOTAL", d: "R$ 9,90", f: 1, g: 1 }, fio, { t: "Se as duas pontas da linha acima couberam no papel, a largura está certa.", c: 1 });

  /* ---------------- papel pela janela do sistema ---------------- */
  function folhaCupom(linhas, largura) {
    return h("div", { class: "cupom cupom-" + largura }, linhas.map((l) => {
      if (l.fio) return h("hr");
      const classe = [l.c && "centro", l.f && "forte", l.g && "grande"];
      return l.e != null ? h("p", { class: ["par"].concat(classe) }, h("span", null, l.e.trim()), h("span", null, l.d)) : h("p", { class: classe }, l.t || "\u00a0");
    }));
  }
  let regra = null;
  function pagina(css) {
    if (!regra) { regra = new CSSStyleSheet(); document.adoptedStyleSheets = document.adoptedStyleSheets.concat(regra); }
    regra.replaceSync("@page { " + css + " }");
  }
  function imprimirNo(no, css) {
    const area = document.getElementById("impressao");
    trocar(area, no);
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

  /* Relatório em folha A4. blocos: nós já montados */
  function relatorio(d) {
    const cfg = P.app.D.est.config;
    imprimirNo(h("div", { class: "folha" }, h("header", null, h("div", null, h("p", { class: "folha-casa" }, cfg.nome || "Padaria"), h("h1", null, d.titulo)), h("p", null, d.periodo, h("br"), "Impresso em " + U.dataHora(U.agora()))), d.blocos),
      'size: A4; margin: 13mm 12mm 16mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt sans-serif; color: #6b5a4f; }');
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
    if (l.fio) return ["-".repeat(n)];
    if (l.e == null) return quebrar(U.semAcento(l.t || ""), n);
    const d = U.semAcento(l.d), partes = quebrar(U.semAcento(l.e), Math.max(8, n - d.length - 1)), fim = partes.pop();
    return partes.concat(fim + " ".repeat(Math.max(1, n - fim.length - d.length)) + d);
  }
  const texto = (linhas, largura) => linhas.map((l) => emTexto(l, l.g ? COLUNAS[largura] / 2 : COLUNAS[largura]).join("\n")).join("\n");
  function escpos(linhas, op) {
    const b = [0x1b, 0x40];
    linhas.forEach((l) => {
      b.push(0x1b, 0x61, l.c ? 1 : 0, 0x1b, 0x45, l.f ? 1 : 0, 0x1d, 0x21, l.g ? 0x11 : 0);
      emTexto(l, l.g ? COLUNAS[op.largura] / 2 : COLUNAS[op.largura]).forEach((s) => { for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i)); b.push(0x0a); });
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
    if (op.modo === "sistema") { pelaJanela(linhas, op.largura); return; }
    const bytes = escpos(linhas, Object.assign({}, op, { gaveta: op.gaveta && !!dinheiro }));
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

  P.impressao = { PADRAO, cupom, fechamento, teste, folhaCupom, texto, escpos, porta, opcoes, imprimir, venda, caixa, relatorio };
})((globalThis.Padaria = globalThis.Padaria || {}));
