/* Padaria: etiquetas de preço. Uma folha A4 para recortar, com os produtos escolhidos.
   Quando um preço muda, a etiqueta do balcão precisa mudar junto: por isso a lista começa pelos que mudaram. */
(function (P) {
  "use strict";
  const U = P.util, ui = P.ui, C = P.comum;
  const { h, trocar, icone, aviso, dialogo, campo } = ui;

  const TAMANHOS = [{ v: "pequena", t: "Pequena", medida: "6,3 × 3,9 cm" }, { v: "media", t: "Média", medida: "9,5 × 5,5 cm" }, { v: "placa", t: "Placa", medida: "19 × 13,6 cm, com números de 5 cm" }];
  const DIAS = 7;
  const jeito = { tamanho: "media", descricao: false }; // fica enquanto o aplicativo está aberto

  async function abrir(escolhidos) {
    const D = P.app.D, todos = Array.from(D.est.produtos.values()).filter((p) => p.ativo && p.tipo !== "Insumo" && p.preco > 0).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    if (!todos.length) { aviso("Nenhum produto à venda com preço ainda.", { tipo: "alerta" }); return; }
    const mexidos = new Set((await D.alteracoes(U.somaDias(U.hoje(), -DIAS), U.hoje())).filter((r) => r.tipo === "Produto" && r.mudou.some((m) => m[0] === "Preço")).map((r) => r.alvo));
    const novos = todos.filter((p) => mexidos.has(p.id)), marcados = new Set(escolhidos || novos.map((p) => p.id));
    [todos, novos].forEach((l) => l.sort((a, b) => marcados.has(b.id) - marcados.has(a.id))); // o que já vem marcado fica à vista
    const categorias = Array.from(new Set(todos.map((p) => p.categoria).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"));
    const nota = h("p", { class: "nota" }), lista = h("div", { class: "marcaveis" });
    const quais = ui.escolha([novos.length && { v: "novos", t: "Preço mudou nos últimos " + DIAS + " dias (" + novos.length + ")" }, { v: "", t: "Todos à venda (" + todos.length + ")" }].filter(Boolean).concat(categorias.map((c) => ({ v: "c:" + c, t: c }))), novos.length ? "novos" : "", { onchange: () => listar() });
    const vistos = () => { const q = quais.ler(); return q === "novos" ? novos : q ? todos.filter((p) => p.categoria === q.slice(2)) : todos; };
    const tamanho = ui.segmentos(TAMANHOS, jeito.tamanho, (v) => { jeito.tamanho = v; contar(); }, "Tamanho");
    const descricao = ui.chave("Escrever a descrição do produto", jeito.descricao, { aoMudar: (v) => { jeito.descricao = v; } });
    const tudo = h("button", { type: "button", class: "elo", onclick: () => { const v = vistos(), tirar = v.every((p) => marcados.has(p.id)); v.forEach((p) => (tirar ? marcados.delete(p.id) : marcados.add(p.id))); listar(); } });
    let botao = null;
    function contar() {
      const t = TAMANHOS.find((x) => x.v === jeito.tamanho), n = marcados.size, v = vistos();
      nota.textContent = t.medida + ". " + (n ? U.plural(n, "etiqueta", "etiquetas") + " em " + U.plural(Math.ceil(n / P.impressao.POR_FOLHA[t.v]), "folha", "folhas") + " A4." : "Marque os produtos.");
      tudo.textContent = v.length && v.every((p) => marcados.has(p.id)) ? "Desmarcar todos" : "Marcar todos";
      if (botao) botao.disabled = !n;
    }
    function listar() {
      trocar(lista, vistos().map((p) => { const e = h("input", { type: "checkbox", checked: marcados.has(p.id), onchange: () => { if (e.checked) marcados.add(p.id); else marcados.delete(p.id); contar(); } }); return h("label", null, e, h("span", null, p.nome), h("span", { class: "forte" }, U.dinheiro(p.preco) + " " + p.unidade)); }));
      contar();
    }
    const ok = await dialogo({ titulo: "Etiquetas de preço", foco: quais,
      corpo: ({ principal }) => { botao = principal; listar(); return h("div", { class: "prosa" }, h("div", { class: "campo" }, h("p", { class: "rotulo" }, "Tamanho"), tamanho, nota), campo("Produtos", quais), h("div", null, tudo, lista), descricao); },
      acoes: [{ texto: "Voltar", valor: false }, { texto: "Imprimir", icone: "printer", principal: true, valor: true }] });
    if (ok) await P.impressao.etiquetas(todos.filter((p) => marcados.has(p.id)), jeito.tamanho, jeito.descricao);
  }

  P.etiquetas = { abrir };
})((globalThis.Padaria = globalThis.Padaria || {}));
