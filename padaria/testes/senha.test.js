/* A conta das senhas, conferida contra a criptografia do próprio Node */
"use strict";
const test = require("node:test");
const igual = require("node:assert/strict");
const crypto = require("node:crypto");
["util", "senha"].forEach((m) => require("../assets/" + m + ".js"));
const { senha: S } = globalThis.Padaria;
const { sha256, hmac, pbkdf2, pbkdf2Puro, hex, bytes } = S._;

test("SHA-256: textos conhecidos e todos os tamanhos perto da borda do bloco", () => {
  igual.equal(hex(sha256(bytes("abc"))), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  igual.equal(hex(sha256(bytes(""))), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  for (let n = 0; n < 200; n++) { const b = crypto.randomBytes(n); igual.equal(hex(sha256(b)), crypto.createHash("sha256").update(b).digest("hex"), "tamanho " + n); }
  const grande = crypto.randomBytes(700000);
  igual.equal(hex(sha256(grande)), crypto.createHash("sha256").update(grande).digest("hex"));
});

test("HMAC: chave curta, do tamanho do bloco e maior que ele", () => {
  for (const n of [0, 1, 31, 32, 63, 64, 65, 128, 200]) for (const m of [0, 1, 55, 56, 64, 119, 120, 500]) {
    const k = crypto.randomBytes(n), msg = crypto.randomBytes(m);
    igual.equal(hex(hmac(k, msg)), crypto.createHmac("sha256", k).update(msg).digest("hex"), n + " e " + m);
  }
});

test("PBKDF2: o caminho puro, o do navegador e o do Node dão a mesma coisa", async () => {
  const casos = [["password", "salt", 1], ["password", "salt", 2], ["password", "salt", 4096], ["pão de queijo", "sál", 3000], ["x".repeat(90), "s".repeat(70), 777]];
  for (const [senha, sal, voltas] of casos) {
    const certo = crypto.pbkdf2Sync(senha, sal, voltas, 32, "sha256").toString("hex");
    igual.equal(hex(await pbkdf2Puro(senha, sal, voltas)), certo);
    igual.equal(hex(await pbkdf2(senha, sal, voltas)), certo);
  }
});

test("senha certa devolve a chave, senha errada não, e a chave não aparece no que se publica", async () => {
  const { acesso, k } = await S.nova("Croissant 9", 1000);
  igual.equal(await S.conferir("Croissant 9", acesso), k);
  igual.equal(await S.conferir("croissant 9", acesso), "");
  igual.equal(await S.conferir("", acesso), "");
  igual.equal(await S.conferir("qualquer", { sal: "x", voltas: 10, prova: "" }), "");
  igual.equal(await S.conferir("qualquer", null), "");
  igual.ok(!JSON.stringify(acesso).includes(k));
  igual.notEqual((await S.nova("Croissant 9", 1000)).acesso.prova, acesso.prova); // a mesma senha em outra pessoa não fica igual
  /* o teclado do celular pode mandar o acento separado da letra */
  const b = await S.nova("pão", 1000);
  igual.equal(await S.conferir("pa\u0303o", b.acesso), b.k);
});

test("sem a criptografia do navegador (http em rede interna) a senha continua valendo", async () => {
  const { acesso, k } = await S.nova("Broa de milho", 2000);
  const guardada = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { getRandomValues: (b) => crypto.randomFillSync(b) } });
  try { igual.equal(await S.conferir("Broa de milho", acesso), k); } finally { Object.defineProperty(globalThis, "crypto", guardada); }
});

test("código sorteado: sem letra que se confunde, sem repetir e digitado de qualquer jeito", async () => {
  const vistos = new Set();
  for (let n = 0; n < 500; n++) { const c = S.codigo(12); igual.match(c, /^[2-9a-hjkmnp-z]{12}$/); vistos.add(c); }
  igual.equal(vistos.size, 500);
  igual.equal(S.mostrarCodigo("m4k7p2xr"), "M4K7-P2XR");
  igual.equal(S.mostrarCodigo("m4k7p2xr9"), "M4K7-P2XR-9");
  igual.equal(S.limparCodigo(" M4K7-p2xr "), "m4k7p2xr");
  const { acesso, k } = await S.nova("m4k7p2xr9abc", 0); // conta curta, a que a planilha também faz
  igual.equal(k, crypto.createHmac("sha256", "m4k7p2xr9abc").update(acesso.sal).digest("hex"));
  igual.equal(await S.conferir(S.limparCodigo("M4K7-P2XR-9ABC"), acesso), k);
});

test("assinatura muda com qualquer letra do registro ou com outra chave", () => {
  const a = S.assinar("chave", '{"op":"venda","valor":10}');
  igual.equal(a, crypto.createHmac("sha256", "chave").update('{"op":"venda","valor":10}').digest("hex"));
  igual.notEqual(a, S.assinar("chave", '{"op":"venda","valor":11}'));
  igual.notEqual(a, S.assinar("chavE", '{"op":"venda","valor":10}'));
});
