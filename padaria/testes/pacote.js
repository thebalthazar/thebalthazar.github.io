/* Monta o que vai para a internet: node testes/pacote.js [pasta de destino]
   Vai só o aplicativo e os manuais, sem os testes nem este README. Saem uma pasta (padaria-site) e o mesmo conteúdo
   em padaria-site.zip: qualquer um dos dois pode ser arrastado para um serviço que publica páginas. */
"use strict";
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");
const { RAIZ, arquivos, listar } = require("./versao.js");

/* o aplicativo, as licenças do que é de terceiros e os manuais */
const conteudo = () => ["index.html", "sw.js"].concat(arquivos(), listar("assets").filter((a) => /\.txt$/.test(a)), fs.existsSync(path.join(RAIZ, "manual")) ? listar("manual").filter((a) => /\.pdf$/.test(a)) : []).sort();

/* Um zip comum, sem biblioteca: para cada arquivo um cabeçalho e os dados, e o índice no fim */
function zipar(itens) {
  const partes = [], indice = [];
  let onde = 0;
  itens.forEach(([nome, dados]) => {
    const n = Buffer.from(nome, "utf8"), menor = zlib.deflateRawSync(dados, { level: 9 }), usar = menor.length < dados.length, corpo = usar ? menor : dados;
    const c = Buffer.alloc(26); // versão, sinais (nome em UTF-8), método, hora, data, CRC, tamanhos e tamanho do nome
    c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(usar ? 8 : 0, 4); c.writeUInt16LE(0, 6); c.writeUInt16LE(0x21, 8);
    c.writeUInt32LE(zlib.crc32(dados), 10); c.writeUInt32LE(corpo.length, 14); c.writeUInt32LE(dados.length, 18); c.writeUInt16LE(n.length, 22); c.writeUInt16LE(0, 24);
    const frente = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), c, n]), fim = Buffer.alloc(14);
    fim.writeUInt32LE(0, 6); fim.writeUInt32LE(onde, 10);
    indice.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), c, fim, n]));
    partes.push(frente, corpo);
    onde += frente.length + corpo.length;
  });
  const meio = Buffer.concat(indice), pe = Buffer.alloc(18);
  pe.writeUInt16LE(itens.length, 4); pe.writeUInt16LE(itens.length, 6); pe.writeUInt32LE(meio.length, 8); pe.writeUInt32LE(onde, 12);
  return Buffer.concat(partes.concat(meio, Buffer.from("PK\x05\x06", "latin1"), pe));
}
module.exports = { conteudo, zipar };

if (require.main === module) {
  const destino = path.resolve(process.argv[2] || path.join(RAIZ, "..")), pasta = path.join(destino, "padaria-site"), itens = conteudo().map((a) => [a, fs.readFileSync(path.join(RAIZ, a))]);
  if (fs.existsSync(pasta) && !fs.existsSync(path.join(pasta, "sw.js")) && fs.readdirSync(pasta).length) throw new Error("A pasta " + pasta + " tem outra coisa dentro. Escolha outro destino.");
  fs.rmSync(pasta, { recursive: true, force: true });
  itens.forEach(([a, dados]) => { fs.mkdirSync(path.dirname(path.join(pasta, a)), { recursive: true }); fs.writeFileSync(path.join(pasta, a), dados); });
  fs.writeFileSync(pasta + ".zip", zipar(itens));
  console.log(itens.length + " arquivos em " + pasta + " e em " + pasta + ".zip (" + Math.round(fs.statSync(pasta + ".zip").size / 1024) + " KB)");
}
