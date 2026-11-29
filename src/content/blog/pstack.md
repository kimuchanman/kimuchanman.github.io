---
title: 'pstack の解説(エージェントに自分の仕事を確かめさせる仕組み)'
description: 'Cursor のプラグイン pstack(0.15.26)は、エージェントの「直しました」を証拠付きにするスキルの集まり。入口・手順書・道具・規則の構成と、検証・記憶・出荷の判定に込められた考え方を、一次情報から読む'
pubDate: '2026-10-18'
---

pstack は、Cursor のプラグインとして公開されているスキルの集まりです。作者は poteto (Lauren Tan) さんで、README の時点では Cursor に所属していました。この記事では、2026-10-18 時点の pstack 0.15.26 (cursor/plugins のコミット 0b8e952) と、poteto さんの記事や投稿だけを出典にして仕組みと考え方を読みます。

pstack が解こうとしている問題は 1 つです。エージェントが「直しました。テストも通っています」と報告しても、それはエージェントがそう判断したという情報でしかありません。

人間が差分を読み、アプリを動かして確かめる限り、エージェントを何体並べても確かめられる数は人間 1 人分で止まります。README にも「質を伴わない処理量は目標ではない」とあります。

## 全体像

pstack が持つ部品と、プロジェクト側に置く仕組みの関係は次のとおりです。

```mermaid
flowchart TB
  entry["入口: /poteto-mode<br/>依頼を読んで手順書を選ぶ"]
  pb["Playbook 23<br/>作業の種類ごとの手順書"]
  sk["Skill 31<br/>手順の途中で呼ぶ道具"]
  pr["Principle 24<br/>短い判断の規則"]
  vs["検証スキル verify-アプリ名<br/>+ Feature Map(機能の索引)"]
  repo["リポジトリの構造<br/>アーキテクチャ・型・lint・テスト"]
  entry --> pb --> sk
  pb --> pr
  sk --> vs
  vs --> repo
```

上の 4 つ（入口・手順書・道具・規則）は pstack が持つ部品で、下の 2 つはプロジェクトの側に置くものです。pstack には、下の 2 つをプロジェクトに作らせ、保たせる道具も含まれています。

## 依頼と手順書の扱い

### 依頼に書く 5 項目

依頼には「何をもって完了か」を書き、やり方やスキルの並びは書きません。手順書（Playbook）自体が順番を持っており、手で並べると手順が抜けたり入れ替わったりするからです。

依頼に書くのは、次の 5 つまでです。

- 目的
- 完了の判定
- 見たい証拠
- 分かっていること
- 本当の制約

### 手順書と Todo リスト

エージェントは、選ばれた手順書を要約せずに Todo リストの先頭へそのまま写します。作業の中で飛ばす手順があっても項目は消さず、skip とその理由を書いて残します。

## 検証と出荷の基準

場面ごとに証拠として扱うものと扱わないものは、次のとおりです。

| 場面 | 証拠や判定に使うもの | 証拠や判定に使わないもの |
| --- | --- | --- |
| Bug fix の再現と確認 | 報告と同じ画面や CLI での実行結果 | 単体テストの合格、予防策だけの仮説 |
| 主張の裏づけ（Prove It Works） | 証拠、または測定・推論・推測のラベル | 代わりの指標、自己申告、「コンパイルが通った」 |
| 出荷の判定（shipping） | 別エージェントによる利用者と同じ操作 | CI の緑、ボットの承認 |

### Bug fix の再現とコミット順

Bug fix の手順書の冒頭には、「出荷する行はすべて実行時の証拠にたどれること」という方針があります。「役に立つかもしれない予防策」は仮説であって、修正ではありません。

そのためエージェントは、報告されたものと同じ画面や CLI で不具合を自ら再現し、修正後の確認も同じ面で行います。単体テストが通っても、「不具合がない」証拠にはなりません。

さらに、失敗する再現を修正より先にコミットします。こうすることで、履歴に壊れていた証拠と直った証拠が順に並びます。

### 主張の証拠とラベル

Prove It Works という原則では、主張と同じ文に証拠か「測定・推論・推測」のラベルを付けます。代わりの指標や自己申告、「コンパイルが通った」という報告だけで済ませることは認められません。

ガイドでは、証拠のない自信のある返答を警告のサインとして扱っています。

### 別エージェントによる出荷判定

poteto-mode の規則には "Green is not safe" と書かれています。CI が緑であっても、変更を出してよいとは限りません。

出荷の手順書では、PR ごとにコードを書いていない別のエージェントが利用者と同じ操作で変更を動かし、出せるかを判定します。CI の緑もボットの承認も、変更を動かしていないため判定には数えません。

そのうえで、下から連続して判定が通った範囲だけを 1 本ずつマージします。

## プロジェクト側の検証と記憶

### 検証スキルと Feature Map の維持

エージェントがアプリを動かして確かめる手段は、プロジェクトの側に置きます。/create-verification-skill を使うと、リポジトリを読んで起動・状態の点検・操作・証拠・後片付けの節を持つ検証スキルを作れます。

作成時に人に聞くのは、コードから分からないことだけです。あわせて用意する機能の索引（Feature Map）には、機能ごとのたどり着き方と操作のしかたを書きます。

アプリの変更にともなって索引は古くなるため、/maintain-verification-skill を少なくとも 1 日 1 回回して保ちます。

### コードベースの記憶と /correct

poteto さんは解説記事の第 1 回で「コードベースこそが究極の記憶だ」と書いています。2026-10-16 の投稿では、エージェントの仕事を信頼する手段を次の 4 段に並べ、上ほど力を入れるよう勧めています。

1. コードの改善
2. 静的解析
3. 文章
4. 人のレビュー

エージェントは既にあるものを写し、一番短い道を取ります。そのため、正しいやり方を一番簡単なやり方にしておけば、その間違いは起きなくなります。

この仕組みで使う道具が /correct です。2 回起きた間違いを集め、直せる一番上の段で直します。さらに、新しいチェックが過去に実際に起きた間違いで失敗することまで確かめます。

## 0.15.9 から 0.15.26 で増えたもの

2026-10-03 の 0.15.9 から 10-18 の 0.15.26 までに、pstack のフォルダには 45 本のコミットが入り、スキルが 5 つ増えました。

- /poteto-help: 質問に答え、送るためのプロンプトを渡します。作業は始めません
- /in-your-own-words と /sharpen: 作業の前に、目的と問題を言い直させます
- /ketchup: 前回の発言からの変化と、利用者が決めることを全部並べます
- /create-formal-verification-skill (10-17): テストでは届かない競合や状態の遷移を、TLA+ などの形式検証で確かめるスキルを作ります

あわせて、Claude Code にもプラグインとして入れられるようになりました。

## 解説動画

ここまでの内容を、ずんだもんと四国めたんの掛け合いの動画（11 分）にもしています。Bug fix の手順書と検証スキルの例は、動画の方が具体的です。

<figure class="video-embed">
<iframe src="/videos/pstack.html" title="pstack の入口と検証(解説動画 11:28)" scrolling="no" loading="lazy"></iframe>
<figcaption><a href="/videos/pstack.html" target="_blank" rel="noopener">動画だけを別タブで開く</a>(台本と出典つき)</figcaption>
</figure>

作る前に人に聞く grill と、作ってから見せる pstack の使い分けは、[先に決めるか、作ってから決めるか(grill/pstack)](/blog/decide-before-or-after/) に書きました。

## 出典

- https://github.com/cursor/plugins/tree/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack (pstack 0.15.26)
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/README.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/poteto-mode/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/poteto-mode/playbooks/bug-fix.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/poteto-mode/playbooks/shipping.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/principle-prove-it-works/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/principle-never-block-on-the-human/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/correct/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/create-verification-skill/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/create-formal-verification-skill/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/poteto-help/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/in-your-own-words/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/sharpen/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/skills/ketchup/SKILL.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/guide/README.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/guide/02-poteto-mode.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/guide/06-verify-and-ship.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/guide/07-overnight.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/guide/09-make-it-yours.md
- https://github.com/cursor/plugins/blob/0b8e952052d482ee6de06deebf14d590d77b1b34/pstack/docs/harness/claude-code.md
- https://github.com/cursor/plugins/compare/e43c7ee26e0038c6c1fa8380dd34ce86ff94cb2a...0b8e952052d482ee6de06deebf14d590d77b1b34 (0.15.9 → 0.15.26)
- https://github.com/poteto/verification-skill-example/blob/d5abe70d0d8c671672b6cef4069363f26c488feb/.cursor/skills/verify-atlas/SKILL.md
- https://x.com/poteto/status/2094457600259842065 (The Complete Guide to pstack Pt. 1, 2026-08-31)
- https://x.com/poteto/status/2097732320606507506 (The Complete Guide to pstack Pt. 2, 2026-09-09)
- https://x.com/poteto/status/2102050467505430555 (2,500 PRs, 2026-09-21)
- https://x.com/poteto/status/2111133080526495985 (信頼の 4 段, 2026-10-16)
- https://x.com/kentcdodds/status/2106614158712254515
- https://x.com/poteto/status/2106818232787276178
- https://github.com/mattpocock/skills/blob/49dd158d1076134a641b33efb035946536778336/docs/productivity/grilling.md

音声は VOICEVOX:ずんだもん / VOICEVOX:四国めたん、イラストは VOICEVOX 公式(© SSS LLC)です。
