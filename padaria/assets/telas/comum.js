/* Padaria: peças que mais de uma tela usa. */
(function (P) {
  "use strict";
  const U = P.util, R = P.regras, ui = P.ui;
  const { h, trocar, icone, aviso, dialogo, campo, botao } = ui;
  P.telas = P.telas || {};

  const SIMBOLO = { Dinheiro: "banknote", Pix: "qr-code", "Cartão": "credit-card", Vale: "ticket", Fiado: "notebook-pen", Sinal: "calendar-clock", Outro: "wallet" };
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
    const e = h("input", { type: "search", placeholder: op.dica || "Nome, código ou código de barras", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-expanded": "false", "aria-controls": id, "aria-label": op.rotulo || "Buscar produto", "data-leitor": "" });
    const escolher = (p) => { e.value = ""; desenhar(); op.aoEscolher(p); };
    const marcar = (k) => { marcado = k; Array.from(lista.children).forEach((b, i) => { b.classList.toggle("marcado", i === k); b.setAttribute("aria-selected", String(i === k)); if (i === k) b.scrollIntoView({ block: "nearest" }); }); };
    const desenhar = () => {
      achados = procurar(op.produtos(), e.value).slice(0, 12);
      lista.hidden = !e.value.trim();
      e.setAttribute("aria-expanded", String(!lista.hidden));
      trocar(lista, achados.length ? achados.map((p) => h("button", { type: "button", role: "option", tabindex: "-1", onclick: () => escolher(p) }, h("span", null, p.nome), h("span", null, op.nota ? op.nota(p) : p.codigo))) : h("p", { class: "vazio" }, "Nada encontrado."));
      if (achados.length) marcar(0);
    };
    /* sem achar entre os que faltam, pode ser um que já está na lista: vai para o campo dele. Se não for, o texto fica marcado, e a próxima leitura o substitui */
    const semAchar = () => {
      const t = U.normalizar(e.value), p = Array.from(P.app.D.est.produtos.values()).find((x) => (x.barras && x.barras === t) || U.normalizar(x.codigo) === t || U.normalizar(x.nome) === t);
      const dele = p && (e.closest("dialog") || document).querySelector('[data-produto="' + p.id + '"]');
      if (dele) { e.value = ""; desenhar(); dele.focus(); dele.scrollIntoView({ block: "nearest" }); } else { e.focus(); e.select(); }
    };
    e.addEventListener("input", desenhar);
    e.addEventListener("leitor", (ev) => { e.value = ev.detail; desenhar(); if (achados.length) escolher(achados[0]); else semAchar(); });
    e.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const pronto = e.closest("dialog") && e.closest("dialog").querySelector(".dialogo-pe .botao-principal");
        if (!e.value.trim()) { if (pronto) pronto.focus(); } else if (achados[marcado]) escolher(achados[marcado]); else semAchar();
      }
      else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (achados.length) marcar((marcado + (ev.key === "ArrowDown" ? 1 : -1) + achados.length) % achados.length); }
      else if (ev.key === "Escape" && e.value) { ev.preventDefault(); ev.stopPropagation(); e.value = ""; desenhar(); }
    });
    const caixa = h("div", null, h("div", { class: "busca" }, icone("search"), e), lista);
    caixa.entrada = e;
    return caixa;
  }

  /* Em uma lista de quantidades, Enter passa para o próximo campo vazio e, no fim, volta à busca: quem lança dez produtos não
     pode gravar no primeiro. Na busca vazia, Enter vai para o botão que grava */
  function andarComEnter(lista, busca) {
    lista.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" || !ev.target.hasAttribute("data-numero")) return;
      ev.preventDefault();
      const campos = Array.from(lista.querySelectorAll("input[data-numero]"));
      (campos.slice(campos.indexOf(ev.target) + 1).find((x) => !x.value.trim()) || busca.entrada).focus();
    });
    return lista;
  }

  /* ---------------- venda registrada ---------------- */

  /* "50 Pão francês", "1,5 kg Pão de queijo" */
  const noMeio = (forma) => (/^pix/i.test(forma) ? forma : minuscula(forma)); // "em dinheiro", "em Pix"
  const quanto = (i) => U.saldo(i.qtd, i.un === "un" ? "" : i.un) + "\u00a0" + i.nome;
  const comoPagou = (v) => U.juntar(Array.from(new Set(v.pagamentos.map((p) => p.forma)))) || "Sem cobrança";

  async function verVenda(id) {
    const A = P.app, D = A.D, v = await D.venda(id);
    if (!v) { aviso("Não encontrei essa venda neste aparelho.", { tipo: "alerta" }); return; }
    const linha = (e, d, classe) => h("div", { class: ["conta", classe] }, h("span", null, e), h("span", null, d));
    const cancelada = v.situacao === "cancelada", pedido = v.encomenda && D.est.encomendas.get(v.encomenda), quemLiberou = v.liberadaPor ? " por " + v.liberadaPor : "";
    const r = await dialogo({
      titulo: "Venda " + v.numero, sub: [U.dataHora(v.data), v.operador, v.aparelho].filter(Boolean).join(", "), classe: "dialogo-ficha",
      corpo: h("div", { class: "prosa" },
        cancelada && h("p", { class: "recado recado-critico" }, icone("circle-alert"), h("span", null, "Cancelada em " + U.dataHora(v.cancelada.data) + (v.cancelada.operador ? " por " + v.cancelada.operador : "") + (v.cancelada.liberou ? ", com autorização de " + v.cancelada.liberou : "") + (v.cancelada.motivo ? ". Motivo: " + v.cancelada.motivo : "") + ".")),
        (v.devolvidos || []).map((d) => h("p", { class: "recado recado-alerta" }, icone("undo-2"), h("span", null, "Devolução em " + U.dataHora(d.data) + (d.operador ? " por " + d.operador : "") + (d.liberou ? ", com autorização de " + d.liberou : "") + ": " + U.juntar(d.itens.map(quanto)) + ", " + U.dinheiro(d.valor) + ". " + (d.destino === "perda" ? "Foi para o descarte." : "Voltou para a prateleira.") + (d.motivo ? " Motivo: " + d.motivo + "." : "")))),
        v.encomenda && h("p", { class: "nota" }, "Entrega da encomenda" + (pedido ? " " + pedido.numero + ", anotada em " + U.dataHora(pedido.criada) : "") + "."),
        h("ul", { class: "lista-linhas" }, v.itens.map((i) => h("li", null, h("div", null, h("strong", null, i.nome), h("small", null, U.qtd(i.qtd, i.un) + " × " + U.dinheiro(i.preco) + (i.cheio > i.preco ? ", em promoção (normal " + U.dinheiro(i.cheio) + ")" : "") + (i.desc > 0 ? ", desconto de " + U.dinheiro(i.desc) : ""))), h("span", { class: "forte" }, U.dinheiro(i.total))))),
        h("div", null,
          v.desconto > 0 && [linha("Subtotal", U.dinheiro(v.subtotal)), linha("Descontos", U.dinheiro(-v.desconto))],
          linha("Total", h("strong", null, U.dinheiro(v.total)), "forte"),
          v.pagamentos.map((p) => linha(p.forma + (p.cliente ? " de " + p.cliente : ""), U.dinheiro(p.valor))),
          v.troco > 0 && linha("Troco para " + U.dinheiro(v.recebido), U.dinheiro(v.troco)),
          A.adm() && v.total > v.semCusto && linha("Lucro bruto", U.dinheiro(U.r2(v.total - v.semCusto - v.custo)) + " (" + U.pct(R.margem(v.total - v.semCusto, v.custo)) + ")", "fraco"),
          v.semAutorizacao && linha("Abaixo da margem", "sem autorização", "negativo"),
          v.liberada && linha("Abaixo da margem", "autorizada" + quemLiberou, "fraco"),
          v.semLimite && linha("Fiado acima do limite", "sem autorização", "negativo"),
          v.acimaDoLimite && linha("Fiado acima do limite", "autorizado" + quemLiberou, "fraco"))),
      acoes: [!cancelada && { texto: "Cancelar venda", icone: "x", valor: "cancelar" }, !cancelada && (v.itens.length > 1 || v.itens[0].qtd > 1) && { texto: "Devolver parte", icone: "undo-2", valor: "devolver" }, { texto: "Imprimir", icone: "printer", valor: "imprimir" }, { texto: "Fechar", principal: true, valor: "" }].filter(Boolean),
    });
    if (r === "imprimir") await P.impressao.venda(v, { segunda: true });
    if (r === "cancelar") await cancelarVenda(v);
    if (r === "devolver") await devolverParte(v);
  }

  /* Uma parte volta e a venda continua valendo pelo resto. Quem faz a conta é a mesma regra que a planilha confere. */
  async function devolverParte(v) {
    if (await noOutroCaixa(v, "Devolva")) return false;
    const A = P.app, liberou = await A.autorizar("Devolver parte da venda " + v.numero + ", de " + U.dinheiro(v.total) + ".");
    if (!liberou) return false;
    const volta = v.itens.map(() => 0), formas = Array.from(new Set(v.pagamentos.filter((p) => p.tipo !== "Fiado" && p.tipo !== "Sinal" && p.valor > 0).map((p) => p.forma)));
    const forma = ui.escolha(formas, formas[0], { onchange: () => mostrar() }), motivo = ui.sugestoes({ placeholder: "Escolha ou escreva" }, ["Produto com problema", "Cliente desistiu", "Item trocado", "Erro no registro"]);
    let destino = "estoque";
    const itens = () => volta.map((qtd, k) => ({ k, p: v.itens[k].p, qtd })).filter((i) => i.qtd > 0);
    const calcular = () => (itens().length ? R.COMUM.devolver(v, { id: "previa", data: U.agora(), itens: itens(), forma: forma.ler() }) : null);
    const conta = h("div", { "aria-live": "polite" }), linha = (e, d, classe) => h("div", { class: ["conta", classe] }, h("span", null, e), h("strong", null, d));
    function mostrar() {
      const x = calcular();
      trocar(conta, !x ? h("p", { class: "nota" }, "Escolha o que está voltando.") : x.erro ? h("p", { class: "campo-ajuda campo-erro" }, x.erro)
        : x.tirou.map((p) => linha(p.tipo === "Fiado" ? "Sai do fiado" : "Devolver em " + noMeio(p.forma), U.dinheiro(p.valor), p.tipo === "Fiado" ? null : "forte")),
      x && !x.erro && x.tirou.some((p) => p.tipo === "Cartão" || p.tipo === "Vale") && h("p", { class: "nota" }, "Cartão precisa de estorno na maquininha."));
    }
    const quantas = (i, k) => {
      /* uma dezena se conta nos botões; daí para cima é melhor digitar */
      if (U.fracionada(i.un) || i.qtd > 12) return ui.numero({ casas: 0, casasMax: 3, peso: /^(kg|l)$/i.test(i.un), sufixo: i.un, dica: "0", rotulo: "Quanto volta de " + i.nome, aoMudar: (q) => { volta[k] = q > 0 ? U.r3(q) : 0; mostrar(); } });
      const n = h("b", null, "0"), menos = h("button", { type: "button", disabled: true, "aria-label": "Menos um " + i.nome, onclick: () => por(-1) }, icone("minus")), mais = h("button", { type: "button", "aria-label": "Mais um " + i.nome, onclick: () => por(1) }, icone("plus"));
      const por = (d) => { volta[k] = U.r3(Math.max(0, Math.min(i.qtd, volta[k] + d))); n.textContent = U.saldo(volta[k], ""); menos.disabled = !volta[k]; mais.disabled = volta[k] >= i.qtd; mostrar(); };
      return h("div", { class: "passos" }, menos, n, mais);
    };
    mostrar();
    const ok = await dialogo({
      titulo: "Devolver parte da venda " + v.numero, sub: "O resto da venda continua valendo.", foco: ".botao-icone",
      corpo: h("div", { class: "prosa" }, h("ul", { class: "lista-linhas" }, v.itens.map((i, k) => h("li", null, h("div", null, h("strong", null, i.nome), h("small", null, "Levou " + U.qtd(i.qtd, i.un) + " por " + U.dinheiro(i.total))), quantas(i, k)))),
        h("div", { class: "campo" }, h("p", { class: "rotulo" }, "O produto"), ui.segmentos([{ v: "estoque", t: "Volta para a prateleira" }, { v: "perda", t: "Vai para o descarte" }], destino, (x) => { destino = x; }, "Para onde vai o produto")),
        formas.length > 1 && campo("Devolver por", forma), campo("Motivo", motivo, { opcional: true }), conta),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Registrar devolução", principal: true, ao: async () => {
        const x = calcular();
        if (!x || x.erro) throw new Error(x ? x.erro : "Escolha o que está voltando.");
        await A.D.devolver(v.id, { itens: itens(), forma: forma.ler(), destino, motivo: motivo.ler() }, liberou);
        return U.juntar(x.tirou.map((p) => U.dinheiro(p.valor) + (p.tipo === "Fiado" ? " saem do fiado" : " em " + noMeio(p.forma)))) + ".";
      } }],
    });
    if (ok) aviso("Devolução registrada: " + ok, { tempo: 8000, acao: { texto: "Imprimir", ao: () => A.D.venda(v.id).then((n) => P.impressao.venda(n, { segunda: true })).catch(ui.erro) } });
    return !!ok;
  }

  /* O dinheiro está na gaveta de outro aparelho, com o caixa ainda aberto: é lá que se mexe nele */
  async function noOutroCaixa(v, verbo) {
    const outro = P.app.D.caixaDeOutro(v);
    if (outro) await dialogo({ titulo: verbo + " pelo outro aparelho", classe: "dialogo-pequeno", corpo: h("div", { class: "prosa" }, h("p", null, "Esta venda foi paga em dinheiro no caixa de “" + outro.aparelho + "”, que ainda está aberto. O dinheiro está naquela gaveta."), h("p", null, verbo + " por lá. Se aquele aparelho não está mais em uso, feche antes o caixa dele, na tela Caixa.")), acoes: [{ texto: "Entendi", principal: true }] });
    return !!outro;
  }
  async function cancelarVenda(v) {
    const A = P.app;
    if (await noOutroCaixa(v, "Cancele")) return false;
    const liberou = await A.autorizar("Cancelar a venda " + v.numero + ", de " + U.dinheiro(v.total) + ".");
    if (!liberou) return false;
    const motivo = ui.sugestoes({ placeholder: "Escolha ou escreva" }, ["Erro no registro", "Cliente desistiu", "Produto com problema", "Pagamento não aprovado"]);
    /* o que o cliente já pagou, na hora ou depois, quando era fiado */
    const fiado = Array.from(A.D.est.financeiro.values()).filter((l) => l.origem === "fiado:" + v.id && l.tipo === "Entrada"), pagou = new Map();
    v.pagamentos.filter((p) => p.tipo !== "Fiado" && p.valor > 0).concat(fiado.filter((l) => l.pago)).forEach((p) => pagou.set(p.forma, U.r2((pagou.get(p.forma) || 0) + p.valor)));
    const devolver = Array.from(pagou).map((x) => U.dinheiro(x[1]) + " em " + noMeio(x[0] || "dinheiro")), deve = U.soma(fiado.filter((l) => !l.pago), (l) => l.valor);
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
        { t: "Pagamento", v: (v) => (v.situacao === "cancelada" ? ui.selo("Cancelada", "critico") : [comoPagou(v), v.devolvidos && h("small", null, "com devolução de " + U.dinheiro(U.soma(v.devolvidos, (d) => d.valor)))]) },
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
    Caixa: { Abriu: "abriu o caixa", Fechou: "fechou o caixa", Sangria: "retirou dinheiro da gaveta", Suprimento: "colocou dinheiro na gaveta", "Refez a conta": "refez a conta de um caixa fechado" },
    Venda: { Vendeu: "fez a venda", Cancelou: "cancelou a venda", "Vendeu abaixo da margem": "vendeu abaixo da margem na venda", "Vendeu fiado acima do limite": "vendeu fiado acima do limite na venda", "Devolveu parte": "recebeu de volta parte da venda" },
    Encomenda: { Criou: "anotou a encomenda", Mudou: "mudou a encomenda", Cancelou: "cancelou a encomenda" }, Cliente: { Criou: "cadastrou o cliente", Mudou: "mudou o cliente", Excluiu: "excluiu o cliente" },
    Escala: { Mudou: "mudou a escala de" }, "Funcionário": { Criou: "cadastrou", Mudou: "mudou o cadastro de", "Deu código novo": "deu código novo a", "Trocou a senha": "trocou a senha de", "Recuperou o acesso": "recuperou o acesso de", "Gerou código de recuperação": "gerou código de recuperação para" },
    Ajustes: { Mudou: "mudou" }, Dados: { Enviou: "enviou", Restaurou: "restaurou" },
  };
  const DE_SI = { Mudou: "mudou o próprio cadastro", "Trocou a senha": "trocou a própria senha", "Recuperou o acesso": "recuperou o próprio acesso", "Gerou código de recuperação": "gerou código de recuperação" };
  const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  /* [o que fez, em quê] */
  function feito(r) {
    if (r.tipo === "Funcionário" && r.quem && r.quem === r.alvo && DE_SI[r.acao]) return [DE_SI[r.acao], ""];
    const verbo = (FEITO[r.tipo] || {})[r.acao] || minuscula(r.acao || "mexeu em");
    if (r.tipo === "Caixa") return [verbo, ""];
    if (r.tipo === "Ajustes") return [verbo + (r.sobre ? "" : " os ajustes"), r.sobre ? minuscula(r.sobre) : ""];
    return [verbo, r.tipo === "Dados" ? minuscula(r.sobre || "") : r.tipo === "Venda" || r.tipo === "Encomenda" ? junto(r.sobre) : r.sobre];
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

  /* "hoje às 06:02", "ontem às 19:02", "em 27/12 às 19:02" */
  const quando = (data) => { const n = U.diasEntre(U.dia(data), U.hoje()); return (n === 0 ? "hoje" : n === 1 ? "ontem" : "em " + U.dataBR(data).slice(0, 5)) + " às " + U.hora(data); };
  /* Caixa aberto em outro aparelho, enquanto este ainda não disse se usa a mesma gaveta */
  const deFora = () => { const D = P.app.D; return (!D.gaveta && !D.caixaAberto() && D.caixasAbertos()[0]) || null; };
  /* O que dizer enquanto não há caixa aberto aqui: ou está mesmo fechado, ou falta dizer de qual gaveta é este aparelho */
  function semCaixa() {
    const x = deFora();
    return x ? { figura: "wallet", titulo: "O caixa já está aberto", curto: "Escolha a gaveta", faixa: "Falta escolher a gaveta", botao: "Escolher a gaveta", acao: "Escolher", texto: x.operador + " abriu em “" + x.aparelho + "”, " + quando(x.abertura) + ". Diga se este aparelho usa a mesma gaveta de dinheiro." }
      : { figura: "lock", titulo: "O caixa está fechado", curto: "Caixa fechado", faixa: "O caixa está fechado", botao: "Abrir o caixa", acao: "Abrir", texto: "Conte o dinheiro da gaveta e abra o caixa para começar a vender." };
  }
  function conviteDoCaixa(ao) {
    const s = semCaixa();
    return h("div", { class: "caixa-convite" }, icone(s.figura), h("h2", null, s.titulo), h("p", null, s.texto), botao(s.botao, { tipo: "principal", icone: s.figura === "lock" ? "lock-open" : s.figura, ao }));
  }
  /* As gavetas de outros aparelhos, a que está em uso primeiro. O nome é o do aparelho que abriu o caixa por último. */
  function gavetas() {
    const D = P.app.D, m = new Map();
    Array.from(D.est.caixas.values()).sort((a, b) => (!a.fechamento === !b.fechamento ? (a.abertura < b.abertura ? 1 : -1) : a.fechamento ? 1 : -1)).forEach((c) => { const k = R.COMUM.gavetaDe(c); if (k !== D.aparelho.id && !m.has(k)) m.set(k, c); });
    return m;
  }
  function nomeGaveta() { const D = P.app.D, c = D.gavetaDaqui() === D.aparelho.id ? null : gavetas().get(D.gaveta); return D.gavetaDaqui() === D.aparelho.id ? "a própria gaveta de dinheiro" : c ? "a mesma gaveta de dinheiro de “" + c.aparelho + "”" : "a gaveta de dinheiro de outro aparelho"; }
  /* No balcão com uma gaveta só, o computador e o celular vendem no mesmo caixa. Com duas gavetas, cada uma tem o seu. */
  async function escolherGaveta(mudando) {
    const D = P.app.D;
    if (mudando && Array.from(D.est.caixas.values()).some((c) => !c.fechamento && c.aparelhoId === D.aparelho.id)) throw new Error("Feche o caixa que este aparelho abriu antes de trocar de gaveta.");
    const opcao = (figura, titulo, texto, ao) => h("button", { type: "button", class: "opcao", onclick: ao }, icone(figura), h("strong", null, titulo), icone("chevron-right"), h("span", null, texto));
    const id = await dialogo({
      titulo: "Qual gaveta de dinheiro este aparelho usa?", classe: "dialogo-pequeno", foco: ".opcao",
      corpo: ({ fechar }) => h("div", { class: "opcoes" }, Array.from(gavetas()).slice(0, 6).map(([k, c]) => opcao("users", "A mesma de “" + c.aparelho + "”", c.fechamento ? "Os dois vendem no mesmo caixa." : "O caixa já está aberto, por " + c.operador + ". As vendas daqui entram nele.", () => fechar(k))),
        opcao("monitor-smartphone", "Uma só deste aparelho", "Outro dinheiro, contado e fechado à parte.", () => fechar(D.aparelho.id))),
    });
    if (!id) return false;
    await D.usarGaveta(id);
    return true;
  }
  /* O caixa começa com o que a pessoa conta na gaveta, e não com o que o sistema acha que há nela.
     Devolve true quando há um caixa aberto para usar aqui. */
  async function abrirCaixa() {
    const D = P.app.D;
    if (deFora() && !(await escolherGaveta())) return false;
    if (D.caixaAberto()) { aviso("As vendas daqui entram no caixa que " + D.caixaAberto().operador + " abriu."); return true; }
    const antes = D.ultimoFechamento(), ficou = antes ? R.COMUM.naGaveta(antes) : null;
    const tem = ui.dinheiro({ aoMudar: () => comparar() }), cTem = campo("Quanto dinheiro tem na gaveta", tem, { ajuda: "Gaveta vazia? Digite 0." });
    const comparar = () => {
      const v = tem.ler(), d = ficou == null || v == null ? 0 : U.r2(v - ficou);
      cTem.dizer(Math.abs(d) < 0.005 ? "" : "São " + U.dinheiro(Math.abs(d)) + (d < 0 ? " a menos" : " a mais") + " do que ficou na gaveta. Se é isso mesmo, abra: a diferença vai para o histórico.", "alerta");
    };
    const r = await dialogo({
      titulo: "Abrir o caixa", sub: "Fica em nome de " + D.sessao.nome + ".", classe: "dialogo-pequeno", foco: tem.entrada,
      corpo: h("div", { class: "prosa" }, h("p", null, "Conte o dinheiro que está na gaveta agora, antes da primeira venda. É com ele que o caixa começa."),
        antes && h("div", { class: "recado" }, icone("history"), h("div", null, h("p", null, "No último fechamento, " + quando(antes.fechamento) + ", " + (ficou > 0 ? "ficaram " + U.dinheiro(ficou) + " na gaveta." : "a gaveta ficou vazia.")),
          h("button", { type: "button", class: "elo", onclick: () => { tem.por(ficou); tem.entrada.focus(); } }, "Contei, e é esse valor"))), cTem),
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Abrir o caixa", icone: "lock-open", principal: true, ao: async () => {
        const v = tem.ler();
        if (v == null || v < 0) { cTem.dizer("Informe quanto há na gaveta. Se está vazia, digite 0.", "erro"); tem.entrada.focus(); return undefined; }
        await D.abrirCaixa(v);
        return true;
      } }],
    });
    if (r) aviso("Caixa aberto com " + U.dinheiro(tem.ler()) + ". Boas vendas.");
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
  /* Quem já está no cadastro, já encomendou ou já comprou fiado, para o nome sair sempre igual */
  function clientes() {
    const est = P.app.D.est, m = new Map(), por = (nome) => { const k = R.COMUM.chaveNome(nome); if (k && !m.has(k)) m.set(k, nome); };
    est.clientes.forEach((c) => por(c.nome));
    est.encomendas.forEach((e) => por(e.cliente));
    est.financeiro.forEach((l) => { const x = /^Fiado de (.+), venda /.exec(l.descricao || ""); if (x) por(x[1]); });
    return Array.from(m.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }
  /* O telefone do cadastro ou, sem ele, o da encomenda mais recente */
  function telefoneDe(nome) {
    const est = P.app.D.est, k = R.COMUM.chaveNome(nome), tem = (x) => R.COMUM.chaveNome(x) === k;
    const c = Array.from(est.clientes.values()).find((x) => tem(x.nome) && x.telefone);
    return c ? c.telefone : (Array.from(est.encomendas.values()).filter((e) => tem(e.cliente) && e.telefone).sort((x, y) => (x.criada < y.criada ? 1 : -1))[0] || { telefone: "" }).telefone;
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

  P.comum = { SIMBOLO, formasAtivas, procurar, buscaProduto, andarComEnter, quanto, comoPagou, verVenda, cancelarVenda, devolverParte, tabelaVendas, ultimasVendas, quando, deFora, semCaixa, conviteDoCaixa, nomeGaveta, escolherGaveta, abrirCaixa, fiados, clientes, telefoneDe, feito, frase, nomeDe, variosAparelhos, listaAlteracoes, historicoDe };
})((globalThis.Padaria = globalThis.Padaria || {}));
