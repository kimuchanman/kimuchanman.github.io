// 表の解析と書き出し。ページ(slack-table.html)と node のテスト(scripts/slack-table.test.mjs)の両方から読む

const BORDER_ONLY = /^[\s─━═┌┐└┘├┤┬┴┼╭╮╰╯╔╗╚╝╠╣╦╩╬╞╡╪╟╢╫+\-:|=]*$/;
const BAR = /[│┃║]/g;

// 東アジアの文字幅で W(全角)と F(全角形)に当たる主な範囲。曖昧幅(A)の文字は 1 とする
const WIDE = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec], [0x23f0, 0x23f0],
  [0x23f3, 0x23f3], [0x25fd, 0x25fe], [0x2614, 0x2615], [0x2648, 0x2653], [0x267f, 0x267f],
  [0x2693, 0x2693], [0x26a1, 0x26a1], [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5],
  [0x26ce, 0x26ce], [0x26d4, 0x26d4], [0x26ea, 0x26ea], [0x26f2, 0x26f3], [0x26f5, 0x26f5],
  [0x26fa, 0x26fa], [0x26fd, 0x26fd], [0x2705, 0x2705], [0x270a, 0x270b], [0x2728, 0x2728],
  [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797],
  [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50], [0x2b55, 0x2b55],
  [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf],
  [0xa960, 0xa97f], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe6f],
  [0xff00, 0xff60], [0xffe0, 0xffe6], [0x16fe0, 0x18aff], [0x1b000, 0x1b2ff], [0x1f004, 0x1f004],
  [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f251], [0x1f300, 0x1f64f],
  [0x1f680, 0x1f6ff], [0x1f7e0, 0x1f7eb], [0x1f90c, 0x1f9ff], [0x1fa70, 0x1faff], [0x20000, 0x3fffd],
];

function codeWidth(cp) {
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if ((cp >= 0x300 && cp <= 0x36f) || (cp >= 0x200b && cp <= 0x200f) || cp === 0xfe0f || cp === 0xfe0e) return 0;
  let lo = 0, hi = WIDE.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < WIDE[mid][0]) hi = mid - 1;
    else if (cp > WIDE[mid][1]) lo = mid + 1;
    else return 2;
  }
  return 1;
}

export function displayWidth(text) {
  let w = 0;
  for (const ch of text) w += codeWidth(ch.codePointAt(0));
  return w;
}

function padEnd(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

// 端末で折り返されたセルの続きをつなぐ。全角どうしの境目は空白を入れない
function joinWrapped(a, b) {
  if (!a) return b;
  if (!b) return a;
  const last = [...a].pop().codePointAt(0);
  const first = b.codePointAt(0);
  return codeWidth(last) === 2 || codeWidth(first) === 2 ? a + b : `${a} ${b}`;
}

function splitPipes(line) {
  let s = line.replace(BAR, '|').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
}

function parseTsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

function parsePiped(lines) {
  // 罫線の行で区切った塊ごとに、内容の行を集める
  const groups = [[]];
  for (const line of lines) {
    if (BORDER_ONLY.test(line)) {
      if (groups[groups.length - 1].length) groups.push([]);
    } else {
      groups[groups.length - 1].push(splitPipes(line));
    }
  }
  if (!groups[groups.length - 1].length) groups.pop();
  // 見出しの後にも区切りがあるなら、区切りと区切りの間が 1 行(端末で折り返したセルを含む)
  const merged = groups.length > 2 ? groups : groups.length === 2 ? [groups[0]] : [];
  const rows = merged.map((g) => g.reduce((acc, r) => {
    r.forEach((c, i) => { acc[i] = joinWrapped(acc[i] ?? '', c); });
    return acc;
  }, []));
  if (groups.length === 2) rows.push(...groups[1]);
  if (groups.length === 1) rows.push(...groups[0]);
  return rows;
}

// 罫線の表・Markdown の表・タブ区切りを、文字列の 2 次元配列にする。1 行目は見出し
export function parseTable(text) {
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  if (!lines.length) return [];
  // スプレッドシートのセルに | が入っていても、行頭が | でなければタブ区切りとして読む
  const boxed = lines.some((l) => /[│┃║]/.test(l) || /^\s*\|/.test(l));
  const tabbed = lines.some((l) => l.includes('\t'));
  let rows;
  if (boxed) rows = parsePiped(lines);
  else if (tabbed) rows = parseTsv(normalized);
  else if (lines.some((l) => l.includes('|'))) rows = parsePiped(lines);
  else rows = lines.map((l) => [l.trim()]);
  const cols = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
}

const oneLine = (c) => c.replace(/\s*\n\s*/g, ' ');
const escapeHtml = (c) => c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toHtml(rows) {
  if (!rows.length) return '';
  const cell = (tag, c) => `<${tag}>${escapeHtml(c).replace(/\n/g, '<br>')}</${tag}>`;
  const [head, ...body] = rows;
  return '<table><thead><tr>' + head.map((c) => cell('th', c)).join('') + '</tr></thead><tbody>'
    + body.map((r) => '<tr>' + r.map((c) => cell('td', c)).join('') + '</tr>').join('')
    + '</tbody></table>';
}

export function toTsv(rows) {
  const cell = (c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return rows.map((r) => r.map(cell).join('\t')).join('\n');
}

// 等幅の表。全角を幅 2 として列をそろえ、``` で囲む
export function toCodeBlock(rows) {
  if (!rows.length) return '';
  const flat = rows.map((r) => r.map(oneLine));
  const widths = flat[0].map((_, i) => Math.max(1, ...flat.map((r) => displayWidth(r[i]))));
  const rule = '+' + widths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
  const line = (r) => '| ' + r.map((c, i) => padEnd(c, widths[i])).join(' | ') + ' |';
  const [head, ...body] = flat;
  return ['```', rule, line(head), rule, ...body.map(line), rule, '```'].join('\n');
}

export function toMarkdown(rows) {
  if (!rows.length) return '';
  const cell = (c) => oneLine(c).replace(/\|/g, '\\|');
  const line = (r) => '| ' + r.map(cell).join(' | ') + ' |';
  const [head, ...body] = rows;
  return [line(head), '| ' + head.map(() => '---').join(' | ') + ' |', ...body.map(line)].join('\n');
}
