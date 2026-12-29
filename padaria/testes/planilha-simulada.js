/* Planilha do Google em memória, para testar planilha/Codigo.gs sem conta Google.
   Imita o que costuma quebrar script de verdade: grade com limite, dimensões exatas no
   setValues, texto que vira número ou data, "40%" que vira 0,4, "=" que vira fórmula, célula
   de 50 mil caracteres e fuso da planilha diferente do fuso do computador. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

function criarPlanilha(op) {
  op = op || {};
  const sim = { fuso: op.fuso || "America/Sao_Paulo", relogio: op.relogio || (() => Date.now()), formulas: 0, avisos: [], respostas: [], propriedades: {}, publicada: true, pararEm: 0, passos: 0, chamadas: 0, entre: null, tocadas: null };

  /* todo passo que muda a planilha ou as propriedades passa por aqui, e pode falhar */
  function passo() {
    sim.passos++;
    if (sim.pararEm && sim.passos === sim.pararEm) throw new Error("Service Spreadsheets failed while accessing document");
  }

  class Data extends Date {
    constructor(...a) { if (a.length) super(...a); else super(sim.relogio()); }
    static now() { return sim.relogio(); }
  }

  /* ---------- fuso ---------- */
  function partes(d, fuso) {
    const p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return p;
  }
  const comSinal = (b) => Array.from(b, (x) => (x > 127 ? x - 256 : x)); // o Google devolve bytes de -128 a 127
  const Utilities = {
    DigestAlgorithm: { MD5: "md5", SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
    getUuid: () => crypto.randomUUID(),
    computeDigest: (alg, txt) => comSinal(crypto.createHash(alg).update(txt, "utf8").digest()),
    computeHmacSha256Signature(valor, chave, charset) {
      if (typeof valor !== "string" || typeof chave !== "string" || charset !== "utf8") throw new Error("computeHmacSha256Signature");
      return comSinal(crypto.createHmac("sha256", chave).update(valor, "utf8").digest());
    },
    base64Encode: (b) => Buffer.from(b.map((x) => (x + 256) % 256)).toString("base64"),
    base64EncodeWebSafe: (txt) => Buffer.from(txt, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    formatDate(d, fuso, fmt) {
      if (!(d instanceof Date)) throw new Error("formatDate: não é data");
      const p = partes(d, fuso);
      const dia = p.year + "-" + p.month + "-" + p.day;
      if (fmt === "yyyy-MM-dd") return dia;
      if (fmt === "yyyy-MM-dd'T'HH:mm:ss") return dia + "T" + p.hour + ":" + p.minute + ":" + p.second;
      throw new Error("Formato não simulado: " + fmt);
    },
    parseDate(txt, fuso, fmt) {
      if (fmt !== "yyyy-MM-dd'T'HH:mm:ss") throw new Error("Formato não simulado: " + fmt);
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(txt)) throw new Error('Unparseable date: "' + txt + '"');
      let t = Date.parse(txt + "Z");
      for (let k = 0; k < 2; k++) { const p = partes(new Date(t), fuso); t += Date.parse(txt + "Z") - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`); }
      return new Data(t);
    },
  };

  /* ---------- grade ---------- */
  class Faixa {
    constructor(sh, l, c, nl, nc) {
      [l, c, nl, nc].forEach((x) => { if (!Number.isInteger(x) || x < 1) throw new Error("Intervalo inválido em " + sh.nome + ": " + [l, c, nl, nc]); });
      if (l + nl - 1 > sh.maxL || c + nc - 1 > sh.maxC) throw new Error("As coordenadas do intervalo estão fora das dimensões da página (" + sh.nome + ").");
      Object.assign(this, { sh, l, c, nl, nc });
    }
    getSheet() { return this.sh; }
    getRow() { return this.l; }
    getColumn() { return this.c; }
    getLastRow() { return this.l + this.nl - 1; }
    getLastColumn() { return this.c + this.nc - 1; }
    getValues() {
      sim.chamadas++;
      const r = [];
      for (let i = 0; i < this.nl; i++) {
        const o = this.sh.dados[this.l - 1 + i] || [];
        const linha = new Array(this.nc);
        for (let j = 0; j < this.nc; j++) { const v = o[this.c - 1 + j]; linha[j] = v === undefined ? "" : v instanceof Date ? new Data(v.getTime()) : v; }
        r.push(linha);
      }
      return r;
    }
    getValue() { return this.getValues()[0][0]; }
    setValues(m) {
      sim.chamadas++;
      passo();
      if (!Array.isArray(m) || m.length !== this.nl) throw new Error("O número de linhas nos dados não corresponde ao do intervalo: " + (m && m.length) + " x " + this.nl);
      m.forEach((l) => { if (!Array.isArray(l) || l.length !== this.nc) throw new Error("O número de colunas nos dados não corresponde ao do intervalo: " + (l && l.length) + " x " + this.nc); });
      m.forEach((l, i) => l.forEach((v, j) => this.sh.gravar(this.l - 1 + i, this.c - 1 + j, v)));
      return this;
    }
    setValue(v) { return this.setValues(Array.from({ length: this.nl }, () => new Array(this.nc).fill(v))); }
    clearContent() { passo(); for (let i = 0; i < this.nl; i++) { const o = this.sh.dados[this.l - 1 + i]; if (o) for (let j = 0; j < this.nc; j++) o[this.c - 1 + j] = ""; } return this; }
    setNumberFormat(f) {
      if (typeof f !== "string" || !f) throw new Error("formato");
      const inteira = this.l === 2 && this.nl === this.sh.maxL - 1;
      for (let j = this.c - 1; j < this.c - 1 + this.nc; j++) {
        if (this.l === 1 && this.nl === 1) this.sh.fmtCab[j] = f;
        else if (inteira) { this.sh.fmt[j] = f; Object.keys(this.sh.fmtCel).forEach((k) => { if (k.endsWith("," + j)) delete this.sh.fmtCel[k]; }); }
        else for (let i = 0; i < this.nl; i++) this.sh.fmtCel[this.l - 1 + i + "," + j] = f;
      }
      return this;
    }
    getNumberFormat() { sim.chamadas++; return this.sh.formato(this.l - 1, this.c - 1) || "0.###############"; }
    setFontWeight() { return this; }
    setFontColor() { return this; }
    setBackground() { return this; }
    setNote(n) { if (typeof n !== "string") throw new Error("nota"); return this; }
    setDataValidation(r) { if (!r) throw new Error("validação"); return this; }
    setWrapStrategy(w) { if (w !== "CLIP") throw new Error("quebra"); return this; }
    sort(k) { // a pessoa clicou em "ordenar"
      const col = typeof k === "number" ? k : k.column, asc = typeof k === "number" || k.ascending !== false;
      const bloco = this.sh.dados.slice(this.l - 1, this.l - 1 + this.nl).map((x) => x || []);
      const val = (x) => (x[col - 1] instanceof Date ? x[col - 1].getTime() : x[col - 1] === undefined ? "" : x[col - 1]);
      bloco.sort((a, b) => { const x = val(a), y = val(b); if (x === y) return 0; if (x === "") return 1; if (y === "") return -1; return (x < y ? -1 : 1) * (asc ? 1 : -1); });
      bloco.forEach((x, i) => { this.sh.dados[this.l - 1 + i] = x; });
      return this;
    }
  }

  class Aba {
    constructor(nome) { Object.assign(this, { nome, maxL: 1000, maxC: 26, dados: [], fmt: [], fmtCab: [], fmtCel: {}, ocultas: new Set(), oculta: false, protegida: false }); }
    formato(i, j) { return i === 0 ? this.fmtCab[j] : this.fmtCel[i + "," + j] || this.fmt[j]; }
    gravar(i, j, v) {
      if (v === null || v === undefined) v = "";
      if (typeof v === "number" && !isFinite(v)) throw new Error("Número inválido na célula");
      if (typeof v === "string") {
        if (v.length > 50000) throw new Error("A entrada contém mais do que o máximo de 50000 caracteres em uma única célula.");
        const fmt = this.formato(i, j), pct = /^(-?[\d.,]+)\s*%$/.exec(v);
        if (v[0] === "=") { sim.formulas++; v = "#ERROR!"; }
        else if (fmt !== "@" && pct && typeof interpretar(pct[1]) === "number") {
          v = Number((interpretar(pct[1]) / 100).toPrecision(12));
          if (op.porcento !== "fica") this.fmtCel[i + "," + j] = /[.,]/.test(pct[1]) ? "0.00%" : "0%"; // o Google troca o formato da célula; "fica" cobre o caso de não trocar
        }
        else if (fmt !== "@") v = interpretar(v);
      } else if (!(v instanceof Date) && typeof v !== "number" && typeof v !== "boolean") throw new Error("Valor não aceito na célula: " + JSON.stringify(v));
      while (this.dados.length <= i) this.dados.push([]);
      this.dados[i][j] = v;
      if (sim.tocadas) sim.tocadas.push(this.nome + "!" + (i + 1) + ":" + this.dados[0][j]);
    }
    getName() { return this.nome; }
    getMaxRows() { return this.maxL; }
    getMaxColumns() { return this.maxC; }
    getLastRow() { for (let i = this.dados.length - 1; i >= 0; i--) if ((this.dados[i] || []).some((v) => v !== "" && v !== undefined)) return i + 1; return 0; }
    getLastColumn() { let m = 0; this.dados.forEach((l) => (l || []).forEach((v, j) => { if (v !== "" && v !== undefined) m = Math.max(m, j + 1); })); return m; }
    getRange(l, c, nl, nc) { return new Faixa(this, l, c, nl === undefined ? 1 : nl, nc === undefined ? 1 : nc); }
    insertRowsAfter(l, n) { passo(); if (n < 1) throw new Error("linhas"); while (this.dados.length < l) this.dados.push([]); for (let k = 0; k < n && l < this.dados.length; k++) this.dados.splice(l, 0, []); this.maxL += n; return this; }
    insertColumnsAfter(c, n) { if (n < 1) throw new Error("colunas"); this.dados.forEach((l) => l.splice(c, 0, ...new Array(n).fill(""))); [this.fmt, this.fmtCab].forEach((f) => { while (f.length < c) f.push(undefined); f.splice(c, 0, ...new Array(n).fill(undefined)); }); this.maxC += n; return this; }
    deleteColumns(c, n) { this.dados.forEach((l) => l.splice(c - 1, n)); [this.fmt, this.fmtCab].forEach((f) => f.splice(c - 1, n)); this.maxC -= n; }
    deleteRow(l) { return this.deleteRows(l, 1); }
    deleteRows(l, n) {
      passo();
      if (n < 1 || l + n - 1 > this.maxL) throw new Error("linhas fora da página");
      if (this.maxL - n < 2) throw new Error("Não é possível excluir todas as linhas não congeladas.");
      this.dados.splice(l - 1, n);
      this.maxL -= n;
    }
    hideColumns(c) { this.ocultas.add(c); if (this.ocultas.size >= this.maxC) throw new Error("Não é possível ocultar todas as colunas."); }
    hideSheet() { if (pasta.abas.every((a) => a === this || a.oculta)) throw new Error("Não é possível ocultar a única aba visível."); this.oculta = true; return this; }
    setTabColor() { return this; }
    setColumnWidth(c, w) { if (!(w > 0)) throw new Error("largura"); return this; }
    setFrozenRows() {}
    protect() { const s = this; return { setDescription() { return this; }, setWarningOnly(b) { s.protegida = b; return this; } }; }
  }
  /* planilha em português: "12,5" vira número e "28/12/2026" vira data. "31/11/2026" fica como texto. */
  function interpretar(s) {
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s) || /^-?\d+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (m && new Date(Date.UTC(+m[3], m[2] - 1, +m[1])).getUTCDate() === +m[1] && m[2] >= 1 && m[2] <= 12) return Utilities.parseDate(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T00:00:00`, sim.fuso, "yyyy-MM-dd'T'HH:mm:ss");
    return s;
  }

  const ident = op.ident || "planilha-1";
  const pasta = {
    abas: [new Aba("Página1")], local: op.localidade || "en_US",
    getId: () => ident, getName: () => "Padaria (teste)", getUrl: () => "https://docs.google.com/spreadsheets/d/" + ident + "/edit",
    getSpreadsheetTimeZone: () => sim.fuso, setSpreadsheetTimeZone(f) { sim.fuso = f; }, getSpreadsheetLocale() { return this.local; }, setSpreadsheetLocale(l) { this.local = l; },
    getSheets() { return this.abas.slice(); }, getSheetByName(n) { return this.abas.find((a) => a.nome === n) || null; },
    insertSheet(n, k) { if (this.getSheetByName(n)) throw new Error("Já existe a aba " + n); const a = new Aba(n); this.abas.splice(k === undefined ? this.abas.length : k, 0, a); return a; },
    deleteSheet(a) { if (this.abas.length === 1) throw new Error("última aba"); this.abas.splice(this.abas.indexOf(a), 1); },
    toast(m) { sim.avisos.push(m); },
  };

  function guardar(k, v) {
    if (typeof v !== "string") throw new Error("propriedade " + k);
    if (v.length > 9216) throw new Error("Propriedade grande demais: " + k);
    sim.propriedades[k] = v;
  }

  let ctx;
  /* Publicar de novo troca o código e mantém as abas e as propriedades, como no Google */
  sim.publicar = (codigo) => {
    ctx = {
      Date: Data, JSON, Math, Object, Array, String, Number, isFinite, isNaN, Error, console, Utilities,
      SpreadsheetApp: {
        getActiveSpreadsheet: () => pasta, openById: (id) => { if (id !== ident) throw new Error("id"); return pasta; }, flush() {},
        newDataValidation: () => ({ requireValueInList(l) { if (!l.length) throw new Error("lista"); return this; }, setAllowInvalid() { return this; }, build() { return {}; } }),
        WrapStrategy: { CLIP: "CLIP" },
        /* sim.respostas: o que a pessoa responde em cada janela; sem nada, ela confirma */
        getUi: () => ({
          ButtonSet: { OK: "ok", OK_CANCEL: "ok/cancelar" }, Button: { OK: "OK", CANCEL: "CANCEL" }, createMenu: () => ({ addItem(t, f) { if (typeof ctx[f] !== "function") throw new Error("menu sem função: " + f); return this; }, addToUi() {} }),
          alert: (t, m, b) => { if (!b) throw new Error("botões"); sim.avisos.push(m); const r = b === "ok" ? "OK" : sim.respostas.shift(); return r === undefined ? "OK" : r; },
          prompt: (t, m, b) => { if (!b) throw new Error("botões"); sim.avisos.push(m); const r = sim.respostas.shift(); return { getSelectedButton: () => (r === undefined ? "CANCEL" : "OK"), getResponseText: () => String(r) }; },
        }),
      },
      PropertiesService: { getScriptProperties: () => ({
        getProperty: (k) => (k in sim.propriedades ? sim.propriedades[k] : null), getProperties: () => Object.assign({}, sim.propriedades), deleteProperty(k) { passo(); delete sim.propriedades[k]; return this; },
        setProperty(k, v) { passo(); guardar(k, v); return this; }, setProperties(m) { passo(); Object.keys(m).forEach((k) => guardar(k, m[k])); return this; },
      }) },
      LockService: { getScriptLock: () => ({ tryLock: () => !sim.ocupada, waitLock() { if (sim.ocupada) throw new Error("Lock timeout"); }, releaseLock() {} }) },
      ScriptApp: { getService: () => ({ getUrl: () => (sim.publicada ? "https://script.google.com/macros/s/ERRADO/dev" : null) }) },
      ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ t, setMimeType() { return this; }, getContent() { return this.t; } }) },
    };
    vm.createContext(ctx);
    vm.runInContext(codigo, ctx, { filename: "Codigo.gs" });

    /* gancho: o que a pessoa faz na planilha entre a leitura e a gravação do script */
    const gravar = ctx.gravar_;
    ctx.gravar_ = function () { const f = sim.entre; sim.entre = null; if (f) f(); return gravar.apply(null, arguments); };
    sim.script = ctx;
  };
  const original = fs.readFileSync(path.join(__dirname, "../planilha/Codigo.gs"), "utf8");
  sim.comChave = (chave) => original.replace("const CHAVE = 'TROQUE-ESTA-CHAVE'", "const CHAVE = '" + chave + "'");
  sim.publicar(op.codigo || (op.chave === null ? original : sim.comChave(op.chave || "chave-de-teste").replace("const APLICATIVO = ''", "const APLICATIVO = '" + (op.aplicativo || "") + "'")));

  sim.pasta = pasta;
  sim.instalar = () => ctx.instalar();
  sim.copia = () => JSON.stringify({ abas: pasta.abas.map((a) => [a.nome, a.dados.slice(0, a.getLastRow()).map((l) => Array.from(l, (v) => (v === undefined ? "" : v)))]), p: sim.propriedades });
  /* como na rede: texto vai, texto volta */
  sim.enviar = (pedido) => JSON.parse(ctx.doPost({ postData: { contents: typeof pedido === "string" ? pedido : JSON.stringify(pedido), type: "text/plain" } }).getContent());
  sim.titulos = (aba) => pasta.getSheetByName(aba).dados[0].map(String);
  sim.linhas = (aba) => {
    const a = pasta.getSheetByName(aba), t = sim.titulos(aba);
    return a.dados.slice(1, a.getLastRow()).map((l) => Object.fromEntries(t.map((k, j) => [k, l[j] === undefined ? "" : l[j]])));
  };
  /* alguém digitando na planilha: a célula interpreta o texto e o onEdit dispara */
  sim.digitar = (aba, linha, campos) => {
    const a = pasta.getSheetByName(aba), t = sim.titulos(aba);
    Object.keys(campos).forEach((k) => {
      const j = t.indexOf(k);
      if (j < 0) throw new Error("coluna " + k);
      if (linha > a.maxL) a.maxL = linha;
      a.gravar(linha - 1, j, campos[k]);
      ctx.onEdit({ source: pasta, range: a.getRange(linha, j + 1) });
    });
  };
  sim.ordenar = (aba, coluna, crescente) => { const a = pasta.getSheetByName(aba); if (a.getLastRow() > 2) a.getRange(2, 1, a.getLastRow() - 1, a.getLastColumn()).sort({ column: sim.titulos(aba).indexOf(coluna) + 1, ascending: crescente !== false }); };
  return sim;
}

module.exports = { criarPlanilha };
