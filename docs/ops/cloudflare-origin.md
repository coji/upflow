# Cloudflare を通らない要求を拒否する

Cloudflare だけが知っている合言葉 (`x-origin-secret` ヘッダー) を要求に付け、付いていない要求をアプリが拒否する仕組み。実装は `server/origin-guard.mjs`。

`Host` ヘッダーは誰でも書き換えられるので、ホスト名での判定では防げない。

## 設定

| 環境変数                  | 効果                                                                            |
| ------------------------- | ------------------------------------------------------------------------------- |
| `ORIGIN_SECRET`           | 合言葉。未設定なら何もしない。これだけなら、合言葉のない要求をログに残すだけ    |
| `ORIGIN_SECRET_ENFORCE=1` | 合言葉のない要求を 403 で拒否する。`ORIGIN_SECRET` がないとサーバーは起動しない |

合言葉が合った要求では `CF-Connecting-IP` を利用者の IP として扱う。それ以外は `Fly-Client-IP` を使う。

## 有効にする順番

順番を守る。Cloudflare がヘッダーを付ける前に拒否を有効にすると、本番の全画面が 403 になる。

1. `ORIGIN_SECRET` を Fly の secrets に入れる (この時点では記録だけ)
2. Cloudflare の Rules > Transform Rules > Modify Request Header で、すべての要求に `x-origin-secret` を **Set static** で付ける
3. `fly logs` の `[origin-guard] would reject` を見る。`upflow.team` 宛てが残っていないこと、GitHub の Webhook (`/api/github/webhook`) が `*.fly.dev` に来ていないことを確かめる
4. `ORIGIN_SECRET_ENFORCE=1` を入れる
5. `https://upflow.team/healthcheck` 以外の画面が開くことと、`*.fly.dev` が 403 になることを確かめる

## 戻し方

`fly secrets unset ORIGIN_SECRET_ENFORCE -a <app>` で記録だけの状態に戻る。`/healthcheck` は Fly の死活監視が直接叩くので、常に対象外。

合言葉を替えるときは、先に拒否を外し、Fly と Cloudflare の両方を替えてから戻す。
