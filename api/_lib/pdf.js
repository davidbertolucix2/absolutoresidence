// Gerador de PDF de texto sem dependências (A4, Helvetica), usado para enviar o contrato às
// plataformas de assinatura. Faz quebra de linha, paginação, rodapé com "Página x de y" e
// marcações invisíveis (texto branco) onde cada signatário assina, para ancorar campos do DocuSign.

const W = 595.28;
const H = 841.89;
const M = 56; // margem
const WIDTHS = {
  ' ': 278, '!': 278, '"': 355, '#': 556, $: 556, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015, '[': 278, '\\': 278, ']': 278, '^': 469, _: 556, '`': 333, '{': 334, '|': 260, '}': 334, '~': 584,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  'º': 365, 'ª': 370, '°': 400, '²': 333, '§': 556, '•': 350, '–': 556, '—': 1000, '“': 333, '”': 333, '‘': 222, '’': 222, '…': 1000,
};
const SPECIAL = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

const base = (ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
function charWidth(ch) {
  if (WIDTHS[ch] !== undefined) return WIDTHS[ch];
  if (/[0-9]/.test(ch)) return 556;
  const b = base(ch);
  if (WIDTHS[b] !== undefined) return WIDTHS[b];
  return 556;
}
const textWidth = (text, size, bold) => [...text].reduce((acc, ch) => acc + charWidth(ch), 0) * (size / 1000) * (bold ? 1.07 : 1);

function encode(text) {
  let out = '';
  for (const ch of text) {
    let code = ch.codePointAt(0);
    if (SPECIAL[ch]) code = SPECIAL[ch];
    else if (code > 255) code = 63; // '?'
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else if (code < 32 || code > 126) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(code);
  }
  return out;
}

function wrap(text, size, bold, width) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (textWidth(test, size, bold) <= width || !line) line = test;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * blocks: [{ type: 'title'|'h'|'p'|'small'|'sig', text, anchor? }]
 * 'sig' = linha de assinatura com nome (text) e, opcional, `anchor` (texto invisível para o DocuSign).
 */
export function buildPdf({ title, footer = '', blocks }) {
  const pages = [[]];
  let y = H - M;
  const usable = W - 2 * M;
  const newPage = () => {
    pages.push([]);
    y = H - M;
  };
  const ensure = (h) => {
    if (y - h < M + 20) newPage();
  };
  const put = (op) => pages[pages.length - 1].push(op);

  for (const block of blocks) {
    if (block.type === 'sig') {
      ensure(70);
      y -= 44;
      if (block.anchor) put(`BT 1 1 1 rg /F1 6 Tf ${M} ${(y + 18).toFixed(2)} Td (${encode(block.anchor)}) Tj ET 0 0 0 rg`);
      put(`${M} ${y.toFixed(2)} m ${(M + 260).toFixed(2)} ${y.toFixed(2)} l 0.6 w S`);
      y -= 12;
      for (const line of String(block.text).split('\n')) {
        put(`BT /F1 9 Tf ${M} ${y.toFixed(2)} Td (${encode(line)}) Tj ET`);
        y -= 11;
      }
      y -= 4;
      continue;
    }
    const cfg = {
      title: { size: 13, bold: true, lead: 17, before: 0, after: 10 },
      h: { size: 10.5, bold: true, lead: 14, before: 8, after: 3 },
      p: { size: 9.6, bold: false, lead: 13, before: 0, after: 5 },
      small: { size: 8, bold: false, lead: 10.5, before: 0, after: 4 },
    }[block.type] || { size: 9.6, bold: false, lead: 13, before: 0, after: 5 };
    const lines = wrap(block.text, cfg.size, cfg.bold, usable);
    y -= cfg.before;
    if (block.type === 'h') ensure(cfg.lead * 3);
    for (const line of lines) {
      ensure(cfg.lead);
      y -= cfg.lead;
      if (line) {
        const x = block.type === 'title' ? M + Math.max(0, (usable - textWidth(line, cfg.size, cfg.bold)) / 2) : M;
        put(`BT /${cfg.bold ? 'F2' : 'F1'} ${cfg.size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${encode(line)}) Tj ET`);
      }
    }
    y -= cfg.after;
  }

  // ---- montagem do arquivo ----
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };
  const catalog = add('');
  const pagesObj = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  pages.forEach((ops, i) => {
    const foot = [
      `0.45 0.45 0.45 rg BT /F1 7.5 Tf ${M} 30 Td (${encode(footer || title)}) Tj ET`,
      `BT /F1 7.5 Tf ${(W - M - 60).toFixed(2)} 30 Td (${encode(`Página ${i + 1} de ${pages.length}`)}) Tj ET 0 0 0 rg`,
    ];
    const stream = [...ops, ...foot].join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objects[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info << /Title (${encode(title)}) /Producer (YES Construtora CRM) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
