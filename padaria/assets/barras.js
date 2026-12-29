/* Padaria: código de barras para as etiquetas. EAN de 8, 12 e 13 dígitos, com o dígito verificador certo, sai como EAN.
   O resto, como o código interno do produto, sai em Code 128, que qualquer leitor de balcão também lê. */
(function (P) {
  "use strict";
  /* Code 128: largura de cada barra e espaço, dos símbolos 0 a 105. O 106 é o fim */
  const L128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112").split(" ");
  const IMPAR = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" ");
  const PARES = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(" "); // o primeiro dígito do EAN-13 vai na escolha das outras seis
  const troca = (b) => b.replace(/./g, (x) => (x === "1" ? "0" : "1"));
  const DIREITA = IMPAR.map(troca), PAR = DIREITA.map((b) => Array.from(b).reverse().join(""));

  /* Dígito verificador de EAN: pesos 3 e 1 a partir da direita */
  function certo(txt) {
    if (!/^(\d{8}|\d{12}|\d{13})$/.test(txt)) return false;
    const d = Array.from(txt, Number), fim = d.pop();
    return (10 - (d.reverse().reduce((s, x, k) => s + x * (k % 2 ? 1 : 3), 0) % 10)) % 10 === fim;
  }
  function ean(txt) {
    if (txt.length === 12) txt = "0" + txt; // UPC-A é um EAN-13 que começa em zero
    const metade = txt.length === 8 ? 4 : 6, esq = txt.length === 8 ? txt.slice(0, 4) : txt.slice(1, 7), par = txt.length === 8 ? "LLLL" : PARES[+txt[0]];
    return "101" + Array.from(esq, (d, k) => (par[k] === "L" ? IMPAR : PAR)[+d]).join("") + "01010" + Array.from(txt.slice(-metade), (d) => DIREITA[+d]).join("") + "101";
  }
  function code128(txt) {
    const pares = /^(\d\d)+$/.test(txt), v = pares ? txt.match(/\d\d/g).map(Number) : Array.from(txt, (c) => c.charCodeAt(0) - 32); // dois dígitos por símbolo quando dá
    const inicio = pares ? 105 : 104;
    const soma = v.reduce((s, x, k) => s + x * (k + 1), inicio) % 103;
    return [inicio].concat(v, soma, 106).map((n) => Array.from(L128[n], (l, k) => (k % 2 ? "0" : "1").repeat(+l)).join("")).join("");
  }
  /* { tipo, bits, margem } ou null, quando o texto não cabe em código de barras. A margem branca faz parte: sem ela o leitor não acha o começo */
  function ler(txt) {
    txt = String(txt == null ? "" : txt).trim();
    if (certo(txt)) return { tipo: txt.length === 8 ? "EAN-8" : "EAN-13", texto: txt, bits: ean(txt), margem: txt.length === 8 ? 7 : 11 };
    return /^[ -~]{1,30}$/.test(txt) ? { tipo: "Code 128", texto: txt, bits: code128(txt), margem: 10 } : null;
  }
  /* A largura fica com quem chama, em módulos: cada barra precisa de 0,25 mm ou mais para o leitor pegar */
  function svg(c) {
    const { h } = P.ui, n = c.bits.length + c.margem * 2;
    let d = "", k = 0;
    c.bits.replace(/1+|0+/g, (t) => { if (t[0] === "1") d += "M" + (k + c.margem) + " 0h" + t.length + "v10h-" + t.length + "z"; k += t.length; return t; });
    return h("svg", { viewBox: "0 0 " + n + " 10", preserveAspectRatio: "none", "shape-rendering": "crispEdges", role: "img", "aria-label": "Código de barras " + c.texto }, h("path", { d, fill: "currentColor" }));
  }
  P.barras = { certo, ler, svg };
})((globalThis.Padaria = globalThis.Padaria || {}));
