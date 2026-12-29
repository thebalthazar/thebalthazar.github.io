/* Deixa em dia o que é copiado de um arquivo para outro. Rode depois de mudar qualquer arquivo: node testes/versao.js
   1. o trecho comum às regras do aplicativo e às da planilha vai de regras.js para Codigo.gs;
   2. sw.js recebe a lista de arquivos do aplicativo e uma versão tirada do conteúdo deles. */
"use strict";
const fs = require("node:fs"), path = require("node:path"), { createHash } = require("node:crypto");
const RAIZ = path.join(__dirname, "..");

const listar = (pasta) => fs.readdirSync(path.join(RAIZ, pasta), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? listar(pasta + "/" + x.name) : pasta + "/" + x.name));
/* As licenças ficam no site, mas não precisam ocupar o aparelho */
const arquivos = () => ["manifest.webmanifest", "planilha/Codigo.gs"].concat(listar("assets").filter((a) => !/\.txt$/.test(a)).sort());
function versao() {
  const h = createHash("sha256");
  ["index.html"].concat(arquivos()).forEach((a) => h.update(a + "\0").update(fs.readFileSync(path.join(RAIZ, a))));
  return h.digest("hex").slice(0, 10);
}
function novo(sw) {
  return sw.replace(/const VERSAO = "[^"]*";/, 'const VERSAO = "' + versao() + '";')
    .replace(/const ARQUIVOS = \[[\s\S]*?\];/, "const ARQUIVOS = [\n" + ["./"].concat(arquivos()).map((a) => '  "' + a + '",\n').join("") + "];");
}
const COMUM = /\/\* >>> comum[\s\S]*?\/\* <<< comum \*\//;
const comum = (arquivo) => { const m = COMUM.exec(fs.readFileSync(path.join(RAIZ, arquivo), "utf8")); if (!m) throw new Error("Falta o trecho comum em " + arquivo); return m[0]; };
module.exports = { RAIZ, arquivos, novo, listar, comum };

if (require.main === module) {
  const trecho = comum("assets/regras.js"), gs = path.join(RAIZ, "planilha/Codigo.gs");
  if (comum("planilha/Codigo.gs") !== trecho) {
    fs.writeFileSync(gs, fs.readFileSync(gs, "utf8").replace(COMUM, () => trecho));
    console.log("Codigo.gs recebeu o trecho comum.");
  }
  const alvo = path.join(RAIZ, "sw.js"), antes = fs.readFileSync(alvo, "utf8"), depois = novo(antes);
  if (depois !== antes) fs.writeFileSync(alvo, depois);
  console.log(depois === antes ? "Já estava em dia." : "sw.js atualizado: " + /VERSAO = "([^"]*)"/.exec(depois)[1]);
}
