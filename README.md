# basileus site

static site for [basileus](https://github.com/undefinedcode0/basileus), built with [simple](https://github.com/Tnixc/simple). hosted on cloudflare pages at https://basileus.pages.dev.

## build

```
npm install
npm run dev       # local preview
npm run deploy    # builds and uploads dist/ to the basileus pages project
```

`simple` has to be installed separately, it isn't an npm package.

`src/pages/commands.html` is generated from the bot's command definitions and committed here so this repo builds on
its own. when commands change, regenerate it from the bot repo with `npm run site:commands -- <path-to-site>` and
commit the result. the bot repo's `test/site.test.ts` fails when the committed page is out of date, and
`site:commands` throws if a command has no permission info, so a new command cannot ship undocumented.

## links

internal links are extensionless (`/commands`, not `/commands.html`). pages redirects `.html` urls to the bare path,
so linking the bare path avoids a redirect. pages serves `404.html` for unknown paths on its own.

## status page

uptime kuma stays private. a systemd timer on the server reads its status page api and pushes a summary to this site.

- `functions/api/status.js`: `GET` returns the latest summary, with `stale: true` when nothing has been pushed for
  6 minutes. `PUT` stores a summary and needs `Authorization: Bearer <STATUS_TOKEN>`. the timestamp is set by the
  function, not the client.
- `scripts/push-status.mjs`: the sync script. it exits without pushing if kuma is unreachable, so the page goes stale
  instead of showing a cached green.
- the free kv tier allows 1000 writes a day. one push every 2 minutes is 720, so don't push more often than that.

setup, once:

```
npx wrangler kv namespace create STATUS   # put the id in wrangler.jsonc
openssl rand -hex 32                      # the token
npx wrangler pages secret put STATUS_TOKEN --project-name basileus
```

on the server, put `STATUS_URL=https://basileus.pages.dev/api/status` and the same token in a root-only env file and
run the script every 2 minutes from a systemd timer. `KUMA_URL` and `KUMA_SLUG` default to `http://127.0.0.1:3001` and
`basileus`. only monitors on that kuma status page are published.

## font

`src/public/fonts/geistmono.woff2` is geist mono, licensed under the sil open font license 1.1, see
`src/public/fonts/OFL.txt`.

## license

copyright (c) 2026 anagnorisis. the code and text are licensed under the
[gnu affero general public license v3.0 only](LICENSE). the font keeps its own license.

if you host a copy, rewrite the privacy page and the links first. they describe the instance at basileus.pages.dev.
if you change the code, point the footer's source link at your version.
