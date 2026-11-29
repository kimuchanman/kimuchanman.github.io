---
title: '「忘れた」は 6 つの別の出来事'
description: '「忘れた」と一言で呼んでいるものは、覚える・保つ・思い出すの各段階で起きる 6 つの別の出来事に分かれる。日常の例と実験から順に書き、最後に LLM の記録の仕組みに写す'
pubDate: '2026-10-17'
---

最近、LLM に記録を貯めていく仕組みを考えています。記録は放っておくと増え続けるため、捨てる設計が要ります。そこで人間の忘却を手本にできないかと思い、忘却の仕組みを調べ直しました。

調べて分かったのは、「忘れた」と一言で呼んでいるものが、覚える・保つ・思い出すの 3 段階で起きる少なくとも 6 つの別の出来事に分かれることでした。6 つに分けてみると、すべてが損失ではなく、性質も戻せるかも異なります。この 6 つを自分の Claude Code の memory ディレクトリに当てはめたところ、5 つはすでに機構として写せていて、残る 1 つが「再固定化」だと分かりました。

この記事では、6 つの出来事を日常の例と実験から順に整理し、最後に LLM の記録の仕組みへ写します。同じ内容を解説動画（9 分）にもしています。文章より先に見ても、あとで見ても構いません。

<figure class="video-embed">
<iframe src="/videos/forgetting-mechanisms.html" title="忘却を分解すると 6 つの事象になる(解説動画 9:26)" scrolling="no" loading="lazy"></iframe>
<figcaption><a href="/videos/forgetting-mechanisms.html" target="_blank" rel="noopener">動画だけを別タブで開く</a>(台本と出典つき)</figcaption>
</figure>

## 全体像

人の記憶は「覚える → 保つ → 思い出す」の 3 段階に分かれ、忘却は段階ごとに別の形で起きます。覚える段階で 1 つ、保つ段階で 3 つ、思い出す段階で 2 つの計 6 つです。

```mermaid
flowchart TB
  subgraph E["覚える"]
    E1["1 入らない"]
  end
  subgraph K["保つ"]
    K1["2 減衰"]
    K2["3 干渉"]
    K3["4 要旨化"]
  end
  subgraph R["思い出す"]
    R1["5 手がかりの喪失"]
    R2["6 再固定化"]
  end
  E --> K --> R
```

6 つの出来事を、段階・性質・戻せるかの 3 点で並べると次のとおりです。

| 段階 | 出来事 | 性質 | 戻せるか |
| --- | --- | --- | --- |
| 覚える | 1 入らない | 損失 | 戻せない（書かれていない） |
| 保つ | 2 減衰 | 曲線の形は確か、原因は未決着 | 原因次第 |
| 保つ | 3 干渉 | 取り出しの失敗 | 手がかりを変えれば戻せる（古い連合が消えるとする説もあり、見解が分かれる） |
| 保つ | 4 要旨化 | 整理 | 個別は戻らないが要旨が残る |
| 思い出す | 5 手がかりの喪失 | 取り出しの失敗 | 手がかりを戻せば戻る |
| 思い出す | 6 再固定化 | 思い出すこと自体が記憶を変える | 変わった後の形で残る |

「忘れた」を 1 つの出来事として扱うと、全部を損失として悔やむことになります。こうして 6 つに分けると、悔やむべきものと、そうでないものが分かれます。

## 覚える段階

### 1. 入らない

10 円玉の裏の絵を、見ずに描いてみてください。毎日見ているはずなのに、描けない人が多いと思います。

描けないのは忘れたからではなく、最初から記憶に書かれていないためです。硬貨を見分けるには色と大きさで足りるため、裏の絵に注意が向かず処理されません。

Nickerson と Adams が 1979 年にアメリカの 1 セント硬貨で調べたところ、毎日見ている硬貨なのに表の顔の向きすら自信を持って答えられない人がほとんどでした。電話と電卓で数字の並びが違うことに答えられないのも同じ型です。

「忘れた」と言われる出来事の中で、私はこの「入らない」が一番多いのではないかと思っています。

## 保つ段階

### 2. 減衰

一度入った記憶は、時間とともに弱ります。Ebbinghaus は 1885 年に、自分で無意味な綴りを覚えてこの減り方を測りました。

指標は「節約率」で、覚え直しにかかる手間がどれだけ減るかを表します。彼の近似式から計算すると、経過時間ごとの節約率は次のとおりです。

| 経過 | 20 分 | 1 時間 | 1 日 | 30 日 |
| --- | --- | --- | --- | --- |
| 節約率 | 57% | 47% | 30% | 21% |

最初の 1 時間で半分落ち、その後はゆるやかになります。

ただし、この減り方が時間そのものの効果なのかは、まだ決着していません。Jenkins と Dallenbach は 1924 年に、覚えた後に寝た 8 時間と起きていた 8 時間を比べ、寝た方が忘れ方が少ないと示しました。

経過した時間の長さは同じなので、記憶を減らしているのは時間ではなく、起きている間に受ける別の経験だという読みが有力です。この別の経験による妨げが、次の「干渉」にあたります。

### 3. 干渉

引っ越して 1 か月ほどの間に、書類へ前の住所を書いてしまうことがあります。新しい住所を覚えていないわけではありません。「住所は？」という 1 つの手がかりに前の住所と新しい住所の 2 つがつながっていて、強い方を先に思い出してしまいます。

干渉には 2 つの向きがあり、記憶どうしが似ているほど強く起きます。

- 順向干渉: 古い記憶が、新しい記憶の取り出しを邪魔する
- 逆向干渉: 新しい記憶が、古い記憶を邪魔する

Greenberg と Underwood が 1950 年に単語の対の一覧を覚えさせた実験では、前に覚えた一覧の数によって 2 日後の想起が変わりました。

| 前に覚えた一覧の数 | 0 | 1 | 2 |
| --- | --- | --- | --- |
| 2 日後の想起 | 70% | 40% | 25% |

Underwood は 1957 年に、忘却の大半はこの干渉だと主張しています。

### 4. 要旨化

先月 14 日の昼食は思い出せないのに、「だいたい社食」とは答えられます。忘れたのか覚えているのかといえば、両方です。

標準モデルと呼ばれる説明では、人の記憶には速さと役割の異なる 2 つの系があります。睡眠中に海馬の記録が何度も再生されて新皮質へ少しずつ写され、個別の日付の代わりに要旨が残るという仕組みです。

```mermaid
flowchart LR
  H["海馬<br/>速く書く・小容量<br/>日付つきの個別出来事"] -->|"睡眠中に何度も再生して写す"| N["新皮質<br/>ゆっくり書く<br/>一般的な知識・要旨"]
```

写し終わると個別の日付は海馬から消え、「昼はだいたい社食」という要旨が新皮質に残ります。

※ 個別の出来事が海馬から消えるかどうかには異論があります。多重痕跡説は、出来事の記憶は海馬に残り続けるとする立場です。要旨が新皮質にできる点は両説で共通です。

なぜ最初から新皮質に書かないのでしょうか。McClelland らが 1995 年に計算機で示したところでは、新皮質に速く書くと既にある知識を上書きして損なってしまいます。そのため、速い一時保管と遅い統合の 2 系が要るという説明です。

この要旨化は損失ではなく整理です。個別の事例が全部残っていたら一般化できず、毎回事例に戻ることになります。

## 思い出す段階

### 5. 手がかりの喪失

別の部屋に行って用事を忘れ、元の部屋に戻ると思い出すことがあります。記憶が消えて戻ってきたわけではありません。

記憶の痕跡は残っていて、取り出すための手がかりが一時的に失われていただけです。元の部屋に戻ると、机や画面を手がかりにして思い出せます。

Radvansky らは 2011 年に、人が戸口を通ると作業記憶の「いま何の場面か」が更新され、前の場面の情報が失われることを示しました。仮想空間の戸口でも起きるそうです。

Tulving と Pearlstone は 1966 年に、思い出せなかった単語でも分類名を見せられると答えられることを示しました。記憶が保存されているかと、たどり着けるかは別の問題です。

Tulving は 1974 年に、忘れたとは痕跡が消えたことではなくたどり着けないことかもしれない、という副題の論文を書いています。忘却の多くがこの型だという主張です。

### 6. 再固定化

思い出すという行為は、保存した記憶を読み取るだけではありません。上書きつきの読み取りです。

Loftus と Palmer は 1974 年に、同じ事故の映像を見せて速度を聞く質問の 1 語だけを変えました。質問の 1 語と答えの関係は次のとおりです。

| 質問の動詞 | 推定速度（マイル/時） | 1 週間後「ガラスは割れていたか」に「はい」 |
| --- | --- | --- |
| 激突した | 41 | 32% |
| ぶつかった | 34 | 14% |
| 接触した | 32 | （未報告） |

映像に割れたガラスはありません。

この書き換えは、思い出すたびに記憶の痕跡が一時的に不安定になり、保存し直されるために起きます。

```mermaid
flowchart LR
  A["記憶を思い出す"] --> B["痕跡が一時的に<br/>不安定になる"]
  B --> C["その場の情報が混ざる<br/>（質問の言葉・他人の話）"]
  C --> D["混ざった形で<br/>保存し直される"]
```

思い出すときに質問の言葉や他人の話があると、元の記憶に混ざった形で固定されます。Nader らは 2000 年にラットで、思い出した直後にタンパク質の合成を止めるとその記憶が失われることを示しました。保存のやり直しが実際に起きている証拠です。

人間が「もっともらしく間違える」源の 1 つは、この再固定化にあります。

## LLM の記録に写す

冒頭の話に戻ります。私の場合は Claude Code の memory ディレクトリに、1 ファイル 1 事実の Markdown を貯めています。この仕組みを 6 つの出来事と照らし合わせると、5 つはすでに機構として写せていました。

- 1 入らない: 入口で選別し、本体が別の場所にあるなら 1 行だけ書く
- 2 減衰: 読まれた記録をログに取り、読まれないものを読む対象から外す
- 3 干渉: 同じ領域の事例が増えたら 1 件の規則にまとめる
- 4 要旨化: 経緯を 1 行の要旨にして、原本へのポインタを残す
- 5 手がかりの喪失: 消す代わりに索引から外し、戻せるようにしておく

写せていなかったのは、6 の再固定化でした。人間は思い出すたびに現状に合わせて記憶を書き換えますが、私の仕組みは記録を読んだ事実を残すだけです。読んだ記録を使ったか、古いと分かったかを残していないため、ここを次に作ります。

人間と違う点も 1 つあります。人間の要旨化は原本を消すので偽記憶が出ますが、記録の仕組みは保管層を持てるため索引から外しても原本は消えません。この点では、人間より安全に忘れられます。

## 出典

- Nickerson & Adams (1979) Long-term memory for a common object. Cognitive Psychology 11(3)
- Rinck (1999) Memory for everyday objects: Where are the digits on numerical keypads? Applied Cognitive Psychology 13(4)
- Ebbinghaus の節約率の近似式: https://en.wikipedia.org/wiki/Forgetting_curve（本文の 57 / 47 / 30 / 21% はこの式から計算しました）
- Jenkins & Dallenbach (1924)、Greenberg & Underwood (1950)、Underwood (1957): https://en.wikipedia.org/wiki/Interference_theory
- McClelland, McNaughton & O'Reilly (1995) Why there are complementary learning systems in the hippocampus and neocortex. Psychological Review 102(3)
- Radvansky, Krawietz & Tamplin (2011): https://en.wikipedia.org/wiki/Event_perception
- Tulving & Pearlstone (1966)、Tulving (1974): https://en.wikipedia.org/wiki/Cue-dependent_forgetting
- Loftus & Palmer (1974) Reconstruction of automobile destruction. Journal of Verbal Learning and Verbal Behavior 13(5)
- Nader, Schafe & LeDoux (2000): https://en.wikipedia.org/wiki/Memory_consolidation

## 動画の出典

- Nickerson & Adams (1979) Long-term memory for a common object. Cognitive Psychology 11(3) https://en.wikipedia.org/wiki/Encoding_(memory) 経由(1 セント硬貨。数値は使っていない)
- Rinck (1999) Memory for everyday objects: Where are the digits on numerical keypads? Applied Cognitive Psychology 13(4) 同上経由
- https://en.wikipedia.org/wiki/Forgetting_curve(Ebbinghaus の節約率の近似式 b = 100k / ((log t)^c + k), c=1.25, k=1.84。動画の 57/47/30/21% はこの式から計算した)
- https://en.wikipedia.org/wiki/Interference_theory(Jenkins & Dallenbach 1924 の睡眠対覚醒、Greenberg & Underwood 1950 の 70/40/25%、Underwood 1957)
- https://en.wikipedia.org/wiki/Memory_consolidation(Squire & Alvarez 1995 の標準モデル、Nader, Schafe & LeDoux 2000 の再固定化)
- McClelland, McNaughton & O'Reilly (1995) Why there are complementary learning systems in the hippocampus and neocortex. Psychological Review 102(3)
- https://en.wikipedia.org/wiki/Event_perception(Radvansky, Krawietz & Tamplin 2011 の戸口効果)
- https://en.wikipedia.org/wiki/Cue-dependent_forgetting(Tulving & Pearlstone 1966、Tulving 1974 American Scientist)
- Loftus & Palmer (1974) Reconstruction of automobile destruction. JVLVB 13(5) https://en.wikipedia.org/wiki/Elizabeth_Loftus(41/34/32 mph)と https://www.simplypsychology.org/loftus-palmer.html(ガラス 32% 対 14%)
- notes/2026-10-17-人間の忘却から借りる部品.md(human-llm-coexistence リポジトリ。対応表の出どころ)

音声は VOICEVOX:ずんだもん / VOICEVOX:四国めたん、イラストは VOICEVOX 公式(© SSS LLC)です。
