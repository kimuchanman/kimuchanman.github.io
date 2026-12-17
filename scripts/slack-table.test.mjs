import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayWidth, parseTable, toCodeBlock, toHtml, toMarkdown, toTsv } from '../public/tools/slack-table.js';

const EXPECTED = [
  ['No.', '項目', '担当'],
  ['1', '見積もり', '営業'],
  ['2・3', '契約書', '法務'],
];

test('罫線の表(行ごとに区切りあり)', () => {
  const input = `┌────────┬──────────┬────────┐
│  No.   │   項目   │  担当  │
├────────┼──────────┼────────┤
│ 1      │ 見積もり │ 営業   │
├────────┼──────────┼────────┤
│ 2・3   │ 契約書   │ 法務   │
└────────┴──────────┴────────┘`;
  assert.deepEqual(parseTable(input), EXPECTED);
});

test('罫線の表(見出しの下だけ区切り)', () => {
  const input = `┌────────┬──────────┬────────┐
│  No.   │   項目   │  担当  │
├────────┼──────────┼────────┤
│ 1      │ 見積もり │ 営業   │
│ 2・3   │ 契約書   │ 法務   │
└────────┴──────────┴────────┘`;
  assert.deepEqual(parseTable(input), EXPECTED);
});

test('罫線の表(区切り行なし)', () => {
  const input = `│  No.   │   項目   │  担当  │
│ 1      │ 見積もり │ 営業   │
│ 2・3   │ 契約書   │ 法務   │`;
  assert.deepEqual(parseTable(input), EXPECTED);
});

test('罫線の表(端末で折り返したセルを 1 つにつなぐ)', () => {
  const input = `┌──────┬────────────┐
│ 名前 │ 説明       │
├──────┼────────────┤
│ a    │ 長い説明が │
│      │ 続く       │
├──────┼────────────┤
│ b    │ two words  │
│      │ wrapped    │
└──────┴────────────┘`;
  assert.deepEqual(parseTable(input), [
    ['名前', '説明'],
    ['a', '長い説明が続く'],
    ['b', 'two words wrapped'],
  ]);
});

test('Markdown の表', () => {
  const input = `| No. | 項目 | 担当 |
| --- | :---: | ---: |
| 1 | 見積もり | 営業 |
| 2・3 | 契約書 | 法務 |`;
  assert.deepEqual(parseTable(input), EXPECTED);
});

test('Markdown の表(\\| をセルの文字として残す)', () => {
  assert.deepEqual(parseTable('| a | b |\n|---|---|\n| x \\| y | z |'), [['a', 'b'], ['x | y', 'z']]);
});

test('タブ区切り(スプレッドシートのコピー、改行を含むセル)', () => {
  const input = 'No.\t項目\t担当\r\n1\t見積もり\t営業\r\n2・3\t"契約書\n(本紙)"\t法務\r\n';
  assert.deepEqual(parseTable(input), [
    ['No.', '項目', '担当'],
    ['1', '見積もり', '営業'],
    ['2・3', '契約書\n(本紙)', '法務'],
  ]);
});

test('列の数が足りない行は空のセルで埋める', () => {
  assert.deepEqual(parseTable('| a | b | c |\n|---|---|---|\n| 1 |'), [['a', 'b', 'c'], ['1', '', '']]);
});

test('文字幅: 全角は 2、半角は 1', () => {
  assert.equal(displayWidth('abc'), 3);
  assert.equal(displayWidth('見積もり'), 8);
  assert.equal(displayWidth('2・3'), 4);
  assert.equal(displayWidth('ＡＢ'), 4);
  assert.equal(displayWidth('ｱｲ'), 2);
  assert.equal(displayWidth('A案'), 3);
});

test('コードブロック: 全角と半角が混ざっても列の右端がそろう', () => {
  const out = toCodeBlock([['No.', '項目', '担当'], ['1', '見積もり', '営業'], ['2・3', 'A案 draft', 'x']]);
  const lines = out.split('\n');
  assert.equal(lines[0], '```');
  assert.equal(lines.at(-1), '```');
  const body = lines.slice(1, -1);
  const widths = new Set(body.map(displayWidth));
  assert.equal(widths.size, 1, out);
  assert.equal(body[1], '| No.  | 項目      | 担当 |');
  assert.equal(body[3], '| 1    | 見積もり  | 営業 |');
  assert.equal(body[4], '| 2・3 | A案 draft | x    |');
  // 列の境目の | が、どの行でも同じ表示位置にある
  const barCols = (l) => { const cols = []; let w = 0; for (const ch of l) { if (ch === '|') cols.push(w); w += displayWidth(ch); } return cols.join(','); };
  assert.equal(new Set(body.filter((l) => l.startsWith('|')).map(barCols)).size, 1);
});

test('HTML: 見出しは th、文字はエスケープする', () => {
  const html = toHtml([['a', 'b'], ['<x>', 'y & z']]);
  assert.equal(html, '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>&lt;x&gt;</td><td>y &amp; z</td></tr></tbody></table>');
});

test('タブ区切りと Markdown の書き出し', () => {
  const rows = [['a', 'b|c'], ['x\ny', 'z']];
  assert.equal(toTsv(rows), 'a\tb|c\n"x\ny"\tz');
  assert.equal(toMarkdown(rows), '| a | b\\|c |\n| --- | --- |\n| x y | z |');
});

test('解析して書き出した Markdown をもう一度読むと同じ表になる', () => {
  assert.deepEqual(parseTable(toMarkdown(EXPECTED)), EXPECTED);
  assert.deepEqual(parseTable(toTsv(EXPECTED)), EXPECTED);
});
