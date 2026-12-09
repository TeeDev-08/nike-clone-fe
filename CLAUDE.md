@AGENTS.md
# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this
repository.

## Primary reference

Read [AGENTS.md](AGENTS.md) first — it contains full project context, coding conventions, UI
patterns, constraints, and the definition of done. Read
[AI_TEMPLATE_STRUCTURE.md](AI_TEMPLATE_STRUCTURE.md) before making structural changes (routing,
data flow, render manifests, aliases).

## Commands

```bash
yarn dev        # dev server (Next.js)
yarn build      # production build (next build --webpack)
yarn start      # run production server
yarn lint       # ESLint
yarn typecheck  # tsc --noEmit
yarn check      # lint + typecheck + build
yarn prettier   # format src/**/*.ts{,x}
```

Run `yarn lint` after meaningful code changes, `yarn typecheck` after TypeScript/interface/data-flow
changes, and `yarn build` after route, rendering, config, or production-sensitive changes.

## Architecture in brief

This is a Next.js App Router site (`src/app`) that renders CMS/Strapi-driven landing pages by
mapping backend blocks to frontend section components (`src/render`).

**Data flow:** route (`src/app/[locale]/(landing)/[[...slug]]/page.tsx`) → `landing-data.ts` calls
`ViewsPresenter`/`HeaderPresenter`/`FooterPresenter`/`LocalesPresenter` → `Repository` calls
`strapiHttp` → response mapped in `entity.ts` → `LandingPageClient` renders `blocks` via the render
manifest registry (`src/render/manifests/index.ts`), falling back to `UnknownBlock` when no manifest
matches.

**Module anatomy** (`src/modules/<feature>/`): `entity.ts` (DTO mapping/validation),
`...Repository.ts` (calls `strapiHttp`/`internalHttp`, maps data), `...Presenter.ts` (business
actions exposed to app/layout/page).

**HTTP layer — use by responsibility, not convenience:**
- `authHttp` (`src/core/repository/authHttp.ts`) — client-auth/CMS APIs using the user token.
- `internalHttp` (`src/core/repository/internalHttp.ts`) — calls to Next.js Route Handlers under
  `src/app/api/**/route.ts`.
- `strapiHttp` (`src/core/repository/strapiHttp.ts`) — Strapi access from repository/module data
  flow only; server-first, never call directly from client components (keep the Strapi token off
  the client).

**Render blocks:** new CMS block → `src/render/components/<device>/<BlockName>/index.tsx` +
`manifest.ts` (name/version/loader), registered in `src/render/manifests/index.ts`. Manifest key
convention: `{__component}@v{version}`.

**i18n:** locale segment in the URL (`/en`, `/vi`); all fixed UI text goes through `useAltaIntl()`
(`@shared/hook/useTranslate`) → `formatMessage('translation.key')`. Keys live under
`src/locale/viVN` (update first) and `src/locale/enUS`. Dynamic CMS content is rendered from
normalized data, not translated.

**Path aliases:** `@core/*`, `@modules`, `@modules/*`, `@render`, `@render/*`, `@shared/*`,
`@assets/*`, `@helper/*`, `@layout/*`, `@locale/*`, `@repository/*`, `@config`, `@config/*`

## Documentation upkeep

Update `AI_TEMPLATE_STRUCTURE.md` whenever routing, data flow, render manifests, aliases, or other
architecture-level behavior changes — see its "Documentation Update Rules" section.
