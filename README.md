# knpw.rs

With Ken Powers comes Ken Responsibility.

This is the source code for my [personal website][web]. Built with [Astro]
and deployed to [Cloudflare].

## Development

[mise] installs Node (version in `.node-version`) and pnpm (version in
`package.json`'s `packageManager`).

```sh
mise install
pnpm install
pnpm dev    # local dev server
pnpm build  # builds the resume PDF, then the site, into dist/
pnpm format # formats with oxfmt (pnpm format:check only reports)
pnpm lint   # lints with oxlint
```

Pushing to `main` deploys: Cloudflare Workers Builds runs `pnpm build`, then
`pnpm wrangler deploy` (configured in `wrangler.jsonc`).

## Resume

The resume content lives in `resume/resume.toml`. The about page and the PDF
both read it, so edit it there. The PDF's layout is in `resume/template.typ`.

- `pnpm resume` builds `public/resume.pdf`, the copy published on the site.
  `pnpm dev` and `pnpm build` run it first. It never includes a phone number.
- `pnpm resume:phone` builds `resume/private/resume.pdf`, a copy with a phone
  number for handing out directly. That directory is gitignored and never
  deployed.

The phone number is not in the repository. `resume:phone` reads it from the
`RESUME_PHONE` environment variable and stops with an error if it is not set.
To set it, create `mise.local.toml` (gitignored) in the repo root:

```toml
[env]
RESUME_PHONE = "(555) 555-5555"
```

Run `mise trust mise.local.toml` once if mise asks.

`scripts/build-resume.mjs` uses `typst` from `PATH` if it is the pinned
version, and otherwise downloads that release. Fonts come from the
`@expo-google-fonts` packages.

## License

**CC0**

[Astro]: https://astro.build/ 'The web framework for content-driven websites'
[mise]: https://mise.jdx.dev/ 'mise-en-place'
[Cloudflare]: https://www.cloudflare.com/ 'Connect, protect, and build everywhere | Cloudflare'
[web]: https://knpw.rs 'knpwrs'
