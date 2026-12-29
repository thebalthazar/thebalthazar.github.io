/* Padaria: gráficos em SVG, sem biblioteca. Uma cor por série, eixo único, valor na ponta
   só onde importa, dica ao passar o dedo ou o mouse e sempre uma tabela com os mesmos números. */
(function (P) {
  "use strict";
  const U = P.util;
  const { h, trocar } = P.ui;

  /* Marcas redondas para o eixo: 0, 500, 1.000... */
  function marcas(min, max, n) {
    const faixa = max - min || 1, bruto = faixa / (n || 4), p = Math.pow(10, Math.floor(Math.log10(bruto)));
    const passo = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= bruto - 1e-9);
    const r = [];
    for (let v = Math.floor(min / passo) * passo; v < max + passo * 0.999; v += passo) r.push(U.arred(v, 6));
    return r;
  }

  /* Desenha na largura que tiver e redesenha quando ela muda. Com op.largura, desenha uma vez (impressão). */
  function quadro(op, desenhar) {
    const area = h("div"), dica = h("div", { class: "dica", hidden: true, "aria-hidden": "true" });
    const caixa = h("div", { class: "grafico" }, area, dica);
    let ultima = 0;
    const fazer = (w) => { if (w > 40 && Math.abs(w - ultima) >= 1) { ultima = w; dica.hidden = true; trocar(area, desenhar(w)); } };
    caixa.dizer = (x, titulo, linhas) => {
      if (titulo == null) { dica.hidden = true; return; }
      trocar(dica, h("strong", null, titulo), linhas.map((l) => h("span", null, l[2] && h("i", { class: "cor-" + l[2] }), l[0] && h("em", null, l[0]), h("b", null, l[1]))));
      dica.hidden = false;
      const w = dica.offsetWidth;
      dica.style.left = Math.max(0, Math.min(ultima - w, x - w / 2)) + "px";
    };
    if (op.largura) fazer(op.largura);
    /* O desenho muda a altura da caixa. Feito dentro do próprio aviso de tamanho, o navegador acusa um laço, que
       no iPhone aparece como "Script error."; por isso fica para o quadro seguinte. */
    else new ResizeObserver((e) => { const w = Math.floor(e[0].contentRect.width); requestAnimationFrame(() => fazer(w)); }).observe(caixa);
    return caixa;
  }

  /* Dica por faixa: mouse, toque e setas do teclado chegam ao mesmo lugar */
  function interagir(svg, n, x0, passo, ativar) {
    let k = -1;
    const ir = (i) => { k = Math.max(0, Math.min(n - 1, i)); ativar(k); };
    svg.addEventListener("pointermove", (e) => ir(Math.floor((e.clientX - svg.getBoundingClientRect().left - x0) / passo)));
    svg.addEventListener("pointerdown", (e) => ir(Math.floor((e.clientX - svg.getBoundingClientRect().left - x0) / passo)));
    svg.addEventListener("pointerleave", () => { k = -1; ativar(-1); });
    svg.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") ir(k + 1); else if (e.key === "ArrowLeft") ir(k < 0 ? n - 1 : k - 1); else return; e.preventDefault(); });
    svg.addEventListener("blur", () => { k = -1; ativar(-1); });
  }
  const larguraTexto = (t) => String(t).length * 6.4; // Public Sans 11 px
  /* Rótulos do eixo de baixo: só os que cabem, sempre com o último */
  function rotulosX(dados, passo, x, y) {
    const maior = Math.max.apply(null, dados.map((d) => larguraTexto(d.rotulo))) + 10;
    const pulo = Math.max(1, Math.ceil(maior / passo));
    return dados.map((d, i) => ((dados.length - 1 - i) % pulo === 0 ? h("text", { class: "eixo", x: x(i), y, "text-anchor": "middle" }, d.rotulo) : null));
  }
  function grade(ms, y, x0, x1, formato) {
    return ms.map((v) => h("g", null, h("line", { class: v === 0 ? "base" : "grade", x1: x0, x2: x1, y1: y(v), y2: y(v) }), h("text", { class: "eixo", x: x0 - 8, y: y(v) + 4, "text-anchor": "end" }, formato(v))));
  }
  /* Barra com a ponta arredondada e o pé reto */
  function barra(x, y0, y1, l, classe) {
    const alto = Math.abs(y1 - y0), r = Math.min(4, l / 2, alto), s = y1 < y0 ? 1 : -1;
    if (alto < 0.5) return null;
    return h("path", { class: classe, d: `M${x},${y0} V${y1 + s * r} Q${x},${y1} ${x + r},${y1} H${x + l - r} Q${x + l},${y1} ${x + l},${y1 + s * r} V${y0} Z` });
  }

  /* dados: [{ rotulo, titulo, valor, extra: [[nome, valor]] }] */
  function colunas(op) {
    const f = op.formato || U.curto, cheio = op.cheio || U.dinheiro, d = op.dados;
    const q = quadro(op, (w) => {
      const alt = op.altura || 220, ms = marcas(0, Math.max.apply(null, d.map((x) => x.valor).concat(1)));
      const x0 = Math.max.apply(null, ms.map((m) => larguraTexto(f(m)))) + 14, topo = 22, pe = alt - 24, max = ms[ms.length - 1];
      const passo = (w - x0 - 4) / d.length, l = Math.min(24, Math.max(2, passo - 2)), y = (v) => pe - (v / max) * (pe - topo), cx = (i) => x0 + passo * (i + 0.5);
      const maior = d.reduce((m, x, i) => (x.valor > d[m].valor ? i : m), 0);
      const barras = d.map((x, i) => barra(cx(i) - l / 2, pe, y(x.valor), l, "serie"));
      const svg = h("svg", { width: w, height: alt, role: "img", tabindex: "0", "aria-label": op.titulo + ". Maior valor: " + d[maior].titulo + ", " + cheio(d[maior].valor) + ". Use as setas para percorrer." },
        grade(ms, y, x0, w, f), barras, d[maior].valor > 0 && h("text", { class: "valor", x: Math.min(w - larguraTexto(f(d[maior].valor)) / 2 - 2, cx(maior)), y: y(d[maior].valor) - 7, "text-anchor": "middle" }, f(d[maior].valor)),
        rotulosX(d, passo, cx, alt - 6));
      interagir(svg, d.length, x0, passo, (k) => {
        barras.forEach((b, i) => b && b.classList.toggle("apagada", k >= 0 && i !== k));
        if (k < 0) q.dizer(0, null); else q.dizer(cx(k), d[k].titulo, [["", cheio(d[k].valor)]].concat(d[k].extra || []));
      });
      return svg;
    });
    return q;
  }

  /* Entradas para cima, saídas para baixo, na mesma escala. dados: [{ rotulo, titulo, cima, baixo }] */
  function espelho(op) {
    const f = op.formato || U.curto, d = op.dados;
    const q = quadro(op, (w) => {
      const alt = op.altura || 200, ms = marcas(-Math.max.apply(null, d.map((x) => x.baixo).concat(1)), Math.max.apply(null, d.map((x) => x.cima).concat(1)));
      const min = ms[0], max = ms[ms.length - 1], x0 = Math.max.apply(null, ms.map((m) => larguraTexto(f(Math.abs(m))))) + 14, topo = 10, pe = alt - 24;
      const passo = (w - x0 - 4) / d.length, l = Math.min(24, Math.max(2, passo - 2)), y = (v) => pe - ((v - min) / (max - min)) * (pe - topo), cx = (i) => x0 + passo * (i + 0.5);
      const grupos = d.map((x, i) => h("g", { class: x.previsto ? "previsto" : null }, barra(cx(i) - l / 2, y(0) - 1, y(x.cima) - 1, l, "entrada"), barra(cx(i) - l / 2, y(0) + 1, y(-x.baixo) + 1, l, "saida")));
      const svg = h("svg", { width: w, height: alt, role: "img", tabindex: "0", "aria-label": op.titulo + ". Use as setas para percorrer." }, grade(ms, y, x0, w, (v) => f(Math.abs(v))), grupos, rotulosX(d, passo, cx, alt - 6));
      interagir(svg, d.length, x0, passo, (k) => {
        grupos.forEach((g, i) => g.classList.toggle("apagada", k >= 0 && i !== k));
        if (k < 0) q.dizer(0, null); else q.dizer(cx(k), d[k].titulo, [["Entradas", U.dinheiro(d[k].cima), "entrada"], ["Saídas", U.dinheiro(d[k].baixo), "saida"]]);
      });
      return svg;
    });
    return h("div", null, h("p", { class: "legenda" }, h("span", null, h("i", { class: "cor-entrada" }), "Entradas"), h("span", null, h("i", { class: "cor-saida" }), "Saídas"), d.some((x) => x.previsto) && h("span", { class: "legenda-nota" }, "mais claro: previsto")), q);
  }

  /* Saldo ao longo do tempo. O trecho previsto sai tracejado. dados: [{ rotulo, titulo, valor, previsto }] */
  function linha(op) {
    const f = op.formato || U.curto, d = op.dados;
    const q = quadro(op, (w) => {
      const alt = op.altura || 220, vs = d.map((x) => x.valor), ms = marcas(Math.min(0, Math.min.apply(null, vs)), Math.max(1, Math.max.apply(null, vs)));
      const min = ms[0], max = ms[ms.length - 1], x0 = Math.max.apply(null, ms.map((m) => larguraTexto(f(m)))) + 14, topo = 14, pe = alt - 24, dir = 14;
      const passo = (w - x0 - dir) / d.length, y = (v) => pe - ((v - min) / (max - min)) * (pe - topo), cx = (i) => x0 + passo * (i + 0.5);
      const caminho = (de, ate) => d.slice(de, ate + 1).map((x, i) => (i ? "L" : "M") + cx(de + i).toFixed(1) + "," + y(x.valor).toFixed(1)).join("");
      const corte = d.findIndex((x) => x.previsto), feito = corte < 0 ? d.length - 1 : corte - 1;
      const cruz = h("line", { class: "cruz", y1: topo, y2: pe, visibility: "hidden" }), ponto = h("circle", { class: "ponto", r: 5, visibility: "hidden" });
      const menor = d.reduce((m, x, i) => (x.valor < d[m].valor ? i : m), 0), alvo = op.marcar === "menor" && d[menor].valor < 0 ? menor : d.length - 1;
      const rotulo = f(d[alvo].valor), rx = Math.max(x0 + larguraTexto(rotulo) / 2, Math.min(w - larguraTexto(rotulo) / 2 - 2, cx(alvo)));
      const svg = h("svg", { width: w, height: alt, role: "img", tabindex: "0", "aria-label": op.titulo + ". Vai de " + U.dinheiro(d[0].valor) + " a " + U.dinheiro(d[d.length - 1].valor) + ". Use as setas para percorrer." },
        grade(ms, y, x0, w, f),
        corte > 0 && h("g", null, h("line", { class: "hoje", x1: cx(feito), x2: cx(feito), y1: topo, y2: pe }), h("text", { class: "eixo", x: cx(feito) + 5, y: topo + 8 }, "hoje")),
        h("path", { class: "area", d: caminho(0, d.length - 1) + `L${cx(d.length - 1)},${y(0)}L${cx(0)},${y(0)}Z` }),
        feito >= 0 && h("path", { class: "traco", d: caminho(0, feito) }), corte >= 0 && h("path", { class: "traco tracejado", d: caminho(Math.max(0, feito), d.length - 1) }),
        h("circle", { class: "ponto", r: 4, cx: cx(alvo), cy: y(d[alvo].valor) }), h("text", { class: "valor", x: rx, y: Math.max(11, y(d[alvo].valor) - 10), "text-anchor": "middle" }, rotulo),
        cruz, ponto, rotulosX(d, passo, cx, alt - 6));
      interagir(svg, d.length, x0, passo, (k) => {
        [cruz, ponto].forEach((e) => e.setAttribute("visibility", k < 0 ? "hidden" : "visible"));
        if (k < 0) { q.dizer(0, null); return; }
        cruz.setAttribute("x1", cx(k)); cruz.setAttribute("x2", cx(k)); ponto.setAttribute("cx", cx(k)); ponto.setAttribute("cy", y(d[k].valor));
        q.dizer(cx(k), d[k].titulo + (d[k].previsto ? " (previsto)" : ""), [["Saldo", U.dinheiro(d[k].valor)]].concat(d[k].extra || []));
      });
      return svg;
    });
    return q;
  }

  /* Barras deitadas, uma por linha. dados: [{ nome, valor, nota }] */
  function barras(op) {
    const max = Math.max.apply(null, op.dados.map((x) => x.valor).concat(0.01)), cheio = op.cheio || U.dinheiro;
    return h("ol", { class: "barras", "aria-label": op.titulo }, op.dados.map((x) => h("li", null,
      h("span", { class: "barras-nome" }, x.nome, x.nota && h("small", null, x.nota)), h("span", { class: "barras-trilho", "aria-hidden": "true" }, h("span", { style: { width: Math.max(0.5, (Math.max(0, x.valor) / max) * 100) + "%" } })), h("span", { class: "barras-valor" }, cheio(x.valor, x)))));
  }

  /* Dia da semana x hora, do claro ao escuro. É uma tabela de verdade: o leitor de tela lê os números. */
  function mapa(op) {
    const max = Math.max.apply(null, op.linhas.map((l) => Math.max.apply(null, l.valores)).concat(0.01));
    const passo = (v) => (v <= 0 ? 0 : Math.min(6, 1 + Math.floor((v / max) * 5.999)));
    return h("div", { class: "mapa-caixa" }, h("table", { class: "mapa" }, h("caption", { class: "so-leitor" }, op.titulo),
      h("thead", null, h("tr", null, h("td", { class: "mapa-canto" }), op.colunas.map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", null, op.linhas.map((l) => h("tr", null, h("th", { scope: "row" }, l.nome), l.valores.map((v, i) => h("td", { class: "tom-" + passo(v), title: l.nome + ", " + op.colunas[i] + ": " + op.cheio(v) }, h("span", { class: "so-leitor" }, op.cheio(v)))))))),
      h("p", { class: "mapa-escala", "aria-hidden": "true" }, op.menos || "menos", [1, 2, 3, 4, 5, 6].map((k) => h("i", { class: "tom-" + k })), op.mais || "mais"));
  }

  P.graficos = { colunas, espelho, linha, barras, mapa, marcas };
})((globalThis.Padaria = globalThis.Padaria || {}));
