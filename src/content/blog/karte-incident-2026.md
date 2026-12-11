---
title: 'KARTE の情報漏洩はどこの脆弱性が原因か'
description: 'プレイドの CX プラットフォーム KARTE で 2026年11月13日に起きた不正アクセスと情報漏えいについて、公式発表と報道の原文から、侵入の起点になった脆弱性の場所、攻撃の流れ、漏えいした情報、公表されていない点を整理した。脆弱性の種類は公表されていない'
pubDate: '2026-12-11'
updatedDate: '2026-12-11'
---

<p class="note">調査メモ / 2026年12月10日 確認</p>

KARTE は株式会社プレイドが提供するサービスで、導入企業のウェブサイトやアプリでの利用者の行動データをもとに、お知らせの表示やメール配信を行います。2026年11月13日にこの KARTE が不正アクセスを受けました。

<div class="callout">
<p><strong>結論: 公表されている場所は「データを取得するための公開経路における一部の内部処理」までです。脆弱性の種類は公表されていません。</strong></p>
<ul>
<li>侵入の起点は、プレイドのサーバーにある「データを取得するための公開経路」の内部処理の脆弱性でした。</li>
<li>攻撃者はこの脆弱性で、システムやデータベースに接続するための認証情報を盗みました。続いて、データベース等からデータが外部に読み出されました。</li>
<li>脆弱性の種類、CVE 番号、該当する部品の名前、プレイドが書いたコードか他社製のソフトかは、プレイドの発表 3 本と FAQ のどれにも書かれていません。</li>
</ul>
<p class="note">成り立つ条件: プレイドの公式サイト、対応状況のページ、KARTE の稼働状況ページを 2026年12月10日に確認した範囲です。東京証券取引所への適時開示と IR 資料は見ていません。</p>
</div>

## 攻撃の流れ

下の図は、プレイドの発表に書かれた攻撃の流れを左から右に(スマホでは上から下に)並べたものです。箱の中の語句は発表の原文に合わせました。赤い箱が侵入の起点です。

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
<div class="sf-branch" data-step="5"><div class="sf-arrow" aria-hidden="true"></div><div class="sf-node"><span class="sf-num">3 の先(その 2)</span><b>アカウントを乗っ取り、管理画面へ不正アクセス</b></div></div>
</div>
</div>
<figcaption class="note">発表が「窃取した認証情報を用いて」と明記しているのは、アカウント乗っ取りと管理画面の側(実線)だけです。データベース等からの読み出しに認証情報を使ったかは明記がないので、破線にしました。読み出しと管理画面への不正アクセスのどちらが先だったかも、発表に書かれていません。</figcaption>
<ol class="sf-steps" aria-live="polite">
<li data-step="0" hidden><b>「次へ」を押すと 1 歩ずつ進みます</b><p>各段階について、プレイドの発表に何と書いてあるかを表示します。</p></li>
<li data-step="1" value="1"><b>第三者が複数の経路に攻撃を試みた</b><p>「11月13日未明、第三者が複数経路に対して断続的に攻撃を試み」。どの経路が試されたかは書かれていません。</p><p class="sf-src">出典: プレイド 11月20日の調査結果</p></li>
<li data-step="2" value="2"><b>公開経路の内部処理の脆弱性が悪用された</b><p>「最終的にデータを取得するための公開経路における一部の内部処理の脆弱性が悪用されました」。11月16日の発表では「当社サーバーの脆弱性」と書かれています。種類、CVE、部品名は非公表です。</p><p class="sf-src">出典: プレイド 11月20日の調査結果、11月16日の発表</p></li>
<li data-step="3" value="3"><b>接続用の認証情報が盗まれた</b><p>「当社サーバーの脆弱性を悪用してシステムやデータベースの接続用認証情報を窃取し」。認証情報がどこにどう保管されていたかは書かれていません。</p><p class="sf-src">出典: プレイド 11月16日の発表</p></li>
<li data-step="4" value="4"><b>3 の先(その 1): データベース等からデータが読み出された</b><p>「データベース等からデータを外部に読み出されました」。この読み出しに盗んだ認証情報を使ったかは明記されていません。11月20日の調査結果には「該当の脆弱性を利用して一部のデータが不正取得され」と書かれています。</p><p class="sf-src">出典: プレイド 11月16日の発表</p></li>
<li data-step="5" value="5"><b>3 の先(その 2): アカウントが乗っ取られ、管理画面に入られた</b><p>「窃取した認証情報を用いて当社アカウントを乗っ取り、管理画面への不正アクセスも発生しました」。管理画面で何が操作されたかは書かれていません。その 1 とその 2 の時間の前後も公表されていません。</p><p class="sf-src">出典: プレイド 11月16日の発表(「アカウントを乗っ取り」の語は 11月16日の発表だけにあります)</p></li>
</ol>
</figure>

## 脆弱性について公表されたこと、されていないこと

プレイドは脆弱性の場所を 2 通りの言い方で説明しています。11月16日の発表は「当社サーバーの脆弱性」、11月20日の調査結果はそれより詳しい言い方です。

<blockquote>
<p>11月13日未明、第三者が複数経路に対して断続的に攻撃を試み、最終的にデータを取得するための公開経路における一部の内部処理の脆弱性が悪用されました。</p>
<footer><a href="https://plaid.co.jp/news/20261120/">プレイド「「KARTE」への不正アクセスに関する当社調査結果と、サービス再開の見通し等のお知らせ」(2026年11月20日)</a><span class="tag full">本文</span></footer>
</blockquote>

<div class="table-wrap">
<table>
<thead><tr><th>知りたいこと</th><th>公表</th><th>発表に書かれている内容</th></tr></thead>
<tbody>
<tr><td>脆弱性の場所</td><td class="yes">あり</td><td>「データを取得するための公開経路における一部の内部処理」(11月20日)、「当社サーバー」(11月16日)</td></tr>
<tr><td>「公開経路」が具体的に何か</td><td class="no">なし</td><td>説明はありません。FAQ にはこの語自体が出てきません</td></tr>
<tr><td>脆弱性の種類</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>CVE 番号、該当する部品の名前</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>プレイドのコードか他社製ソフトか</td><td class="no">なし</td><td>記載なし</td></tr>
<tr><td>外部の攻撃か内部の犯行か</td><td class="yes">あり</td><td>「第三者が弊社サーバーの脆弱性を悪用した、外部からの不正アクセスです。」(FAQ)</td></tr>
<tr><td>詳細を出さない理由</td><td class="no">なし</td><td>明示なし。FAQ に「詳細は引き続き調査しており、」とあります</td></tr>
</tbody>
</table>
</div>

<p class="note">出典: <a href="https://plaid.co.jp/news/20261116/">11月16日の発表</a><span class="tag full">本文</span> <a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span> <a href="https://plaid.co.jp/notice/202611-faq/">プレイドの FAQ</a><span class="tag full">本文</span></p>

報道とまとめ記事 5 本も読みましたが、プレイドの発表より詳しい技術情報を書いた記事はありませんでした。セキュリティ事故のまとめで知られるブログ piyolog は、脚注で次のように書いています。

<blockquote>
<p>脆弱性の種別、悪用された機能の詳細、アカウントの種別、管理画面での操作の内容、配信内容への影響は示されていない。</p>
<footer><a href="https://piyolog.hatenadiary.jp/entry/2026/11/18/010752">piyolog「プレイドのCXプラットフォーム「KARTE」への不正アクセスについてまとめてみた」</a><span class="tag part">前半 約4万字のみ本文</span></footer>
</blockquote>

## 検知から封じ込めまで

攻撃は11月13日の未明に始まり、プレイドは同じ日の 8時59分に検知しました。攻撃の開始時刻は公表されていません。

<figure>
<div class="timeline">
<div class="tl-pre"><b>未明に攻撃</b><span>時刻は非公表</span></div>
<div class="tl-gap" aria-hidden="true"></div>
<ol class="tl-axis" aria-label="2026年11月13日の時系列">
<li class="tl-tick" style="left:0%" aria-hidden="true"><span>8時</span></li>
<li class="tl-tick" style="left:25%" aria-hidden="true"><span>10時</span></li>
<li class="tl-tick" style="left:50%" aria-hidden="true"><span>12時</span></li>
<li class="tl-tick" style="left:75%" aria-hidden="true"><span>14時</span></li>
<li class="tl-tick" style="left:100%" aria-hidden="true"><span>16時</span></li>
<li class="tl-ev key above" style="left:12.29%"><div><b>8時59分</b><span>不正アクセスを検知</span></div></li>
<li class="tl-ev above-left" style="left:80.63%"><div><b>14時27分頃</b><span>サーバーの停止を開始</span></div></li>
<li class="tl-ev below" style="left:92.29%"><div><b>15時23分頃</b><span>対応を完了</span></div></li>
</ol>
</div>
<figcaption class="note">検知から対応の完了までは約 6 時間 24 分です(8時59分と15時23分の差を計算した値)。プレイドは検知後に、盗まれた認証情報の無効化などを行ったと書いています。</figcaption>
</figure>

<p class="note">出典: <a href="https://plaid.co.jp/news/20261116/">11月16日の発表</a><span class="tag full">本文</span> このページは11月20日に訂正が入っており、引用は訂正後の文面です。</p>

## 何が漏れたか

プレイドは、導入企業から預かっていた情報を 4 種類に分け、種類ごとに対象の社数を公表しました。対象が最も多いのは、KARTE と他のサービスをつなぐための認証情報です。

<div class="bar-list">
<div><div class="bar-head"><span>外部サービスとの連携に使用する認証情報の一部</span><span class="bar-n">754社</span></div><div class="bar-track"><div class="bar-fill key" style="width:100%"></div></div><div class="bar-note">KARTE と他サービス(メール配信サービスなど)を接続するために用いる鍵やパスワードにあたる情報</div></div>
<div><div class="bar-head"><span>KARTE に連携したデータの一部</span><span class="bar-n">570社</span></div><div class="bar-track"><div class="bar-fill" style="width:75.6%"></div></div><div class="bar-note">企業が自社で保有するデータ(会員情報など)を、KARTE で活用するために連携していたもの</div></div>
<div><div class="bar-head"><span>エンドユーザーの解析データの一部</span><span class="bar-n">487社</span></div><div class="bar-track"><div class="bar-fill" style="width:64.6%"></div></div><div class="bar-note">サイト閲覧やボタンクリックなどの行動の記録と、行動をもとに作られたデータ(会員のランクなど)</div></div>
<div><div class="bar-head"><span>エンドユーザーのキャッシュデータの一部</span><span class="bar-n">409社(推定される最大値)</span></div><div class="bar-track"><div class="bar-fill" style="width:54.2%"></div></div><div class="bar-note">処理を速くするために KARTE が一時的に生成して保持するデータ。漏えいした分としていない分を判別できないため、該当の時間帯に保存されていた可能性があるもの全部を対象にしています</div></div>
</div>

<p class="note">棒の長さは 754社を 100% とした比です。社数は種類ごとの値で、種類どうしの重なりや合計は発表にありません。出典: <a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span></p>

### プレイド自身が持っていた個人情報

<div class="stat-pair">
<div class="stat"><div class="stat-v">79,249件</div><div class="stat-l">KARTE を利用するために登録されていたメールアドレス</div></div>
<div class="stat"><div class="stat-v">45,816件</div><div class="stat-l">営業やサポートの活動で連絡先をもらっていた人の情報(氏名、メールアドレスなど)</div></div>
</div>

<p class="note">出典: <a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span></p>

### 導入企業が公表した件数の例

導入企業の顧客に関する件数は、各社が個別に公表しています。下の表は報道に載っていた値で、各社の発表そのものは開いていません。

<div class="table-wrap wide">
<table>
<thead><tr><th>企業</th><th style="text-align:right">件数</th><th>報道の書き方</th><th>報道</th></tr></thead>
<tbody>
<tr><td>JINS</td><td style="text-align:right;white-space:nowrap">最大約1,829万件</td><td>漏えいの可能性がある</td><td><a href="https://www.watch.impress.co.jp/docs/news/2157620.html">Impress Watch</a></td></tr>
<tr><td>しまむら</td><td style="text-align:right;white-space:nowrap">約700万件</td><td>会員情報の漏えいが確認されている</td><td><a href="https://www.watch.impress.co.jp/docs/news/2157620.html">Impress Watch</a></td></tr>
<tr><td>三菱UFJ銀行</td><td style="text-align:right;white-space:nowrap">650万件</td><td>性別・年齢・居住地域の漏えいを確認</td><td><a href="https://www.watch.impress.co.jp/docs/news/2157620.html">Impress Watch</a></td></tr>
<tr><td>RIZAP</td><td style="text-align:right;white-space:nowrap">最大約432万件</td><td>会員ID、性別、年代、都道府県など</td><td><a href="https://internet.watch.impress.co.jp/docs/news/2157316.html">INTERNET Watch</a></td></tr>
</tbody>
</table>
</div>

<p class="note"><span class="tag part" style="margin-left:0">報道経由</span> 2 本とも2026年11月18日の記事で、その後の訂正や追加は反映していません。piyolog は、影響を公表した組織を 205 と数えています。この数は筆者の piyokango 氏による集計で、プレイドが公表した総数ではありません。</p>

## 被害の範囲に関わる 2 つの事実

発表から読み取れる範囲で、被害の広がりに関わる事実は 2 つあります。認証情報の保管方法や権限の分け方がどうだったかは、発表に書かれていません。

- **脆弱性で盗まれたものが、データベースに接続するための認証情報だった。** プレイドの FAQ は原因を「システムやデータベースの接続用認証情報を窃取し、データを外部に読み出したこと」と説明しています。脆弱性の悪用で、データベースに接続するための情報が取られています。<span class="note"><a href="https://plaid.co.jp/notice/202611-faq/">FAQ</a><span class="tag full">本文</span> <a href="https://plaid.co.jp/news/20261116/">11月16日の発表</a><span class="tag full">本文</span></span>
- **契約が終わった企業のデータが削除されずに残っていた。** プレイドは「本来利用規約に則り適切に削除されるべき情報が、人的オペレーションおよび管理の不備により保管されておりました」と書いています。このため、現在は KARTE を使っていない企業の情報も漏えいの対象に含まれました。該当する社数は公表されていません。<span class="note"><a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span> <a href="https://www.techno-edge.net/article/2026/11/20/5781.html">テクノエッジ(プレイドの回答)</a><span class="tag full">本文</span></span>

## 12月10日時点の状況

- KARTE は11月13日から全サービスを止めています。プレイドは段階的な再開の目標を2027年1月中旬としています。<span class="note"><a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span></span>
- 再発防止策はまだ出ていません。プレイドは「調査の結果を踏まえて策定してまいります」と書いています。侵入の経路をふさぐ対策に加えて、構造部分を含むシステムの改善が必要だと判断した、とも書いています。<span class="note"><a href="https://plaid.co.jp/news/20261120/">11月20日の調査結果</a><span class="tag full">本文</span></span>
- プレイドが行った影響範囲の調査は、第三者機関が検証する予定です。<span class="note"><a href="https://plaid.co.jp/notice/202611-faq/">FAQ</a><span class="tag full">本文</span></span>
- 11月20日より後に出た公式の更新は、KARTE の稼働状況ページの12月2日の 1 件だけでした。内容は該当企業への個別連絡を進めているという報告で、脆弱性や手口の新しい情報はありません。<span class="note"><a href="https://status.karte.io/incidents/rs1gsmckc197">KARTE Status</a><span class="tag full">本文</span> <a href="https://plaid.co.jp/notice/">対応状況のページ</a><span class="tag full">本文</span></span>

脆弱性の種類が今後公表されるとすれば、再発防止策の発表か、第三者機関の検証結果の発表が候補です。これは推測で、プレイドが公表を予告しているわけではありません。

## 原典の一覧

<div class="table-wrap wide">
<table>
<thead><tr><th>論点</th><th>原典</th><th>使った主張</th><th>確認した範囲</th></tr></thead>
<tbody>
<tr><td>発生の第一報</td><td><a href="https://plaid.co.jp/news/20261113/">プレイド 11月13日「当社サービスへの不正アクセスに関するご報告」</a></td><td>検知して全サービスを停止した</td><td>本文</td></tr>
<tr><td>攻撃の流れ、時刻</td><td><a href="https://plaid.co.jp/news/20261116/">プレイド 11月16日「不正アクセスによる個人情報を含む可能性のある情報等の漏えいに関するお詫びとお知らせ」</a></td><td>サーバーの脆弱性、認証情報の窃取、データベース等からの読み出し、アカウント乗っ取りと管理画面、8時59分・14時27分頃・15時23分頃</td><td>本文(11月20日の訂正後)</td></tr>
<tr><td>脆弱性の場所、漏えいの 4 分類、契約終了後のデータ、再開目標</td><td><a href="https://plaid.co.jp/news/20261120/">プレイド 11月20日「「KARTE」への不正アクセスに関する当社調査結果と、サービス再開の見通し等のお知らせ」</a></td><td>公開経路の内部処理の脆弱性、570・487・409・754社、79,249件・45,816件、2027年1月中旬</td><td>本文</td></tr>
<tr><td>公表されていない点の裏付け、第三者検証</td><td><a href="https://plaid.co.jp/notice/202611-faq/">プレイド FAQ(KARTE が導入されているサービスの利用者向け)</a></td><td>外部からの不正アクセス、詳細は調査中、第三者機関による検証</td><td>本文</td></tr>
<tr><td>続報の有無</td><td><a href="https://plaid.co.jp/notice/">プレイド 対応状況のページ</a>、<a href="https://status.karte.io/incidents/rs1gsmckc197">KARTE Status</a></td><td>11月20日より後の更新は12月2日の 1 件</td><td>本文</td></tr>
<tr><td>報道に独自の技術情報がないこと、影響組織の数</td><td><a href="https://piyolog.hatenadiary.jp/entry/2026/11/18/010752">piyolog</a></td><td>脆弱性の種別は示されていないという脚注、205 組織</td><td>前半 約4万字のみ本文</td></tr>
<tr><td>同上</td><td><a href="https://scan.netsecurity.ne.jp/article/2026/11/26/56908.html">ScanNetSecurity(11月26日)</a></td><td>プレイドの発表と同じ範囲の記述であること</td><td>本文</td></tr>
<tr><td>導入企業の件数、KARTE の仕組み</td><td><a href="https://www.watch.impress.co.jp/docs/news/2157620.html">Impress Watch(11月18日)</a>、<a href="https://internet.watch.impress.co.jp/docs/news/2157316.html">INTERNET Watch(11月18日)</a></td><td>JINS・しまむら・三菱UFJ銀行・RIZAP の件数</td><td>本文(各社の発表は未確認)</td></tr>
<tr><td>契約終了後のデータ</td><td><a href="https://www.techno-edge.net/article/2026/11/20/5781.html">テクノエッジ(11月20日)</a></td><td>解約済み企業の社数は公表しないというプレイドの回答</td><td>本文</td></tr>
</tbody>
</table>
</div>

### 確かめられずに外した主張

- 流出した利用者情報が合計 2 億件を超えるおそれがあるという新聞報道。検索結果の抜粋で見ただけで、記事の本文を開いていません。
- 三井住友銀行の最大約 1,400 万件。検索結果の抜粋で見ただけです。
- プレイドが業績の見通しを赤字に下方修正したという話。一次資料の適時開示を見ていません。
- 契約終了後の個人情報を 90 日以内に削除するという利用規約の条文。テクノエッジの記事に書かれていますが、規約の原文を開いていません。
- piyolog の後半部分にある記述(更新履歴や個別企業の件数)。取得できたのが前半だけでした。
- 脆弱性の種類についての推測。根拠になる資料がないため、候補も挙げていません。

<p class="note">このページは公開されている資料だけをもとに作りました。図は発表の記述を配置したもので、プレイドのシステム構成を示すものではありません。</p>
