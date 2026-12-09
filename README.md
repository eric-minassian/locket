# Locket

A notebook whose notes and photos only their author can read, at https://locket.ericminassian.com. It
shows [the platform](https://github.com/eric-minassian/platform)'s end-to-end encryption (`e2ee: true`):

- Titles, text and photo names are `Sealed` fields (`src/domain.ts`). The browser seals them with the
  user's key before they're sent and opens them after they're loaded (`web/src/notebook.ts`); the server
  and its database only ever hold ciphertext.
- Photos are sealed in the browser and uploaded sealed, straight to the bucket.
- The key comes from the platform's vault, under the user's passkey and a recovery key only they see, and
  stays on their device. Neither this app's server, the platform's operators nor anyone with access to
  the AWS account can open it.
- Each note's "Stored on the server" tab shows exactly what the server holds for it.

```sh
pnpm install
pnpm dev        # http://locket.localhost:3000 (AWS Emulator; `plat dev` runs a stand-in vault)
pnpm test
pnpm test:e2e   # browser tests (Playwright); run `pnpm exec playwright install chromium` once
```

Pull requests deploy previews and `main` deploys production (`.github/workflows/platform.yml`). For
everything else (the SDK, recipes, debugging) see [AGENTS.md](./AGENTS.md).
