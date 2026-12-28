/* Padaria: senhas e assinaturas.

   A senha nunca é guardada nem enviada. Dela sai uma chave ("k"), por uma conta demorada de
   propósito (PBKDF2), e da chave sai a "prova". A prova vai para a planilha e para todos os
   aparelhos: serve para conferir a senha, com ou sem internet, e não dá para voltar dela à chave.
   A chave assina cada registro, e é pela assinatura que a planilha sabe quem fez.

   As contas usam o navegador quando ele oferece (https). Aberto por http em rede interna ele não
   oferece, então há uma versão em JavaScript puro, que dá o mesmo resultado, só mais devagar. */
(function (P) {
  "use strict";
  const U = P.util;
  const VOLTAS = 600000; // recomendação atual da OWASP para PBKDF2 com SHA-256
  const LETRAS = "23456789abcdefghjkmnpqrstuvwxyz"; // sem 0, 1, i, l, o: ninguém confunde ao anotar

  /* ---------------- SHA-256 ---------------- */
  const K = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const INICIO = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Int32Array(64);

  /* Mistura um bloco de 16 palavras no estado "h", que muda no lugar */
  function misturar(h, bloco) {
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], i = h[7];
    for (let t = 0; t < 64; t++) {
      if (t < 16) W[t] = bloco[t];
      else {
        const x = W[t - 15], y = W[t - 2];
        W[t] = W[t - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + W[t - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10));
      }
      const t1 = (i + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
      const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      i = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += i;
  }
  const bytes = (txt) => new TextEncoder().encode(txt);
  const hex = (b) => Array.from(b, (x) => (x + 256).toString(16).slice(1)).join("");
  function deEstado(h) {
    const r = new Uint8Array(32);
    for (let k = 0; k < 8; k++) { r[k * 4] = h[k] >>> 24; r[k * 4 + 1] = h[k] >>> 16; r[k * 4 + 2] = h[k] >>> 8; r[k * 4 + 3] = h[k]; }
    return r;
  }
  /* Continua de um estado que já consumiu "feitos" bytes */
  function resumir(h, msg, feitos) {
    const bloco = new Int32Array(16), n = msg.length, blocos = Math.ceil((n + 9) / 64), total = (feitos + n) * 8;
    for (let b = 0; b < blocos; b++) {
      for (let k = 0; k < 16; k++) {
        let p = 0;
        for (let j = 0; j < 4; j++) { const pos = b * 64 + k * 4 + j; p = (p << 8) | (pos < n ? msg[pos] : pos === n ? 0x80 : 0); }
        bloco[k] = p;
      }
      if (b === blocos - 1) { bloco[14] = Math.floor(total / 4294967296); bloco[15] = total; }
      misturar(h, bloco);
    }
    return h;
  }
  const sha256 = (msg) => deEstado(resumir(new Int32Array(INICIO), msg, 0));

  /* ---------------- HMAC ---------------- */
  function preparar(chave) {
    if (chave.length > 64) chave = sha256(chave);
    const lado = (x) => {
      const bloco = new Int32Array(16), h = new Int32Array(INICIO);
      for (let k = 0; k < 16; k++) for (let j = 0; j < 4; j++) bloco[k] = (bloco[k] << 8) | ((chave[k * 4 + j] || 0) ^ x);
      misturar(h, bloco);
      return h;
    };
    return { dentro: lado(0x36), fora: lado(0x5c) };
  }
  function hmac(chave, msg) {
    const p = preparar(chave);
    return deEstado(resumir(p.fora.slice(), deEstado(resumir(p.dentro.slice(), msg, 64)), 64));
  }

  /* ---------------- PBKDF2 ---------------- */
  const respiro = () => new Promise((ok) => setTimeout(ok, 0));
  async function pbkdf2Puro(senha, sal, voltas) {
    const p = preparar(bytes(senha)), s = bytes(sal), msg = new Uint8Array(s.length + 4);
    msg.set(s); msg[s.length + 3] = 1;
    /* daqui em diante cada volta mistura sempre 32 bytes: o bloco fica pronto e só as 8 primeiras palavras mudam */
    const u = resumir(p.fora.slice(), deEstado(resumir(p.dentro.slice(), msg, 64)), 64), r = u.slice();
    const bloco = new Int32Array(16), h = new Int32Array(8);
    let parou = Date.now();
    for (let v = 1; v < voltas; v++) {
      bloco[8] = 0x80000000; bloco[15] = 768;
      for (let k = 0; k < 8; k++) bloco[k] = u[k];
      h.set(p.dentro); misturar(h, bloco);
      for (let k = 0; k < 8; k++) bloco[k] = h[k];
      u.set(p.fora); misturar(u, bloco);
      for (let k = 0; k < 8; k++) r[k] ^= u[k];
      if (v % 2000 === 0 && Date.now() - parou > 40) { await respiro(); parou = Date.now(); } // a tela não trava
    }
    return deEstado(r);
  }
  async function pbkdf2(senha, sal, voltas) {
    const s = globalThis.crypto && globalThis.crypto.subtle;
    if (s && senha) {
      try {
        const base = await s.importKey("raw", bytes(senha), "PBKDF2", false, ["deriveBits"]);
        return new Uint8Array(await s.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(sal), iterations: voltas }, base, 256));
      } catch (e) { console.warn("Conta de senha pelo caminho lento:", e); }
    }
    return pbkdf2Puro(senha, sal, voltas);
  }

  /* ---------------- o que o aplicativo usa ---------------- */

  /* Código anotado no papel: maiúscula, traço e espaço não fazem diferença */
  const limparCodigo = (txt) => String(txt || "").toLowerCase().replace(/[^0-9a-z]/g, "");
  const mostrarCodigo = (c) => c.toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
  function codigo(n) {
    let r = "";
    while (r.length < n) {
      const b = new Uint8Array(n * 2);
      globalThis.crypto.getRandomValues(b);
      for (let k = 0; k < b.length && r.length < n; k++) if (b[k] < 248) r += LETRAS[b[k] % 31]; // acima de 248 umas letras sairiam mais que outras
    }
    return r;
  }

  const prova = (k) => hex(sha256(bytes(k)));
  const assinar = (k, texto) => hex(hmac(bytes(k), bytes(texto)));
  /* "voltas: 0" é para código longo sorteado, que não precisa da conta demorada. É o que a planilha consegue fazer sozinha. */
  async function derivar(senha, ac) {
    const s = String(senha).normalize("NFC");
    return ac.voltas > 0 ? hex(await pbkdf2(s, ac.sal, ac.voltas)) : assinar(s, ac.sal);
  }
  /* Senha nova: o que se publica ({ sal, voltas, prova }) e a chave, que não se publica */
  async function nova(senha, voltas) {
    const ac = { sal: U.aleatorio(24), voltas: voltas == null ? VOLTAS : voltas };
    const k = await derivar(senha, ac);
    return { acesso: Object.assign(ac, { prova: prova(k) }), k };
  }
  /* Devolve a chave quando a senha confere; senão, "" */
  async function conferir(senha, ac) {
    if (!ac || !ac.prova || !ac.sal) return "";
    const k = await derivar(senha, ac);
    return prova(k) === ac.prova ? k : "";
  }

  P.senha = { VOLTAS, codigo, limparCodigo, mostrarCodigo, prova, assinar, derivar, nova, conferir, _: { sha256, hmac, pbkdf2, pbkdf2Puro, hex, bytes } };
})((globalThis.Padaria = globalThis.Padaria || {}));
