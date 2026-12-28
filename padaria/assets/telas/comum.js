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
        cancelada && h("p", { class: "recado recado-critico" }, icone("circle-alert"), h("span", null, "Cancelada em " + U.dataHora(v.cancelada.data) + (v.cancelada.operador ? " por " + v.cancelada.operador : "") + (v.cancelada.liberou ? ", com autorização de " + v.cancelada.liberou : "") + (v.cancelada.motivo ? ". Motivo: " + v.cancelada.motivo : "") + ".")),
        h("ul", { class: "lista-linhas" }, v.itens.map((i) => h("li", null, h("div", null, h("strong", null, i.nome), h("small", null, U.qtd(i.qtd, i.un) + " × " + U.dinheiro(i.preco) + (i.desc > 0 ? ", desconto de " + U.dinheiro(i.desc) : ""))), h("span", { class: "forte" }, U.dinheiro(i.total))))),
        h("div", null,
          v.desconto > 0 && [linha("Subtotal", U.dinheiro(v.subtotal)), linha("Descontos", U.dinheiro(-v.desconto))],
          linha("Total", h("strong", null, U.dinheiro(v.total)), "forte"),
          v.pagamentos.map((p) => linha(p.forma + (p.cliente ? " de " + p.cliente : ""), U.dinheiro(p.valor))),
          v.troco > 0 && linha("Troco para " + U.dinheiro(v.recebido), U.dinheiro(v.troco)),
          A.adm() && v.total > v.semCusto && linha("Lucro bruto", U.dinheiro(U.r2(v.total - v.semCusto - v.custo)) + " (" + U.pct(R.margem(v.total - v.semCusto, v.custo)) + ")", "fraco"),
          v.semAutorizacao && linha("Abaixo da margem", "sem autorização", "negativo"),
          v.liberada && linha("Abaixo da margem", "autorizada" + (v.liberadaPor ? " por " + v.liberadaPor : ""), "fraco"))),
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
    const liberou = await A.autorizar("Cancelar a venda " + v.numero + ", de " + U.dinheiro(v.total) + ".");
    if (!liberou) return false;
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
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Cancelar venda", tipo: "perigo", principal: true, ao: async () => { await A.D.cancelarVenda(v.id, { motivo: motivo.ler() }, liberou); return true; } }],
    });
    if (ok) aviso("Venda " + v.numero + " cancelada. O estoque foi devolvido.");
    return !!ok;
  }

  function tabelaVendas(vendas, op) {
    return ui.tabela(Object.assign({
      legenda: "Vendas", linhas: vendas, aoClicar: (v) => verVenda(v.id).catch(ui.erro), classe: (v) => v.situacao === "cancelada" && "linha-cancelada",
      colunas: [
        { t: "Venda", v: (v) => [v.numero, h("small", null, op && op.comData ? U.dataHora(v.data) : U.hora(v.data))] },
        { t: "Itens", so: "medio", v: (v) => U.resumir(v.itens.map((i) => i.nome), 2) },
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

  /* ---------------- histórico de alterações ---------------- */

  /* O registro guarda a ação em uma palavra, do jeito que a planilha mostra. Aqui ela vira frase: "mudou Pão francês". */
  const FEITO = {
    Produto: { Criou: "cadastrou", Mudou: "mudou", Excluiu: "excluiu" },
    Estoque: { Compra: "lançou compra de", "Produção": "lançou produção de", Perda: "lançou perda de", Contagem: "contou", "Saldo inicial": "informou o saldo de", "Acertou o saldo": "acertou o saldo de" },
    Conta: { Criou: "lançou", "Lançou": "lançou", Mudou: "mudou a conta", Excluiu: "excluiu a conta", Pagou: "pagou", Recebeu: "recebeu" },
    Caixa: { Abriu: "abriu o caixa", Fechou: "fechou o caixa", Sangria: "retirou dinheiro da gaveta", Suprimento: "colocou dinheiro na gaveta" },
    Venda: { Vendeu: "fez a venda", Cancelou: "cancelou a venda", "Vendeu abaixo da margem": "vendeu abaixo da margem na venda" },
    "Usuário": { Criou: "criou o acesso de", Mudou: "mudou o acesso de", "Deu código novo": "deu código novo a", "Trocou a senha": "trocou a senha de", "Recuperou o acesso": "recuperou o acesso de", "Gerou código de recuperação": "gerou código de recuperação para" },
    Ajustes: { Mudou: "mudou" }, Dados: { Enviou: "enviou", Restaurou: "restaurou" },
  };
  const DE_SI = { Mudou: "mudou o próprio cadastro", "Trocou a senha": "trocou a própria senha", "Recuperou o acesso": "recuperou o próprio acesso", "Gerou código de recuperação": "gerou código de recuperação" };
  const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  /* [o que fez, em quê] */
  function feito(r) {
    if (r.tipo === "Usuário" && r.quem && r.quem === r.alvo && DE_SI[r.acao]) return [DE_SI[r.acao], ""];
    const verbo = (FEITO[r.tipo] || {})[r.acao] || minuscula(r.acao || "mexeu em");
    if (r.tipo === "Caixa") return [verbo, ""];
    if (r.tipo === "Ajustes") return [verbo + (r.sobre ? "" : " os ajustes"), r.sobre ? minuscula(r.sobre) : ""];
    return [verbo, r.tipo === "Dados" ? minuscula(r.sobre || "") : r.tipo === "Venda" ? junto(r.sobre) : r.sobre];
  }
  /* valor curto não se parte no fim da linha: "R$ 5,00", "12 un", "A-0036" */
  const junto = (t) => (t && t.length < 18 ? t.replace(/ /g, "\u00a0").replace(/-/g, "\u2011") : t);
  const frase = (mudou) => R.ACESSO.frase(mudou.map((m) => [m[0], junto(m[1]), junto(m[2])])).replace(/ → /g, "\u00a0→\u00a0");
  const antesDepois = (m) => h("li", null, h("span", null, m[0]), " ", m[1] && h("s", null, junto(m[1])), m[1] && " → ", h("b", null, junto(m[2]) || "vazio"));
  /* op: limite de itens à mostra; mesmo: o assunto é sempre o mesmo e não precisa se repetir; dia: mostra a data junto da hora; aparelho: diz em qual foi */
  /* sem nome é o que foi feito antes de haver usuários, ou na tela de entrada */
  const nomeDe = (r) => r.nome || "Sem login";
  function linhaAlteracao(r, op) {
    const [verbo, sobre] = feito(r), limite = op.limite || 4, lista = h("ul", { class: "mudou" }, r.mudou.slice(0, limite).map(antesDepois)), resto = r.mudou.length - limite;
    if (resto > 0) ui.por(lista, [h("li", null, h("button", { type: "button", class: "elo", onclick: (e) => { e.currentTarget.parentNode.remove(); ui.por(lista, r.mudou.slice(limite).map(antesDepois)); } }, "e mais " + resto))]);
    const pe = [r.liberou && "Autorizado por " + r.liberou, r.nome === "Planilha" ? "Digitado direto na planilha" : op.aparelho && r.aparelho].filter(Boolean).join(" · ");
    return h("li", null, h("time", { datetime: r.data }, op.dia ? [U.dataBR(r.data), h("small", null, U.hora(r.data))] : U.hora(r.data)),
      h("div", null, h("p", null, h("strong", null, nomeDe(r)), " " + verbo, sobre && !op.mesmo ? [" ", h("strong", null, sobre)] : null), r.mudou.length > 0 && lista, pe && h("small", null, pe)));
  }
  /* Com um aparelho só, dizer o nome dele em toda linha é ruído */
  const variosAparelhos = (registros) => new Set(registros.map((r) => r.aparelho).filter((a) => a && a !== "Planilha")).size > 1;
  const listaAlteracoes = (registros, op) => h("ul", { class: "alteracoes" }, registros.map((r) => linhaAlteracao(r, op || {})));
  /* O que já mudou em um produto, uma conta ou uma pessoa. Só busca quando alguém abre. */
  function historicoDe(alvo, titulo) {
    const lugar = h("div"), caixa = h("details", { class: "historico" }, h("summary", null, icone("history"), titulo || "Histórico"), lugar);
    caixa.addEventListener("toggle", ui.acao(async () => {
      if (!caixa.open || lugar.firstChild) return;
      const lista = (await P.app.D.alteracoesDe(alvo)).sort((a, b) => (a.data < b.data ? 1 : -1));
      trocar(lugar, lista.length ? listaAlteracoes(lista.slice(0, 60), { mesmo: true, dia: true, aparelho: variosAparelhos(lista) }) : h("p", { class: "fraco" }, "Nenhuma mudança registrada ainda."));
    }));
    return caixa;
  }

  /* ---------------- caixa ---------------- */

  async function abrirCaixa() {
    const D = P.app.D;
    const caixas = Array.from(D.est.caixas.values()).sort((a, b) => (a.abertura < b.abertura ? 1 : -1));
    const antes = caixas.find((c) => c.aparelhoId === D.aparelho.id && c.fechamento);
    const fundo = ui.dinheiro({ valor: 0 });
    const r = await dialogo({
      titulo: "Abrir o caixa", sub: "Conte o dinheiro que já está na gaveta para dar troco. O caixa fica em nome de " + D.sessao.nome + ".", classe: "dialogo-pequeno", foco: fundo.entrada,
      corpo: campo("Fundo de troco", fundo, { ajuda: antes ? "No último fechamento havia " + U.dinheiro(antes.contado) + " na gaveta." : "Pode ser zero." }),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Abrir caixa", principal: true, ao: async () => {
        const v = fundo.ler();
        if (v != null && v < 0) throw new Error("O fundo de troco não pode ser negativo.");
        await D.abrirCaixa(v || 0);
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

  P.comum = { SIMBOLO, formasAtivas, procurar, buscaProduto, comoPagou, verVenda, cancelarVenda, tabelaVendas, ultimasVendas, abrirCaixa, fiados, clientesFiado, feito, frase, nomeDe, variosAparelhos, listaAlteracoes, historicoDe };
})((globalThis.Padaria = globalThis.Padaria || {}));
