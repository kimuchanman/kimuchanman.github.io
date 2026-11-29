---
title: '処理流暢性に囚われない、予測差分から導く真の理解'
description: '読んでいる間の「わかった」は処理が軽かったという信号で、理解の信号ではない。読む前に予測を書き、外れた箇所を差分として理解に残す'
pubDate: '2026-10-18'
updatedDate: '2026-11-03'
---

記事を読んでいる間は完全にわかった気がしたのに、翌日何も見ずに説明しようとすると出てきません。この経験を何度もしているうちに、読んでいる間の「わかった」は理解とは別のものを測っているのではないかと思うようになりました。調べてみると、実際に別のものでした。

読んでいるときの「わかった」という感覚は、処理が軽かったという信号（処理流暢性）であり、理解の信号ではありません。理解を更新するには、読む前に予測を書き、実物との差分を得る必要があります。

読むだけだと処理流暢性による「わかった感」で止まりますが、予測を書いてから読むと実物との差分に気づき、理解を更新できます。

```mermaid
flowchart TB
  P1["予測を書いてから読む"] --> P2["差分 = 実際 − 予測"] --> P3["差分の分だけ更新"]
  R1["読むだけ"] --> R2["処理流暢性<br/>（読みやすさ・既視感）"] --> R3["わかった感<br/>（更新なし）"]
```

同じ内容を解説動画（5 分）にもしています。文章より先に見ても、あとで見ても構いません。

<figure class="video-embed">
<iframe src="/videos/fluency-vs-diff.html" title="処理流暢性に囚われない、予測差分から導く真の理解(解説動画 5:30)" scrolling="no" loading="lazy"></iframe>
<figcaption><a href="/videos/fluency-vs-diff.html" target="_blank" rel="noopener">動画だけを別タブで開く</a>(台本と出典つき)</figcaption>
</figure>

## 処理流暢性による「わかった感」

認知心理学では、文章の読みやすさや処理のしやすさを処理流暢性（processing fluency）と呼びます。処理流暢性が高いと、人は理解できた・覚えられたと感じやすくなります。整った文章や 2 回目の読書、見覚えのある話で、この感覚は強く出ます。すらすら読めた記事ほど「わかった」と感じますが、その感覚は当てになりません。

### 文字の大きさと記憶の予想

Rhodes と Castel は 2008 年に、同じ単語を大きい文字と小さい文字で見せて「覚えられそうか」を予想させました。大きい文字の方が「覚えられそう」という予想は高く出ましたが、実際に思い出せたかには差がありませんでした。

この実験では、読みやすさが覚えた感に変わっています。

### 繰り返し読む確信と 1 週間後の想起

もっと困る結果もあります。Roediger と Karpicke は 2006 年に、文章を繰り返し読む群と、1 回読んだあとに思い出すテストを受ける群を比べました。本人の確信と 1 週間後の想起は、次の表のとおりです。

| | 本人の確信 | 1 週間後の想起 |
| --- | --- | --- |
| 繰り返し読む | 高い | 低い |
| 読んでから想起テスト | 低い | 高い |

1 週間後に思い出せたのはテスト群の方なのに、繰り返し読んだ群の方が「覚えられる」と答えています。読むたびに処理流暢性が上がるため、本人の確信だけが上がります。

## 予測の差分による理解の更新

理解の信号になるのは、予測と実際の差分です。

### Rescorla と Wagner の学習の式

Rescorla と Wagner が 1972 年に出した学習の式があります。

```
ΔV = αβ(λ − V)
```

ΔV は 1 回の経験でどれだけ学習が進むかを表し、λ − V は「実際 − 予測」を表します。差分が 0 なら学習も 0 です。

予測を立てずに読むと V がないため引き算ができず、読んだ内容をそのまま受け取るだけになります。読むだけの「わかった」が翌日に消えているのは、この式で言えば ΔV が出ていなかったからです。

### 外れた予測でも残る記憶

外れた予測でも差分は出ます。Kornell たちは 2009 年に、単語の対を覚える課題で「予測群」と「読むだけの群」を比べました。

予測群は最初の単語だけを 8 秒見て相手を当てずっぽうで答え、そのあと対を 5 秒見ます。読むだけの群は対を 13 秒見るため、1 回あたりの時間は同じでも答えを見ている時間は長くなります。それでも、最終テスト（5 分後）と 38 時間後の正答率は次の結果になりました。

| 群 | 1 回の使い方 | 答えを見る時間 | 5 分後 | 38 時間後 |
| --- | --- | --- | --- | --- |
| 予測してから読む | 8 秒予測 + 5 秒読む | 5 秒 | 67% | 47% |
| 読むだけ | 13 秒読む | 13 秒 | 55% | 35% |

予測群の答えは 8〜9 割が外れていましたが、5 分後も 38 時間後も読むだけの群を上回りました。時間をかけて読んでも差分は出ず、外れた予測を置いた方が記憶に残ります。

## 読む前の予測と使い分け

読む前に書く予測は数行でよく、外れていて構いません。読んだあとは当たった箇所を流し、外れた箇所だけを見ます。

外れた箇所が、自分のモデルと実物がずれている場所です。そこを理解すれば、「読めた」ではなく「ここがこう違った」という差分の形で理解が残ります。

### PR レビューとコードベース理解の例

たとえば、開発の場面では次のように進めます。

- PR のレビュー: diff を開く前に、タイトルと説明から「触るファイルはどこで、難しいのはどこか」を書いてから開きます
- 新しいコードベースの理解: 画面と要件を見て自分ならどう分けるかを書いてから、実物と照らします。外れた場所にそのチームの判断があります

### AI を使う場面での使い分け

AI に頼めば構成図や解説動画は数分で手に入りますが、頼む前に予測を書く時間はなくなります。すべての対象に予測を書く必要はなく、目的に応じて次のように使い分けます。

- 話についていければよい対象: 眺めて済ませて構いません
- 障害対応のように自分の判断で動く必要がある対象: 頼む前に「たぶんこう通る」「ここが落ちたらこうなる」を数行書き、外れた行についてだけ追加で聞きます

どこまで理解するかの使い分けは、[理解の方法を使い分けるフレームワーク](/blog/understanding-framework/) に書きました。

## 検証されていない「わかった」

予測を書かずに読んで「わかった」とした箇所は、検証されていません。処理流暢性が高かった箇所ほど「わかった」に入るため、むしろ危ない箇所です。

私はこの「わかった」が出たら、処理流暢性なのか予測の差分なのかを一度疑うようにしています。

## 出典

- Rhodes & Castel (2008) Memory predictions are influenced by perceptual information: Evidence for metacognitive illusions. Journal of Experimental Psychology: General 137(4). https://pubmed.ncbi.nlm.nih.gov/18999356/
- Roediger & Karpicke (2006) Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science 17(3). https://pubmed.ncbi.nlm.nih.gov/16507066/
- Rescorla & Wagner (1972) の式: https://en.wikipedia.org/wiki/Rescorla%E2%80%93Wagner_model
- Kornell, Hays & Bjork (2009) Unsuccessful retrieval attempts enhance subsequent learning. Journal of Experimental Psychology: Learning, Memory, and Cognition 35(4). http://web.williams.edu/Psychology/Faculty/Kornell/Publications/Kornell.Hays.Bjork.2009.pdf (67% / 55% は実験 4、38 時間後の 47% / 35% は実験 5)
- 処理の流暢さ: https://en.wikipedia.org/wiki/Processing_fluency

## 動画の出典

- Kornell, Hays & Bjork (2009) Unsuccessful retrieval attempts enhance subsequent learning. JEP:LMC 35(4) http://web.williams.edu/Psychology/Faculty/Kornell/Publications/Kornell.Hays.Bjork.2009.pdf(実験 1: .41 vs .31、実験 4: 1 回 13 秒で揃えて .67 vs .55、実験 5: 38 時間後 .47 vs .35)
- Rhodes & Castel (2008) Memory predictions are influenced by perceptual information. JEP:General 137(4) https://pubmed.ncbi.nlm.nih.gov/18999356/(要旨のみ。数値は使っていない)
- Roediger & Karpicke (2006) Test-enhanced learning. Psychological Science 17(3) https://pubmed.ncbi.nlm.nih.gov/16507066/(要旨のみ。数値は使っていない)
- https://en.wikipedia.org/wiki/Rescorla%E2%80%93Wagner_model
- https://en.wikipedia.org/wiki/Processing_fluency

音声は VOICEVOX:ずんだもん / VOICEVOX:四国めたん、イラストは VOICEVOX 公式(© SSS LLC)です。
