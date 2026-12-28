/* Padaria: a logo. Do arquivo que a pessoa escolhe sai uma imagem pequena, que cabe em uma célula da
   planilha e viaja para todos os aparelhos. Dela saem os pontos pretos da impressora térmica. */
(function (P) {
  "use strict";
  const LARGURA = 480, ALTURA = 240; // sobra para o cupom de 80 mm e para a folha A4
  const MAXIMO = 45000; // letras: uma célula da planilha aceita 50 mil

  const abrir = (src) => new Promise((ok, falhou) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => falhou(new Error("Não consegui abrir essa imagem. Use um arquivo PNG ou JPG."));
    i.src = src;
  });
  function quadro(w, a) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(a)); const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; return { c, x }; }

  /* Tira o branco ou o transparente que sobra em volta. Fundo de outra cor faz parte da logo e fica. */
  function aparar(q) {
    const w = q.c.width, a = q.c.height, d = q.x.getImageData(0, 0, w, a).data;
    let x1 = w, y1 = a, x2 = -1, y2 = -1;
    for (let y = 0; y < a; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (d[k + 3] < 12 || (d[k] > 244 && d[k + 1] > 244 && d[k + 2] > 244)) continue;
      if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
    }
    if (x2 < 0) throw new Error("Essa imagem está em branco. Se a logo é branca, use a versão feita para fundo claro.");
    return { x: x1, y: y1, w: x2 - x1 + 1, a: y2 - y1 + 1 };
  }
  /* O menor arquivo que ainda fica bonito: PNG, que não perde nada, e depois os que comprimem mais */
  function escrever(q) {
    const png = q.c.toDataURL("image/png");
    if (png.length <= MAXIMO) return png;
    for (const v of [0.92, 0.82, 0.7]) { const t = q.c.toDataURL("image/webp", v); if (/^data:image\/webp/.test(t) && t.length <= MAXIMO) return t; }
    const b = quadro(q.c.width, q.c.height);
    b.x.fillStyle = "#fff"; b.x.fillRect(0, 0, b.c.width, b.c.height); b.x.drawImage(q.c, 0, 0);
    for (const v of [0.9, 0.8, 0.68]) { const t = b.c.toDataURL("image/jpeg", v); if (t.length <= MAXIMO) return t; }
    return "";
  }
  async function preparar(arquivo) {
    if (arquivo.size > 25e6) throw new Error("Esse arquivo é grande demais. Escolha uma imagem de até 25 MB.");
    const url = URL.createObjectURL(arquivo);
    try {
      const i = await abrir(url), nw = i.naturalWidth || 600, na = i.naturalHeight || 600, desenho = /svg/.test(arquivo.type); // desenho em SVG não tem tamanho próprio
      const e = desenho ? 1400 / Math.max(nw, na) : Math.min(1, 1400 / Math.max(nw, na)), q = quadro(nw * e, na * e);
      q.x.drawImage(i, 0, 0, q.c.width, q.c.height);
      const r = aparar(q);
      for (let f = Math.min(1, LARGURA / r.w, ALTURA / r.a); r.w * f > 60; f *= 0.82) {
        const m = quadro(r.w * f, r.a * f);
        m.x.drawImage(q.c, r.x, r.y, r.w, r.a, 0, 0, m.c.width, m.c.height);
        const t = escrever(m);
        if (t) return t;
      }
      throw new Error("Não consegui reduzir essa imagem. Tente uma versão mais simples dela.");
    } finally { URL.revokeObjectURL(url); }
  }

  /* Pontos da impressora térmica: { bytes por linha, altura, dados }. O cinza vira pontilhado, espalhando
     para os vizinhos o que cada ponto errou (Floyd-Steinberg). */
  let feita = null;
  async function pontos(src, larguraMax, alturaMax) {
    const de = src + "|" + larguraMax;
    if (feita && feita.de === de) return feita.r;
    const i = await abrir(src), nw = i.naturalWidth || 300, na = i.naturalHeight || 300, e = Math.min(2, larguraMax / nw, alturaMax / na);
    const w = Math.max(8, Math.floor((nw * e) / 8) * 8), a = Math.max(1, Math.round((w * na) / nw)), q = quadro(w, a);
    q.x.fillStyle = "#fff"; q.x.fillRect(0, 0, w, a); q.x.drawImage(i, 0, 0, w, a);
    const d = q.x.getImageData(0, 0, w, a).data, luz = new Float32Array(w * a), dados = new Uint8Array((w / 8) * a);
    for (let k = 0; k < luz.length; k++) luz[k] = 0.299 * d[k * 4] + 0.587 * d[k * 4 + 1] + 0.114 * d[k * 4 + 2];
    for (let y = 0; y < a; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, preto = luz[k] < 128, erro = luz[k] - (preto ? 0 : 255);
      if (preto) dados[y * (w / 8) + (x >> 3)] |= 128 >> (x & 7);
      if (x + 1 < w) luz[k + 1] += (erro * 7) / 16;
      if (y + 1 < a) { if (x) luz[k + w - 1] += (erro * 3) / 16; luz[k + w] += (erro * 5) / 16; if (x + 1 < w) luz[k + w + 1] += erro / 16; }
    }
    feita = { de, r: { bytes: w / 8, altura: a, dados } };
    return feita.r;
  }

  P.logo = { MAXIMO, preparar, pontos };
})((globalThis.Padaria = globalThis.Padaria || {}));
