# basileus site

static site for [basileus](https://github.com/undefinedcode0/basileus), built with [simple](https://github.com/Tnixc/simple)
and laid out like web-v8. hosted on cloudflare pages at https://basileus.pages.dev.

## invite link

the permissions number in `src/components/Invite.component.html` is the set listed on the home page, change both
together. the bot repo's `test/site.test.ts` checks that they match.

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

## pages

- `index.html`: what it does, invite, setup, source
- `commands.html`: generated
- `privacy.html`: what is stored and for how long, for the hosted instance only. update it when a table or a
  retention period changes
- `appeals.html`: for people the bot acted on

## font

`src/public/fonts/geistmono.woff2` is geist mono, licensed under the sil open font license 1.1.
