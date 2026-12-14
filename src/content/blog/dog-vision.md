---
title: '犬には赤が見えないのか: 錐体の論文から見え方の変換ツールを作る'
description: '「犬は赤を感じる細胞がない」という話を原典で確かめ、その結果を使って、写真を犬の見え方に変換するツールを作った。'
pubDate: '2026-12-14'
draft: false
---

犬は赤を感じる細胞がない、と聞いた。原典をたどると、半分は合っている。犬の錐体(明るい所で色を見分ける細胞)は 2 種類で、人の 3 種類のうち赤と緑を分ける組み合わせがない。ただし、赤い光にまったく反応しないわけではない。

確かめた結果をもとに、写真を犬の見え方に変換するツールを作った。

- [犬の見え方シミュレーター](/tools/dog-vision.html)(画像はブラウザの外に送らない)

## 結論の全体

```mermaid
flowchart LR
  A["光(400〜700 nm)"] --> S["犬の S 錐体<br/>ピーク約 429 nm"]
  A --> L["犬の L 錐体<br/>ピーク約 555 nm"]
  S --> B["青っぽさ"]
  L --> Y["黄っぽさと明るさ"]
  Y --> X["赤・橙・黄・緑は<br/>明るさの差で見分ける"]
```

犬は長い波長の光を 1 種類の錐体だけで受けるので、人が赤・橙・黄・緑と呼び分ける色を、主に明るさの違いで見分けることになる。

## 人と犬の違い

| 項目 | 人 | 犬 | 原典 |
|---|---|---|---|
| 錐体の種類 | 3 種類 | 2 種類(約 429 nm と約 555 nm) | Neitz ほか 1989 |
| 網膜電図で測った錐体の色素 | — | 約 555 nm と 430〜435 nm | Jacobs ほか 1993 |
| 明るい所の視力(縞/度) | 32.1〜44.2 | 5.5〜19.5 | Lind ほか 2017 |
| 暗い所の視力(縞/度) | 5.9〜9.9 | 1.8〜3.5 | Lind ほか 2017 |

Lind ほか(2017)は同じ装置で人と犬を測り、人が見分けられる細かさを犬が見分けるには、約 3 分の 1 の距離まで近づく必要があると書いている。暗い所での感度、ちらつきへの反応の速さ、視野の広さは、人より犬が優れるとみられている(Miller と Murphy 1995 のアブストラクト)。

## 行動実験で確かめたこと

錐体が 2 種類あることと、犬がその色の違いを実際に使うことは別の問題になる。2 つの実験がこれを確かめている。

| 実験 | 犬の数 | 方法 | 結果 |
|---|---|---|---|
| Kasparson ほか 2013 | 8 頭 | 黄と青の紙を明暗の組み合わせを変えて見せ、餌のある方を選ばせる | 8 頭とも明るさより色で選んだ。半数は 10 回すべて色で選んだ |
| Siniscalchi ほか 2017 | 16 頭 | 石原式の検査の赤と緑で作った、走る猫の動画を見せる | 反応が人の赤緑の色覚異常に似ていた |

Siniscalchi ほか(2017)は動画の明るさを揃えておらず、明るさの差も結果に関わりうると著者自身が書いている。

「犬は白黒しか見えない」という説は、2 種類の錐体の測定(Neitz ほか 1989、Jacobs ほか 1993)と、色で選び分けた実験(Kasparson ほか 2013)に合わない。

## ツールの変換

犬の 2 種類の錐体の組み合わせは、人の第二色覚(M 錐体がなく、S と L 錐体で色を見る)に近い。そこで、人の第二色覚を画面上で再現する Viénot・Brettel・Mollon(1999)の式を使った。

1. 画素の値を光の量に戻す
2. 光の量を人の 3 種類の錐体の反応に写す
3. M 錐体の反応を、L と S から決め直す(`M' = 0.494207 L + 1.24827 S`)
4. 画素の値に戻す

この式は灰色・青・黄を変えずに残し、赤と緑を同じ黄系の色に寄せる。芝生の上の赤いボールは、芝生とほぼ同じ色になる。

視力のぼかしは、Lind ほか(2017)の値をもとに、写真の横幅が占める視角と犬の視力から、見分けられる縞の細かさの上限を出してかけている。

単純化していることは次のとおり。

- 行列は人の錐体の感度から作られている。犬の L 錐体(555 nm)と人の L 錐体の位置のずれは入っていない
- 暗い所に強いことなど、明るさの感じ方は変えていない
- 分かるのは「どの色の組が見分けにくいか」で、犬にその色がどう見えているかは分からない

## 原典

- Neitz J, Geist T, Jacobs GH (1989) [Color vision in the dog](https://doi.org/10.1017/S0952523800004430). Visual Neuroscience 3: 119–125
- Jacobs GH ほか (1993) [Photopigments of dogs and foxes and their implications for canid vision](https://doi.org/10.1017/S0952523800003291). Visual Neuroscience 10
- Kasparson AA, Badridze J, Maximov VV (2013) [Colour cues proved to be more informative for dogs than brightness](https://doi.org/10.1098/rspb.2013.1356). Proc. R. Soc. B 280
- Siniscalchi M ほか (2017) [Are dogs red–green colour blind?](https://doi.org/10.1098/rsos.170869) Royal Society Open Science 4: 170869
- Lind O ほか (2017) [High visual acuity revealed in dogs](https://doi.org/10.1371/journal.pone.0188557). PLoS ONE 12: e0188557
- Miller PE, Murphy CJ (1995) [Vision in dogs](https://pubmed.ncbi.nlm.nih.gov/7493905/). JAVMA 207: 1623–1634
- Viénot F, Brettel H, Mollon JD (1999) Digital video colourmaps for checking the legibility of displays by dichromats. Color Research & Application 24: 243–252
