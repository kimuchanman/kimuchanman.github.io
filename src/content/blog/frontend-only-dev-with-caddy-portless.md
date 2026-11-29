---
title: 'フロントエンドだけ触るならバックエンドを立てなくていい開発環境を Caddy と portless で作る'
description: 'ローカルのフロントエンドを開発環境のバックエンドにつなぐため、Caddy をリバースプロキシにして、パスごとに「ローカルの dev server」か「リモートの開発環境」かを選べるようにしました。portless で worktree ごとに HTTPS の URL を分けています。その仕組みの解説です'
pubDate: '2026-10-20'
---

仕事で開発している Web プロダクトは、複数のミニアプリ（マイクロフロントエンド）をパスで分けて 1 つのドメインから配信しています。
パスごとの割り当ては `/app-a` がアプリ A、`/app-b` がアプリ B、`/api` が API ゲートウェイです。

以前は、フロントエンドを 1 行直して画面で確かめるだけでも、ローカルにバックエンドのコンテナ一式を立てる必要がありました。
今はローカルで動かすものを、触っているミニアプリの dev server と Caddy の 2 つだけに絞っています。
それ以外のパスは API も含めてチーム共有の開発環境（以下 `dev.example.com`）へ転送し、さらに portless で worktree ごとに HTTPS の URL を分けました。

```mermaid
flowchart TB
  B["ブラウザ<br/>https://myapp.wt1.localhost"] --> P["portless<br/>(443番、SNI で接続先を選ぶ)"]
  P --> C["Caddy<br/>(パスごとに転送先を選ぶ)"]
  C -- "/app-a だけ local" --> P2["portless"]
  P2 --> D["ローカルの dev server<br/>app-a.myapp.wt1.localhost"]
  C -- "それ以外は remote" --> R["開発環境<br/>dev.example.com"]
```

図は、ブラウザから見える URL は `https://myapp.wt1.localhost` の 1 つだけで、その裏で Caddy がパスごとにローカルとリモートを選んでいる様子を示しています。
`wt1` は git worktree の名前です。

## この構成にした理由

### 開発環境への転送と worktree の並行起動

バックエンドは `dev.example.com` で常に動いています。
フロントエンドだけを触るなら、ローカルのフロントエンドから開発環境の API につなげば、バックエンドをローカルに立てる必要はありません。

同じ考え方はフロントエンドにも当てはまります。
触っていないミニアプリも開発環境で動いているので、ほかのミニアプリへの遷移は開発環境のものを表示すれば足ります。
ローカルで立てるのは開発中のミニアプリ 1 つだけです。

最近は AI エージェントに git worktree ごとに別のタスクを任せ、複数のタスクを並行して進めることが増えました。
動作確認のために、worktree ごとに開発環境を起動しておきたくなります。
ところが、バックエンドをローカルに立てる構成では worktree の数だけコンテナ一式が要るため、同時起動は現実的ではありませんでした。

| | 従来の構成（ローカル全立て） | 今の構成（Caddy + portless） |
| --- | --- | --- |
| worktree ごとに起動するもの | バックエンドのコンテナ一式 | 開発中のミニアプリの dev server と Caddy の 2 つ |
| メモリとポート | メモリを多く使い、DB や API のポート番号が worktree 間でぶつかります | ポート番号は portless が自動で割り当てるためぶつかりません |
| 複数 worktree の扱い | 同時起動は現実的ではありません | `https://myapp.wt1.localhost` や `https://myapp.wt2.localhost` のように URL が分かれ、起動したままにできます |

今の構成なら各 worktree の環境を起動したままにしておけるため、エージェントの作業が終わった worktree の URL をそのまま開いて確認できます。

### API の向き先を環境変数で変えるだけでは足りない理由

フロントエンドの設定で、API の URL を `https://dev.example.com/api` に向ける方法もあります。
しかし、この方法ではページのオリジンと API のオリジンが別になり、本番と違う動きへの開発用設定がそれぞれ要ります。

Caddy を前に置くと、ブラウザから見たオリジンは `https://myapp.wt1.localhost` の 1 つに揃います。

| | 環境変数で API の URL を変える | Caddy を前に置く |
| --- | --- | --- |
| ページと API のオリジン | ページは `localhost:3000`、API は `dev.example.com` で別です | ページも API も `https://myapp.wt1.localhost` で同じです |
| CORS の許可 | 開発用の設定が要ります | 本番と同じく発生しません |
| Cookie の送信 | 開発用の設定が要ります | そのまま送られます |
| ログイン後のリダイレクト先 | 開発用の設定が要ります | Caddy がローカルの URL に書き換えます |

さらに、アプリ間のリンクも `/app-b` のような相対パスのまま動きます。

## portless による worktree ごとの URL 分離

[portless](https://portless.sh) は、ローカルの dev server に `https://<名前>.localhost` という URL を付けるツールです。
443 番ポートで HTTPS のプロキシを起動し、リクエストのホスト名（TLS の SNI）を見てどのプロセスに渡すかを決めます。
各プロセスのポート番号は、portless がランダムに割り当てます。

ローカル用の CA 証明書も portless が作ってシステムに登録するため、ブラウザの警告なしに HTTPS で開けます。

### dev server の起動と分離

dev server は次のように起動しています。

```bash
portless app-a.myapp.$(basename $(git rev-parse --show-toplevel)) pnpm dev
```

worktree の名前をホスト名に入れているのは、複数の worktree で同時に開発するためです。
ポート番号を固定していると、2 つ目の worktree で dev server を起動したときにポートが衝突します。

portless を使えばホスト名が worktree ごとに変わり、ポートは自動で割り当てられるので衝突しません。
ドメインが別になるため、worktree 間で Cookie や localStorage も混ざりません。

### Caddy 自身の起動と 2 回通る経路

Caddy 自体も portless でくるんで起動しています。

```bash
portless myapp.wt1 caddy run --config Caddyfile --envfile .env
```

この形で起動すると、Caddy にも `https://myapp.wt1.localhost` という入り口が付きます。
Caddy が待ち受けるポートも portless が割り当てるので、worktree ごとに Caddy を起動してもぶつかりません。

そのため、`local` を選んだパスのリクエストは portless を 2 回通ります。

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant P as portless (443)
  participant C as Caddy
  participant D as dev server
  B->>P: myapp.wt1.localhost<br/>/app-a
  P->>C: SNI が myapp.wt1
  C->>P: app-a.myapp.wt1<br/>.localhost へ転送
  P->>D: SNI が app-a.myapp.wt1
```

図は、Caddy がローカルの dev server をポート番号ではなくホスト名で指定している流れを示しています。
Caddyfile に dev server のポート番号を書かずに済むのは、この経路のおかげです。

## .env と Caddyfile での転送先の切り替え

### .env の書式と 4 つの mode

`.env` には、パスごとの転送先を 1 行ずつ書きます。

```env
CADDY_PROXY_API=remote_auth dev.example.com
CADDY_PROXY_APP_A=local app-a
```

この 2 行で「アプリ A だけローカル、API は開発環境」になります。
書かなかったパスは `remote dev.example.com` に向きます。
QA 環境の API に向けたいときは、`CADDY_PROXY_API=remote_auth qa.example.com` に変えるだけです。

書式は `CADDY_PROXY_<対象>=<mode> <target>` で、mode は 4 つあります。

- `local`: ローカルの dev server へ転送します。target は portless のアプリ名で、`<アプリ名>.myapp.<worktree>.localhost` に展開します
- `local_host`: `local` と同じですが、target にホスト名をそのまま書きます
- `remote`: リモートの環境へ HTTPS で転送します
- `remote_auth`: `remote` に加えて、認証トークンを `Authorization` ヘッダーに付けます。API のパスで使います

### Caddyfile の振り分け

Caddyfile では、mode ごとにスニペットを定義し、`.env` の値でどれを読み込むかを選んでいます。

```caddy
:{$PORT} {
  handle /api/* {
    import {$CADDY_PROXY_API:remote_auth dev.example.com}
  }
  handle /app-a* {
    import {$CADDY_PROXY_APP_A:remote dev.example.com}
  }
  handle {
    import {$CADDY_PROXY_MAIN:remote dev.example.com}
  }
}
```

`import` の引数に環境変数をそのまま渡す作りです。
たとえば、`CADDY_PROXY_APP_A=local app-a` なら `import local app-a` と同じになり、`local` スニペットの `{args[0]}` に `app-a` が入ります。
環境変数が無いときは、`:` の後ろの既定値が使われます。

### local: Host と Origin の書き換え

```caddy
(local) {
  reverse_proxy https://{args[0]}.myapp.{$WORKTREE_NAME}.localhost {
    header_up Host {upstream_hostport}
    header_up Origin https://{upstream_hostport}
    transport http {
      tls
      tls_insecure_skip_verify
    }
  }
}
```

ブラウザが送る `Origin` は `https://myapp.wt1.localhost` です。
Next.js の dev server は、HMR の WebSocket 接続で自分のアドレス以外の `Origin` を拒否します。

そこで Caddy が `Host` と `Origin` を転送先のホスト名に書き換え、dev server からは自分宛ての接続に見えるようにしています。
あわせて `next.config.ts` の `allowedDevOrigins` にも portless のドメインを足しています。

`tls_insecure_skip_verify` を付けているのは、転送先の証明書が portless のローカル CA で署名されているからです。
Caddy は Docker の中で動かすこともあり、その場合はホストに登録した CA をコンテナから参照できないので、証明書の検証を外しているのだと思います。

### remote: SNI とリダイレクト先の調整

```caddy
(remote) {
  reverse_proxy https://{args[0]} {
    header_up Host {upstream_hostport}
    header_down Location "https://{args[0]}" "{$PORTLESS_URL}"
    transport http {
      tls_server_name {args[0]}
    }
  }
}
```

`tls_server_name` と `Host` を書き換えることで、開発環境のサーバーは `dev.example.com` 宛てのリクエストとして受け取ります。

また、ログイン後などに開発環境が返すリダイレクト先は `https://dev.example.com/...` です。
そのままではブラウザが開発環境のドメインへ移ってしまい、ローカルのフロントエンドに戻ってきません。

そこで `header_down Location` でリダイレクト先を `https://myapp.wt1.localhost/...` に書き換えます。
クエリ文字列の中に URL エンコードされたリダイレクト先が入る場合に備えて、エンコード済みの文字列も同じように書き換えています。

### remote_auth: API へのトークン付与

`remote_auth` は `remote` に次の 1 行を足したものです。

```caddy
header_up Authorization "Bearer {$GATEWAY_JWT}"
```

開発環境の API ゲートウェイは、認証済みのリクエストしか受け付けません。
そこでローカルで一度ログインして取ったアクセストークンを、Caddy が `/api/*` へのリクエストにだけ付けています。
トークンの取得と更新の流れは以下の通りです：

- `make login` で、ネイティブアプリ用のログイン（Authorization Code Flow + PKCE）を通してトークンを取り、ホームディレクトリのファイルに保存します
- `make caddy-up` が起動時にトークンを更新し、環境変数 `GATEWAY_JWT` として Caddy に渡します
- アクセストークンは 2 時間で失効するため、常駐スクリプトが失効の 5 分前に Caddy を再起動して新しいトークンを渡し直します

トークンを付けるのは API のパスだけです。
フロントエンドのアセットを返すパスには付けません。

## 起動と切り替えの手順

開発者がやることは 3 つです。

1. `.env` で触るアプリだけを `local` にします
2. そのアプリの dev server を `pnpm --filter <アプリ> portless-dev` で起動します
3. `make caddy-up` で Caddy を起動し、`https://myapp.<worktree>.localhost/app-a` を開きます

`make caddy-up` は、手元に `caddy` コマンドがあればそのまま使い、無ければ Docker で起動します。
接続先の変更は Claude Code の skill にしてあり、「アプリ A をローカル、API は QA 環境」と伝えると `.env` の書き換えから再起動までを実行します。
