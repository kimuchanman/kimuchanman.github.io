---
title: 'KARTE の情報漏洩をまとめた'
description: '2026年11月13日に KARTE(プレイド)が受けた不正アクセスについて、公式発表と報道から、侵入の起点・攻撃の流れ・漏えいした情報・再開の見通しをまとめた。脆弱性の種類は公表されていない'
pubDate: '2026-12-11'
---

KARTE の情報漏洩、断片的にしか追えてなかったのでまとめた。クライアントサイドで頑張ってた認識で、1月復旧目処ってことは、抜本的なアーキテクチャの刷新が必要っぽいなぁ。これは私の推測で、プレイドがアーキテクチャについて何か発表したわけではありません。プレイドが公表しているのは「構造部分を含むシステムの改善が必要だと判断した」というところまでです(後述)。

以下は、2026年12月10日時点で公開されている資料から確認できたことです。

| 項目 | 公表されている内容 |
| --- | --- |
| 発生 | 2026年11月13日未明に攻撃、8時59分に検知 |
| 侵入の起点 | 「データを取得するための公開経路における一部の内部処理の脆弱性」 |
| 脆弱性の種類・CVE・部品名 | 公表なし |
| 盗まれたもの | システムやデータベースに接続するための認証情報 |
| 漏えいの対象 | 導入企業 最大754社分の情報と、プレイド自身が持っていた個人情報 |
| 再開の目標 | 2027年1月中旬に段階的に再開 |

KARTE は株式会社プレイドが提供するサービスで、導入企業のウェブサイトやアプリでの利用者の行動データをもとに、お知らせの表示やメール配信を行います。

## 攻撃の流れ

下の図は、プレイドの発表に書かれた攻撃の流れを順に並べたものです。語句は発表の原文に合わせました。赤い枠が侵入の起点です。「次へ」を押すと、段階ごとに発表の原文を表示します。

<figure class="step-flow">
<div class="sf-controls" hidden><button type="button" data-act="prev">前へ</button><button type="button" data-act="next">次へ</button><button type="button" data-act="all">全体を表示</button><span class="sf-count" aria-live="polite"></span></div>
<div class="sf-diagram">
<div class="sf-node" data-step="1"><span class="sf-num">1</span><b>第三者</b><span>複数経路に断続的に攻撃</span></div>
<div class="sf-arrow" aria-hidden="true"></div>
<div class="sf-node sf-wide" data-step="2"><span class="sf-num">2</span><b>データを取得するための公開経路</b><div class="sf-vuln"><b>一部の内部処理の脆弱性</b><span>種類・CVE・部品名は非公表</span></div></div>
<div class="sf-arrow" aria-hidden="true"></div>
<div class="sf-node" data-step="3"><span class="sf-num">3</span><b>システムやデータベースの接続用認証情報を窃取</b></div>
<div class="sf-branches">
<div class="sf-branch" data-step="4"><div class="sf-arrow sf-dashed" aria-hidden="true"></div><div class="sf-node"><span class="sf-num">3 の先(その 1)</span><b>データベース等からデータを外部に読み出し</b></div></div>
<div class="sf-branch" data-step="5"><div class="sf-arrow" aria-hidden="true"></div><div class="sf-node"><span class="sf-num">3 の先(その 2)</span><b>当社アカウントを乗っ取り、管理画面へ不正アクセス</b></div></div>
</div>
</div>
<ol class="sf-steps" aria-live="polite">
<li data-step="0" hidden><b>「次へ」を押すと 1 段階ずつ進みます</b><p>各段階について、プレイドの発表に何と書いてあるかを表示します。</p></li>
<li data-step="1" value="1"><b>第三者が複数の経路に攻撃を試みた</b><p>「11月13日未明、第三者が複数経路に対して断続的に攻撃を試み」</p><p class="sf-src">出典: プレイド 11月20日の調査結果</p></li>
<li data-step="2" value="2"><b>公開経路の内部処理の脆弱性が悪用された</b><p>「最終的にデータを取得するための公開経路における一部の内部処理の脆弱性が悪用されました」。11月16日の発表では「当社サーバーの脆弱性」と書かれています。脆弱性の種類、CVE 番号、部品の名前は公表されていません。</p><p class="sf-src">出典: プレイド 11月20日の調査結果、11月16日の発表</p></li>
<li data-step="3" value="3"><b>接続用の認証情報が盗まれた</b><p>「当社サーバーの脆弱性を悪用してシステムやデータベースの接続用認証情報を窃取し」。認証情報がどう保管されていたかは書かれていません。</p><p class="sf-src">出典: プレイド 11月16日の発表</p></li>
<li data-step="4" value="4"><b>3 の先(その 1): データベース等からデータが読み出された</b><p>「データベース等からデータを外部に読み出されました」。この読み出しに盗んだ認証情報を使ったかは明記されていないので、図では点線にしています。</p><p class="sf-src">出典: プレイド 11月16日の発表</p></li>
<li data-step="5" value="5"><b>3 の先(その 2): アカウントが乗っ取られ、管理画面に入られた</b><p>「窃取した認証情報を用いて当社アカウントを乗っ取り、管理画面への不正アクセスも発生しました」。管理画面で何が操作されたかは書かれていません。</p><p class="sf-src">出典: プレイド 11月16日の発表</p></li>
</ol>
</figure>

発表が「窃取した認証情報を用いて」と明記しているのは、アカウントの乗っ取りと管理画面への不正アクセスの側だけです。データベース等からの読み出しに盗んだ認証情報を使ったかは明記がないので、点線にしました。読み出しと管理画面への不正アクセスのどちらが先だったかも書かれていません。

- 出典: [プレイド 11月16日「不正アクセスによる個人情報を含む可能性のある情報等の漏えいに関するお詫びとお知らせ」](https://plaid.co.jp/news/20261116/)(11月20日の訂正後の文面)、[プレイド 11月20日「「KARTE」への不正アクセスに関する当社調査結果と、サービス再開の見通し等のお知らせ」](https://plaid.co.jp/news/20261120/)

## 脆弱性について公表されたこと、されていないこと

脆弱性の場所について、11月16日の発表は「当社サーバーの脆弱性」、11月20日の調査結果はもう少し詳しく次のように書いています。

> 11月13日未明、第三者が複数経路に対して断続的に攻撃を試み、最終的にデータを取得するための公開経路における一部の内部処理の脆弱性が悪用されました。
>
> — [プレイド 11月20日の調査結果](https://plaid.co.jp/news/20261120/)

<div class="table-wrap">
<table>
<thead><tr><th>知りたいこと</th><th>公表</th><th>発表に書かれている内容</th></tr></thead>
<tbody>
<tr><td>脆弱性の場所</td><td class="yes">あり</td><td>「データを取得するための公開経路における一部の内部処理」(11月20日)、「当社サーバー」(11月16日)</td></tr>
<tr><td>「公開経路」が具体的に何か</td><td class="no">なし</td><td>説明なし。FAQ にはこの語自体が出てこない</td></tr>
<tr><td>脆弱性の種類</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>CVE 番号、該当する部品の名前</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>プレイドのコードか他社製ソフトか</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>外部の攻撃か内部の犯行か</td><td class="yes">あり</td><td>「第三者が弊社サーバーの脆弱性を悪用した、外部からの不正アクセスです。」(FAQ)</td></tr>
</tbody>
</table>
</div>

- 出典: [11月16日の発表](https://plaid.co.jp/news/20261116/)、[11月20日の調査結果](https://plaid.co.jp/news/20261120/)、[プレイドの FAQ](https://plaid.co.jp/notice/202611-faq/)

報道とまとめ記事も読みましたが、プレイドの発表より詳しい技術情報を書いた記事はありませんでした。[piyolog のまとめ](https://piyolog.hatenadiary.jp/entry/2026/11/18/010752)も脚注で「脆弱性の種別、悪用された機能の詳細、アカウントの種別、管理画面での操作の内容、配信内容への影響は示されていない」と書いています。

## 検知から封じ込めまで

時刻はいずれも2026年11月13日です。

| 時刻 | 出来事 | 検知から |
| --- | --- | ---: |
| 未明(時刻は非公表) | 攻撃 | |
| 8時59分 | 不正アクセスを検知 | 0分 |
| 14時27分頃 | サーバーの停止を開始 | 約5時間28分 |
| 15時23分頃 | 対応を完了 | 約6時間24分 |

経過時間は、発表の時刻から私が計算した値です。検知から対応の完了までは約6時間24分です。プレイドは検知後に、盗まれた認証情報の無効化などを行ったと書いています。

- 出典: [11月16日の発表](https://plaid.co.jp/news/20261116/)(11月20日の訂正後の文面)

## 何が漏れたか

プレイドは、導入企業から預かっていた情報を 4 種類に分け、種類ごとに対象の社数を公表しました。対象が最も多いのは、KARTE と他のサービスをつなぐための認証情報です。

<div class="bar-list">
<div><div class="bar-head"><span>外部サービスとの連携に使用する認証情報の一部</span><span class="bar-n">754社</span></div><div class="bar-track"><div class="bar-fill key" style="width:100%"></div></div><div class="bar-note">KARTE と他のサービス(メール配信など)をつなぐための鍵やパスワードにあたる情報</div></div>
<div><div class="bar-head"><span>KARTE に連携したデータの一部</span><span class="bar-n">570社</span></div><div class="bar-track"><div class="bar-fill" style="width:75.6%"></div></div><div class="bar-note">企業が自社で持つデータ(会員情報など)を KARTE で使うために連携していたもの</div></div>
<div><div class="bar-head"><span>エンドユーザーの解析データの一部</span><span class="bar-n">487社</span></div><div class="bar-track"><div class="bar-fill" style="width:64.6%"></div></div><div class="bar-note">サイト閲覧やクリックなどの行動の記録と、そこから作られたデータ(会員のランクなど)</div></div>
<div><div class="bar-head"><span>エンドユーザーのキャッシュデータの一部</span><span class="bar-n">409社(推定される最大値)</span></div><div class="bar-track"><div class="bar-fill" style="width:54.2%"></div></div><div class="bar-note">処理を速くするために KARTE が一時的に持つデータ。漏えいした分を判別できないため、該当の時間帯に保存されていた可能性がある分を全部数えている</div></div>
</div>

棒の長さは 754社を 100% とした比です。社数は種類ごとの値で、種類どうしの重なりや合計は発表にありません。

これとは別に、プレイド自身が持っていた個人情報も対象になっています。

<div class="stat-pair">
<div class="stat"><div class="stat-v">79,249件</div><div class="stat-l">KARTE を使うために登録されていたメールアドレス</div></div>
<div class="stat"><div class="stat-v">45,816件</div><div class="stat-l">営業やサポートで連絡先をもらった人の情報</div></div>
</div>

- 出典: [11月20日の調査結果](https://plaid.co.jp/news/20261120/)

導入企業の顧客に関する件数は、各社が個別に公表しています。下の表は 2026年11月18日の報道に載っていた値で、各社の発表そのものは確かめていません。

| 企業 | 件数 | 報道の書き方 | 報道 |
| --- | ---: | --- | --- |
| JINS | 最大約1,829万件 | 漏えいの可能性がある | [Impress Watch](https://www.watch.impress.co.jp/docs/news/2157620.html) |
| しまむら | 約700万件 | 会員情報の漏えいが確認されている | [Impress Watch](https://www.watch.impress.co.jp/docs/news/2157620.html) |
| 三菱UFJ銀行 | 650万件 | 性別・年齢・居住地域の漏えいを確認 | [Impress Watch](https://www.watch.impress.co.jp/docs/news/2157620.html) |
| RIZAP | 最大約432万件 | 会員ID、性別、年代、都道府県など | [INTERNET Watch](https://internet.watch.impress.co.jp/docs/news/2157316.html) |

piyolog は、影響を公表した組織を 205 と数えています。これは piyolog の筆者による集計で、プレイドが公表した総数ではありません。

## 被害の範囲に関わる 2 つの事実

発表から読み取れる範囲では、被害の広がりに関わる事実が 2 つあります。

1. 脆弱性で盗まれたのが、データベースに接続するための認証情報だった
   - プレイドの [FAQ](https://plaid.co.jp/notice/202611-faq/) は原因を「システムやデータベースの接続用認証情報を窃取し、データを外部に読み出したこと」と説明しています
2. 契約が終わった企業のデータが削除されずに残っていた
   - プレイドは「本来利用規約に則り適切に削除されるべき情報が、人的オペレーションおよび管理の不備により保管されておりました」と書いています([11月20日の調査結果](https://plaid.co.jp/news/20261120/))
   - このため、今は KARTE を使っていない企業の情報も対象に含まれました。該当する社数は公表されていません([テクノエッジ、プレイドへの取材](https://www.techno-edge.net/article/2026/11/20/5781.html))

認証情報の保管方法や権限の分け方がどうだったかは、発表に書かれていません。

## 12月10日時点の状況

- KARTE は11月13日から全サービスを止めています。プレイドは段階的な再開の目標を2027年1月中旬としています([11月20日の調査結果](https://plaid.co.jp/news/20261120/))
- 再開が2027年1月中旬になる理由として、プレイドは「侵入の経路を塞ぐ等の対策だけではなく、中長期観点で高い堅牢性を維持し続けることを目指した構造部分を含むシステムの改善が必要だと判断いたしました」と書いています。再発防止策そのものは「調査の結果を踏まえて策定してまいります」として、まだ出ていません([11月20日の調査結果](https://plaid.co.jp/news/20261120/))
- プレイドが行った影響範囲の調査は、第三者機関が検証する予定です([FAQ](https://plaid.co.jp/notice/202611-faq/))
- 11月20日より後に出た公式の更新は、KARTE の稼働状況ページの12月2日の 1 件だけでした。該当企業への個別連絡を進めているという報告で、脆弱性や手口の新しい情報はありません([KARTE Status](https://status.karte.io/incidents/rs1gsmckc197)、[プレイドの対応状況のページ](https://plaid.co.jp/notice/))

冒頭の「アーキテクチャの刷新が必要っぽい」という私の推測は、この「構造部分を含むシステムの改善」という記述と、再開まで約2か月かかるという見通しから考えたものです。具体的に何を作り直すのかは、まだ公表されていません。

## 出典

- [プレイド 11月13日「当社サービスへの不正アクセスに関するご報告」](https://plaid.co.jp/news/20261113/)
- [プレイド 11月16日「不正アクセスによる個人情報を含む可能性のある情報等の漏えいに関するお詫びとお知らせ」](https://plaid.co.jp/news/20261116/)
- [プレイド 11月20日「「KARTE」への不正アクセスに関する当社調査結果と、サービス再開の見通し等のお知らせ」](https://plaid.co.jp/news/20261120/)
- [プレイド FAQ](https://plaid.co.jp/notice/202611-faq/)、[対応状況のページ](https://plaid.co.jp/notice/)、[KARTE Status](https://status.karte.io/incidents/rs1gsmckc197)
- [piyolog「プレイドのCXプラットフォーム「KARTE」への不正アクセスについてまとめてみた」](https://piyolog.hatenadiary.jp/entry/2026/11/18/010752)
- [Impress Watch(11月18日)](https://www.watch.impress.co.jp/docs/news/2157620.html)、[INTERNET Watch(11月18日)](https://internet.watch.impress.co.jp/docs/news/2157316.html)、[テクノエッジ(11月20日)](https://www.techno-edge.net/article/2026/11/20/5781.html)
