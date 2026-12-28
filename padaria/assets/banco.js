/* Padaria: armazenamento no aparelho (IndexedDB).
   Uma mudança entra inteira ou não entra: venda, estoque e fila vão na mesma transação. */
(function (P) {
  "use strict";
  const LOJAS = ["kv", "vendas", "movimentos", "alteracoes", "fila"];
  const FIM = "\uffff";

  /* ---------------- no navegador ---------------- */
  const pedir = (r) => new Promise((ok, falhou) => { r.onsuccess = () => ok(r.result); r.onerror = () => falhou(r.error); });

  const naoGravou = (e) => new Error(e && e.name === "QuotaExceededError" ? "Este aparelho está sem espaço, e nada foi gravado. Libere espaço e tente de novo." : "Este aparelho não conseguiu gravar. Feche e abra o aplicativo, e tente de novo.", { cause: e });

  /* aoPerder: o navegador fechou a base por conta própria, por exemplo porque alguém limpou os dados dele */
  async function abrirNavegador(nome, aoPerder) {
    const r = indexedDB.open(nome, 2);
    r.onupgradeneeded = (e) => {
      const d = r.result;
      if (e.oldVersion < 1) {
        d.createObjectStore("kv");
        d.createObjectStore("vendas", { keyPath: "id" }).createIndex("data", "data");
        const m = d.createObjectStore("movimentos", { keyPath: "id" });
        m.createIndex("data", "data");
        m.createIndex("p", "p");
        d.createObjectStore("fila", { keyPath: "n" });
      }
      if (e.oldVersion < 2) {
        const a = d.createObjectStore("alteracoes", { keyPath: "id" });
        a.createIndex("data", "data");
        a.createIndex("alvo", "alvo");
      }
    };
    const bd = await pedir(r);
    bd.onversionchange = () => bd.close();
    if (aoPerder) bd.onclose = aoPerder;
    const ler = (loja) => bd.transaction(loja).objectStore(loja);

    return {
      async ler(chaves) {
        const loja = ler("kv"), r = {};
        await Promise.all(chaves.map((k) => pedir(loja.get(k)).then((v) => { r[k] = v; })));
        return r;
      },
      /* { kv: {chave: valor}, por: {loja: [docs]}, tirar: {loja: [ids]}, limpar: [lojas] } */
      mudar(l) {
        return new Promise((ok, falhou) => {
          /* "strict" espera o disco confirmar: queda de luz não leva a venda embora */
          const t = bd.transaction(LOJAS, "readwrite", { durability: "strict" });
          t.oncomplete = () => ok();
          t.onabort = () => falhou(t.error); // qualquer erro dentro da transação termina aqui
          (l.limpar || []).forEach((n) => t.objectStore(n).clear());
          Object.keys(l.tirar || {}).forEach((n) => l.tirar[n].forEach((id) => t.objectStore(n).delete(id)));
          Object.keys(l.por || {}).forEach((n) => l.por[n].forEach((doc) => t.objectStore(n).put(doc)));
          Object.keys(l.kv || {}).forEach((k) => (l.kv[k] === undefined ? t.objectStore("kv").delete(k) : t.objectStore("kv").put(l.kv[k], k)));
        }).catch((e) => { throw naoGravou(e); });
      },
      um: (loja, id) => pedir(ler(loja).get(id)),
      todos: (loja) => pedir(ler(loja).getAll()),
      contar: (loja) => pedir(ler(loja).count()),
      periodo: (loja, de, ate) => pedir(ler(loja).index("data").getAll(IDBKeyRange.bound(de, ate + FIM))),
      doProduto: (p) => pedir(ler("movimentos").index("p").getAll(p)),
      doAlvo: (alvo) => pedir(ler("alteracoes").index("alvo").getAll(alvo)),
      ultimos(loja, n) {
        return new Promise((ok, falhou) => {
          const lista = [], c = ler(loja).index("data").openCursor(null, "prev");
          c.onerror = () => falhou(c.error);
          c.onsuccess = () => { const x = c.result; if (!x || lista.length >= n) ok(lista); else { lista.push(x.value); x.continue(); } };
        });
      },
      primeiraData: (loja) => pedir(ler(loja).index("data").openKeyCursor()).then((c) => (c ? c.key : "")),
    };
  }

  /* ---------------- na memória: testes e navegador sem IndexedDB ---------------- */
  function abrirMemoria() {
    const L = {};
    LOJAS.forEach((n) => { L[n] = new Map(); });
    const copia = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
    const chave = (loja, d) => (loja === "fila" ? d.n : d.id);
    const porData = (loja) => Array.from(L[loja].values()).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
    return {
      temporario: true,
      async ler(chaves) { const r = {}; chaves.forEach((k) => { r[k] = copia(L.kv.get(k)); }); return r; },
      async mudar(l) {
        (l.limpar || []).forEach((n) => L[n].clear());
        Object.keys(l.tirar || {}).forEach((n) => l.tirar[n].forEach((id) => L[n].delete(id)));
        Object.keys(l.por || {}).forEach((n) => l.por[n].forEach((d) => L[n].set(chave(n, d), copia(d))));
        Object.keys(l.kv || {}).forEach((k) => (l.kv[k] === undefined ? L.kv.delete(k) : L.kv.set(k, copia(l.kv[k]))));
      },
      um: async (loja, id) => copia(L[loja].get(id)),
      todos: async (loja) => copia(Array.from(L[loja].values()).sort((a, b) => (chave(loja, a) < chave(loja, b) ? -1 : 1))),
      contar: async (loja) => L[loja].size,
      periodo: async (loja, de, ate) => copia(porData(loja).filter((d) => d.data >= de && d.data <= ate + FIM)),
      doProduto: async (p) => copia(porData("movimentos").filter((m) => m.p === p)),
      doAlvo: async (alvo) => copia(porData("alteracoes").filter((r) => r.alvo === alvo)),
      ultimos: async (loja, n) => copia(porData(loja).reverse().slice(0, n)),
      primeiraData: async (loja) => (porData(loja)[0] || { data: "" }).data,
    };
  }

  P.banco = {
    async abrir(nome, aoPerder) {
      try { if (globalThis.indexedDB) return await abrirNavegador(nome, aoPerder); } catch (e) { console.warn("IndexedDB indisponível:", e); }
      return abrirMemoria();
    },
    memoria: abrirMemoria,
  };
})((globalThis.Padaria = globalThis.Padaria || {}));
