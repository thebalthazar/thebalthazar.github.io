/* Padaria: peças de tela. Tudo é criado por h(), com texto como texto: nada que a pessoa
   digita vira código na página. */
(function (P) {
  "use strict";
  const U = P.util;
  const NS = "http://www.w3.org/2000/svg";
  const DE_SVG = new Set(["svg", "g", "path", "rect", "line", "circle", "text", "polyline"]);
  const PROPRIEDADES = new Set(["value", "checked", "disabled", "selected", "readOnly", "indeterminate"]);

  function por(e, filhos) {
    filhos.flat(9).forEach((f) => { if (f != null && f !== false && f !== true && f !== "") e.append(f instanceof Node ? f : String(f)); });
    return e;
  }
  function h(tag, atributos, ...filhos) {
    const e = DE_SVG.has(tag) ? document.createElementNS(NS, tag) : document.createElement(tag);
    Object.keys(atributos || {}).forEach((k) => {
      const v = atributos[k];
      if (v == null || v === false) return;
      if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else if (k === "class") e.setAttribute("class", Array.isArray(v) ? v.filter(Boolean).join(" ") : v);
      else if (k === "style") Object.keys(v).forEach((p) => e.style.setProperty(p, v[p]));
      else if (PROPRIEDADES.has(k)) e[k] = v;
      else e.setAttribute(k, v === true ? "" : v);
    });
    return por(e, filhos);
  }
  const trocar = (e, ...filhos) => { e.replaceChildren(); return por(e, filhos); };
  const icone = P.icone;
  let serie = 0;
  const novoNome = (p) => p + "-" + ++serie;
  const toque = () => matchMedia("(pointer: coarse)").matches;

  /* ---------------- botões ---------------- */
  function botao(texto, op) {
    op = op || {};
    return h("button", { type: op.enviar ? "submit" : "button", class: ["botao", op.tipo && "botao-" + op.tipo, op.classe], onclick: op.ao, disabled: op.desligado, title: op.dica, "aria-label": op.rotulo, "aria-pressed": op.apertado == null ? null : String(!!op.apertado) },
      op.icone && icone(op.icone), texto && h("span", null, texto), op.tecla && h("kbd", null, op.tecla));
  }
  const botaoIcone = (nome, rotulo, ao, op) => h("button", Object.assign({ type: "button", class: "botao-icone", "aria-label": rotulo, title: rotulo, onclick: ao }, op), icone(nome));

  /* ---------------- avisos ---------------- */
  let caixaAvisos = null;
  function aviso(texto, op) {
    op = op || {};
    if (!caixaAvisos) { caixaAvisos = h("div", { class: "avisos", popover: "manual", role: "status", "aria-live": "polite" }); document.body.append(caixaAvisos); }
    /* reabrir põe o aviso por cima de qualquer diálogo aberto */
    if (caixaAvisos.showPopover) { if (caixaAvisos.matches(":popover-open")) caixaAvisos.hidePopover(); caixaAvisos.showPopover(); }
    const tirar = () => { clearTimeout(t); n.remove(); if (!caixaAvisos.children.length && caixaAvisos.hidePopover) caixaAvisos.hidePopover(); };
    const n = h("div", { class: ["aviso", op.tipo && "aviso-" + op.tipo] },
      icone(op.tipo === "erro" ? "circle-alert" : op.tipo === "alerta" ? "triangle-alert" : "circle-check"), h("span", null, texto),
      op.acao && h("button", { type: "button", class: "aviso-acao", onclick: () => { tirar(); op.acao.ao(); } }, op.acao.texto), botaoIcone("x", "Fechar aviso", tirar));
    const t = setTimeout(tirar, op.tempo || (op.tipo === "erro" ? 9000 : op.acao ? 8000 : 3500));
    caixaAvisos.append(n);
    while (caixaAvisos.children.length > 3) caixaAvisos.firstChild.remove();
    return tirar;
  }
  const calar = () => { if (!caixaAvisos) return; caixaAvisos.replaceChildren(); if (caixaAvisos.hidePopover && caixaAvisos.matches(":popover-open")) caixaAvisos.hidePopover(); };
  const erro = (e) => { console.error(e); aviso((e && e.message) || String(e), { tipo: "erro" }); };
  /* Protege contra toque duplo e mostra o erro em vez de engolir */
  function acao(f) {
    let ocupada = false;
    return async function (ev) {
      if (ocupada) return;
      ocupada = true;
      const b = ev && ev.currentTarget;
      if (b && b.classList) b.classList.add("ocupado");
      try { return await f(ev); } catch (e) { erro(e); } finally { ocupada = false; if (b && b.classList) b.classList.remove("ocupado"); }
    };
  }

  /* ---------------- diálogos ---------------- */
  /* d: titulo, sub, corpo (nó, ou função que recebe { fechar, principal, titulo }), acoes [{texto, tipo, valor, ao}],
     classe, persistente, foco, enviar (o que o Enter faz quando não há ação principal), tecla, leitor (recebe o código de barras).
     A ação sem "ao" fecha com "valor"; com "ao", fecha com o que ela devolver (undefined mantém aberto). */
  const janelas = new WeakMap(), CODIGO = /^\d{8,}$/;
  function dialogo(d) {
    return new Promise((ok) => {
      let resultado;
      const antes = document.activeElement;
      const dlg = h("dialog", { class: ["dialogo", d.classe], "aria-labelledby": "dlg-t" + ++serie });
      const fechar = (r) => { resultado = r; if (dlg.open) dlg.close(); };
      const fazer = acao(async (a) => { const r = a.ao ? await a.ao() : a.valor; if (!a.ao || r !== undefined) fechar(r); });
      const acoes = (d.acoes || []).map((a) => Object.assign({}, a, { b: h("button", { type: a.principal ? "submit" : "button", class: ["botao", a.tipo ? "botao-" + a.tipo : a.principal && "botao-principal"], onclick: a.principal ? null : () => fazer(a) }, a.icone && icone(a.icone), h("span", null, a.texto), a.tecla && h("kbd", null, a.tecla)) }));
      const principal = acoes.find((a) => a.principal);
      const titulo = h("h2", { id: "dlg-t" + serie, tabindex: "-1" }, d.titulo), sub = h("p", { hidden: !d.sub }, d.sub);
      const forma = h("form", { class: "dialogo-forma", novalidate: true, onsubmit: (e) => { e.preventDefault(); if (principal) { if (!principal.b.disabled) fazer(principal); } else if (d.enviar) d.enviar(); } },
        h("header", { class: "dialogo-topo" }, h("div", null, titulo, sub), !d.persistente && botaoIcone("x", "Fechar", () => fechar())),
        h("div", { class: "dialogo-corpo" }, typeof d.corpo === "function" ? d.corpo({ fechar, principal: principal && principal.b, titulo: (t, s) => { titulo.textContent = t; sub.textContent = s || ""; sub.hidden = !s; } }) : d.corpo),
        acoes.length > 0 && h("footer", { class: "dialogo-pe" }, acoes.map((a) => a.b)));
      dlg.append(forma);
      dlg.addEventListener("cancel", (e) => { if (d.persistente) e.preventDefault(); });
      dlg.addEventListener("close", () => { dlg.remove(); if (d.aoFechar) d.aoFechar(); if (antes && antes.isConnected) antes.focus({ preventScroll: true }); ok(resultado); });
      if (d.tecla) dlg.addEventListener("keydown", (e) => d.tecla(e, fechar));
      janelas.set(dlg, d);
      document.body.append(dlg);
      dlg.showModal();
      /* janela comprida só para ler: sem nada que receba o foco, o teclado não teria como rolar */
      const corpo = dlg.querySelector(".dialogo-corpo");
      if (corpo.scrollHeight > corpo.clientHeight && !corpo.querySelector("a[href], button, input, select, textarea, [tabindex]")) corpo.tabIndex = 0;
      const alvo = d.foco ? (typeof d.foco === "string" ? dlg.querySelector(d.foco) : d.foco) : !toque() && dlg.querySelector(".dialogo-corpo input:not([type=checkbox]):not([type=radio]), .dialogo-corpo select, .dialogo-corpo textarea");
      /* sem campo nem botão pronto, o foco fica no título: no X, um Enter do leitor fecharia a janela */
      if (alvo) alvo.focus(); else if (principal && !principal.b.disabled) principal.b.focus(); else titulo.focus();
    });
  }
  /* Na tela pequena, um diálogo por cima do outro: só o de cima responde ao teclado */
  const dialogoAberto = () => document.querySelector("dialog[open]");

  /* ---------------- leitor de código de barras ---------------- */
  /* Com uma janela aberta, o que o leitor digita viraria quantidade, dinheiro recebido ou atalho, e o Enter dele confirmaria
     a janela. Aqui a leitura é reconhecida, o que ela escreveu é desfeito e o código vai para quem sabe o que fazer: o campo
     da janela que espera um código (data-leitor), a própria janela (d.leitor) ou, sem nenhum dos dois, um aviso. */
  function vigiarLeitor() {
    const ouvir = U.ouvirLeitor(), foto = (e) => ({ e, v: e && "value" in e ? e.value : null });
    let inicio = {}, foco = {};
    document.addEventListener("focusin", (ev) => { foco = foto(ev.target); }, true);
    document.addEventListener("keydown", (ev) => {
      if (ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey) return;
      const r = ouvir(ev.key, ev.timeStamp), e = document.activeElement;
      if (r.comeco) { inicio = Object.assign(foto(e), { hora: ev.timeStamp }); return; }
      if (!e || (ev.key !== "Enter" && ev.key !== "Tab")) return;
      const abertas = document.querySelectorAll("dialog[open]"), dlg = abertas[abertas.length - 1], numero = e.hasAttribute("data-numero");
      /* leitor lento: oito algarismos seguidos em um campo de número também são um código */
      const codigo = r.codigo || (numero && CODIGO.test(e.value.trim()) ? e.value.trim() : "");
      if (!codigo || (!dlg && !numero) || e.type === "password" || e.hasAttribute("data-leitor")) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const antes = r.codigo && inicio.e === e ? inicio.v : foco.e === e ? foco.v : null;
      if (antes != null && e.value !== antes) { e.value = antes; e.dispatchEvent(new Event("input", { bubbles: true })); }
      const alvo = dlg && Array.from(dlg.querySelectorAll("[data-leitor]")).find((x) => x.getClientRects().length), janela = dlg && janelas.get(dlg);
      if (alvo) alvo.dispatchEvent(new CustomEvent("leitor", { detail: codigo }));
      else if (janela && janela.leitor) janela.leitor(codigo, inicio.hora);
      else avisarLeitor(dlg);
    }, true);
  }
  const avisarLeitor = (dlg) => aviso("Isso foi um código de barras. " + (dlg ? "Feche esta janela antes de passar o leitor." : "Este campo pede um número."), { tipo: "alerta" });
  const confirmar = (d) => dialogo({ titulo: d.titulo, corpo: h("div", { class: "prosa" }, [].concat(d.texto).map((t) => (t instanceof Node ? t : h("p", null, t)))), classe: "dialogo-pequeno",
    acoes: [{ texto: d.nao || "Voltar", valor: false }, { texto: d.sim || "Confirmar", tipo: d.perigo ? "perigo" : "principal", principal: true, valor: true }] }).then((r) => !!r);

  /* ---------------- campos ---------------- */
  function campo(rotulo, entrada, op) {
    op = op || {};
    const alvo = entrada.entrada || entrada;
    const id = alvo.id || (alvo.id = novoNome("c"));
    /* um grupo de opções já traz o próprio nome: "label" só serve para campo de verdade */
    const nome = alvo.getAttribute("role") === "radiogroup" ? { marca: "span", de: { class: "rotulo" } } : { marca: "label", de: { for: id } };
    const e = h("div", { class: ["campo", op.classe] }, h(nome.marca, nome.de, rotulo, op.opcional && h("span", { class: "opcional" }, " opcional")), entrada, h("p", { class: "campo-ajuda", hidden: !op.ajuda }, op.ajuda));
    e.dizer = (texto, tipo) => { const p = e.lastChild; trocar(p, texto || op.ajuda || ""); p.hidden = !(texto || op.ajuda); p.className = "campo-ajuda" + (texto && tipo ? " campo-" + tipo : ""); alvo.setAttribute("aria-invalid", String(tipo === "erro")); };
    /* o erro some quando a pessoa começa a corrigir; na captura, para vir antes de quem confere enquanto ela digita */
    alvo.addEventListener("input", () => { if (alvo.getAttribute("aria-invalid") === "true") e.dizer(""); }, true);
    return e;
  }
  const texto = (op) => { const e = h("input", Object.assign({ type: "text", autocomplete: "off" }, op)); e.ler = () => e.value.trim(); return e; };
  /* Número no jeito brasileiro. op: valor, casas, casasMax, prefixo, sufixo, peso, aoMudar */
  function numero(op) {
    op = op || {};
    const min = op.casas == null ? 2 : op.casas, max = op.casasMax || min;
    const mostrar = (v) => (v == null ? "" : new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max }).format(v));
    const ler = op.peso ? U.lerPeso : (t) => U.lerNumero(t, op);
    const e = h("input", { type: "text", inputmode: op.semTeclado ? "none" : "decimal", autocomplete: "off", value: mostrar(op.valor), placeholder: op.dica, id: op.id, "aria-label": op.rotulo, "data-numero": "" });
    const caixa = h("span", { class: "entrada" }, op.prefixo && h("span", { class: "afixo" }, op.prefixo), e, op.sufixo && h("span", { class: "afixo" }, op.sufixo));
    /* Ao entrar, o valor fica selecionado e a tecla seguinte o substitui. É na hora, para não engolir quem digita rápido;
       o clique do mouse desfaz a seleção, por isso ela é refeita nele */
    let entrou = false, aoEntrar = "";
    e.addEventListener("focus", () => { e.select(); entrou = true; aoEntrar = e.value; });
    e.addEventListener("keydown", () => { entrou = false; });
    e.addEventListener("click", () => { if (entrou && e.selectionStart === e.selectionEnd) e.select(); entrou = false; });
    e.addEventListener("blur", () => {
      const lido = CODIGO.test(e.value.trim()); // o leitor passou por aqui sem apertar Enter
      e.value = mostrar(ler(lido ? aoEntrar : e.value));
      if (lido) { if (op.aoMudar) op.aoMudar(ler(e.value)); avisarLeitor(e.closest("dialog")); }
    });
    e.addEventListener("input", () => op.aoMudar && op.aoMudar(ler(e.value)));
    caixa.entrada = e;
    caixa.ler = () => ler(e.value);
    caixa.por = (v) => { e.value = mostrar(v); if (op.aoMudar) op.aoMudar(v); };
    return caixa;
  }
  const dinheiro = (op) => numero(Object.assign({ prefixo: "R$" }, op));
  function escolha(opcoes, valor, op) {
    const e = h("select", op, opcoes.map((o) => { const v = typeof o === "string" ? o : o.v, t = typeof o === "string" ? o : o.t; return h("option", { value: v, selected: v === valor }, t); }));
    e.ler = () => e.value;
    return e;
  }
  function sugestoes(op, lista) {
    const id = novoNome("lista"), e = texto(Object.assign({ list: id }, op));
    const caixa = h("span", { class: "com-lista" }, e, h("datalist", { id }, Array.from(new Set(lista.filter(Boolean))).map((x) => h("option", { value: x }))));
    caixa.entrada = e;
    caixa.ler = e.ler;
    return caixa;
  }
  function data(valor, op) { const e = h("input", Object.assign({ type: "date", value: valor || "" }, op)); e.ler = () => e.value; return e; }
  function chave(rotulo, ligada, op) {
    op = op || {};
    const c = h("input", { type: "checkbox", role: "switch", checked: !!ligada, onchange: () => op.aoMudar && op.aoMudar(c.checked) });
    const e = h("label", { class: "chave" }, c, h("span", { class: "chave-trilho", "aria-hidden": "true" }), h("span", { class: "chave-texto" }, rotulo, op.ajuda && h("small", null, op.ajuda)));
    e.entrada = c;
    e.ler = () => c.checked;
    return e;
  }
  /* Escolha curta, toda à vista */
  function segmentos(opcoes, valor, aoMudar, rotulo) {
    const nome = novoNome("seg");
    const e = h("div", { class: "segmentos", role: "radiogroup", "aria-label": rotulo }, opcoes.map((o) => {
      const v = typeof o === "string" ? o : o.v, t = typeof o === "string" ? o : o.t;
      return h("label", null, h("input", { type: "radio", name: nome, value: v, checked: v === valor, onchange: () => aoMudar && aoMudar(v) }), h("span", null, t));
    }));
    e.ler = () => { const x = e.querySelector("input:checked"); return x ? x.value : ""; };
    e.por = (v) => { const x = Array.from(e.querySelectorAll("input")).find((i) => i.value === v); if (x) x.checked = true; };
    return e;
  }

  /* Teclado na tela, para toque. Os números entram pela direita, como na maquininha:
     1, 2, 5, 0 vira 12,50. No teclado do computador vale o jeito comum de digitar. */
  function teclado(caixa, casas) {
    const e = caixa.entrada, max = casas === 3 ? 6 : 8;
    let limpo = true;
    e.addEventListener("focus", () => { limpo = true; });
    const digitos = () => (limpo ? "" : e.value.replace(/\D/g, "").replace(/^0+/, ""));
    const usar = (d) => { limpo = false; d = d.slice(0, max); const v = Number(d || 0) / Math.pow(10, casas); e.value = U.num(v, casas); e.dispatchEvent(new Event("input", { bubbles: true })); };
    const tecla = (t) => h("button", { type: "button", tabindex: "-1", "aria-label": t === "apaga" ? "Apagar" : t, onclick: () => { if (t === "apaga") { const d = limpo ? e.value.replace(/\D/g, "") : digitos(); usar(d.slice(0, -1)); } else usar(digitos() + t); } }, t === "apaga" ? icone("delete") : t);
    return h("div", { class: "teclado" }, ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "apaga"].map(tecla));
  }

  /* ---------------- blocos ---------------- */
  /* colunas: [{ t: título, v: função da linha, n: número, so: "grande", c: classe }] */
  function tabela(op) {
    if (!op.linhas.length) return vazio(op.vazio || "Nada por aqui ainda.");
    const parte = op.linhas.slice(0, op.limite || op.linhas.length);
    const classe = (c) => [c.n && "n", c.so && "so-" + c.so, c.c].filter(Boolean).join(" ") || null;
    const linha = (x, k) => {
      const tr = h("tr", { class: op.classe && op.classe(x), tabindex: op.aoClicar ? "0" : null }, op.colunas.map((c, j) => { const v = c.v(x, k); return h(j === 0 && !op.semCabeca ? "th" : "td", { class: classe(c), scope: j === 0 && !op.semCabeca ? "row" : null }, v == null ? "" : v); }));
      if (op.aoClicar) {
        const abrir = (e) => { if (!e.target.closest("button, a, input, select")) op.aoClicar(x); };
        tr.addEventListener("click", abrir);
        tr.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === tr) { e.preventDefault(); op.aoClicar(x); } });
      }
      return tr;
    };
    const corpo = h("tbody", null, parte.map(linha));
    const t = h("table", { class: ["tabela", op.aoClicar && "tabela-clicavel", op.densa && "tabela-densa", op.leve && "tabela-leve"] }, op.legenda && h("caption", { class: "so-leitor" }, op.legenda),
      h("thead", null, h("tr", null, op.colunas.map((c) => h("th", { scope: "col", class: classe(c) }, c.t || h("span", { class: "so-leitor" }, c.leitor || "Item"))))), corpo,
      op.pe && h("tfoot", null, h("tr", null, op.colunas.map((c, j) => h(j === 0 ? "th" : "td", { class: classe(c), scope: j === 0 ? "row" : null }, op.pe[j] == null ? "" : op.pe[j])))));
    const resto = op.linhas.length - parte.length;
    return h("div", { class: "tabela-caixa" }, t, resto > 0 && h("button", { type: "button", class: "mostrar-mais", onclick: (e) => { por(corpo, op.linhas.slice(parte.length).map((x, k) => linha(x, k + parte.length))); e.currentTarget.remove(); } }, "Mostrar mais " + U.num(resto)));
  }
  const vazio = (texto, extra) => h("div", { class: "vazio" }, typeof texto === "string" ? h("p", null, texto) : texto, extra);
  const selo = (texto, tipo, nome) => h("span", { class: ["selo", tipo && "selo-" + tipo] }, nome && icone(nome), texto);
  /* Número em destaque: rótulo, valor e uma linha de contexto */
  const numeroGrande = (rotulo, valor, contexto, op) => h("div", { class: ["numero", op && op.classe] }, h("p", { class: "numero-rotulo" }, rotulo), h("p", { class: "numero-valor" }, valor), contexto && h("p", { class: "numero-contexto" }, contexto));
  const cartao = (titulo, corpo, op) => h("section", { class: ["cartao", op && op.classe] }, (titulo || (op && op.acoes)) && h("header", { class: "cartao-topo" }, h("div", null, titulo && h("h2", null, titulo), op && op.sub && h("p", null, op.sub)), op && op.acoes && h("div", { class: "cartao-acoes" }, op.acoes)), corpo);
  function abas(lista, atual, aoTrocar, rotulo) {
    const nav = h("nav", { class: "abas", "aria-label": rotulo }, lista.map((a) => h("button", { type: "button", "aria-current": a.v === atual ? "page" : null, onclick: () => aoTrocar(a.v) }, a.t, a.n ? h("span", { class: "abas-n" }, a.n) : null)));
    /* no celular as abas rolam de lado: a atual precisa aparecer */
    requestAnimationFrame(() => { const e = nav.querySelector("[aria-current]"); if (e && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = e.offsetLeft - nav.offsetLeft - (nav.clientWidth - e.offsetWidth) / 2; });
    return nav;
  }
  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo || "text/plain;charset=utf-8" }));
    const a = h("a", { href: url, download: nome });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function escolherArquivo(aceita) {
    return new Promise((ok) => { const e = h("input", { type: "file", accept: aceita, onchange: () => ok(e.files[0] || null), oncancel: () => ok(null) }); e.click(); });
  }
  async function copiar(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
      const t = h("textarea", { class: "so-leitor" }, txt), onde = document.querySelector("dialog[open]") || document.body;
      onde.append(t); t.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (x) { ok = false; }
      t.remove();
      return ok;
    }
  }

  P.ui = { h, por, trocar, icone, botao, botaoIcone, aviso, calar, erro, acao, dialogo, confirmar, campo, texto, numero, dinheiro, escolha, sugestoes, data, chave, segmentos, teclado, tabela, vazio, selo, numeroGrande, cartao, abas, dialogoAberto, vigiarLeitor, baixar, escolherArquivo, copiar, toque, novoNome };
})((globalThis.Padaria = globalThis.Padaria || {}));
