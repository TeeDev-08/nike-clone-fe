# AGENTS.md

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

## Project Overview

This repository is the frontend landing page for **Vam Sat Dam Sen**.

The main app is a Next.js App Router website that renders CMS/Strapi-driven landing pages by mapping
backend blocks to frontend section components. Treat this repo as a production FE codebase for a
restaurant/event venue landing page, not as a generic template, even though some names still
reference the original template.

For deeper architecture details, read `AI_TEMPLATE_STRUCTURE.md` before making structural changes.

## Repo Layout

- `src/app`: Next.js App Router routes, layouts, metadata, global error UI, and API route handlers.
- `src/render`: CMS block rendering system, manifest registry, desktop/mobile renderers, and landing
  section components.
- `src/layout`: shared page shell such as desktop/mobile header and footer.
- `src/modules`: business/data modules using the local Repository -> Presenter -> Entity/Mapper
  pattern.
- `src/shared`: shared types, helpers, hooks, libs, and reusable UI components.
- `src/styles`: global SCSS entrypoints, variables, layout styles, component styles, and animations.
- `src/assets`: local fonts, images, icons, and asset exports.
- `public`: static public assets, manifest, and generated PWA/service worker files.

## Setup And Run Commands

- Install dependencies with `yarn install`.
- Run the local dev server with `yarn dev`.
- Build production output with `yarn build`.
- Run the production server with `yarn start`.

If CSS does not update during `yarn dev` after a local production build, check for an old browser
service worker. Unregister the service worker and clear site data in DevTools before debugging SCSS
changes.

## Build, Lint, Typecheck, Test

- Run `yarn lint` after meaningful code changes.
- Run `yarn typecheck` after TypeScript/interface/data-flow changes.
- Run `yarn build` after route, rendering, config, or production-sensitive changes.
- Run `yarn check` when a change is large enough to require the full quality gate.

If a verification command cannot be run, state that clearly in the final response with the reason.

## Tech Stack And Important Libraries

- Next.js 16 App Router.
- React 19.
- TypeScript.
- SCSS for project/component styling.
- Ant Design for common UI controls and interactions.
- Redux Toolkit and React Redux for app state.
- React Intl and locale-based routing for i18n.
- `next-pwa` and Workbox for PWA/service worker behavior.
- Tailwind is imported globally, but do not use Tailwind as the default styling approach for new
  components unless the surrounding code already does.

## Coding Conventions

- Use import aliases from `tsconfig.json`:
  - `@repository/*` -> `src/core/repository/*`
  - `@config` -> `src/config`
  - `@config/*` -> `src/config/*`
  - `@core/*` -> `src/core/*`
  - `@locale/*` -> `src/locale/*`
  - `@modules` -> `src/modules`
  - `@modules/*` -> `src/modules/*`
  - `@layout/*` -> `src/layout/*`
  - `@assets/*` -> `src/assets/*`
  - `@helper/*` -> `src/shared/helper/*`
  - `@shared/*` -> `src/shared/*`
  - `@render` -> `src/render`
  - `@render/*` -> `src/render/*`
- Prefer typed props/interfaces for public components and section data.
- Keep UI components clean: normalize Strapi/CMS data before rendering instead of binding raw
  backend response shape directly in JSX.
- Use mock data first when implementing a new Figma section, then make the component ready for
  mapped CMS data.
- Keep data mapping, fallback handling, and UI rendering separate when the logic becomes
  non-trivial.
- For client-side API calls, prefer `useSingleAsync` from `src/shared/hook/useAsync.tsx` so loading,
  value, error, and status handling stay consistent. Use its `execute`, `status`, `value`, and
  `error` state instead of duplicating local loading/status state unless there is a clear reason.
- Preserve existing project patterns before introducing a new abstraction.
- Do not change shared API shapes, manifest behavior, routing behavior, or data-flow contracts
  without an explicit plan.

## API Layer Rules

- Use the HTTP layer by responsibility, not by convenience:
  - AuthCookieHttp (src/core/repository/authCookieHttp.ts): server-only. Reads/writes the HttpOnly
    auth cookies (`token`, `refreshToken`), calls the real backend (CONFIG.API_BASE_URL), and handles
    refresh-on-401 with coalescing. Only called from the `/api/protected/[...path]` catch-all Route
    Handler and from `src/app/[locale]/(auth)/actions.ts` (Server Actions) — never import it in a
    Client Component.
  - InternalHttp (src/core/repository/internalHttp.ts): use for client-side calls to Next.js Route
    Handlers under src/app/api/\*\*/route.ts, including the auth catch-all
    (`/api/protected/<backend-path>`). This is the only client-safe way to reach a user-token-scoped
    backend endpoint — never call authCookieHttp or a token-protected backend URL directly from a
    Client Component.
  - StrapiHTTP (src/core/repository/strapiHttp.ts): use for Strapi API access in repository/module
    data flow (src/core/repository + src/modules), including the OTP login endpoints
    (`/auth/login/otp`, `/auth/otp/verify`) which run on Strapi and use the fixed CMS token, not a
    user token.
  - There is no `authHttp.ts` in this repo — do not reintroduce a Redux-stored-token HTTP client. All
    user-token auth goes through the HttpOnly-cookie pattern above. See
    `tee-docs/auth-cookies-decision-final.md` for the full as-built architecture.
- Every new API integration must be created under a module in src/modules/<module-name>/ and follow
  Repository -> Presenter -> Entity/Mapper.
- Every new API endpoint that needs the logged-in user's token: add a function in the feature's
  `repository.ts` pointing at `/api/protected/<backend-path>` via InternalHttp — do NOT create a new
  Route Handler. The single catch-all under `src/app/api/protected/[...path]/route.ts` already forwards
  any method/path to the real backend with the user's token attached.
- Do not call HTTP clients directly inside UI components, except client-side calls to internal route
  handlers via InternalHttp when needed.
- Strapi calls are server-first:
  - Prefer server execution (use server, Server Components, or other server-side logic) for Strapi
    data fetching.
  - If client needs Strapi-backed data, call a Route Handler proxy and keep Strapi token on server
    only.
  - Never use StrapiHTTP directly in client components.
- Strapi token safety is mandatory:
  - Do not expose fixed Strapi token in client bundle, browser storage, or client-side source paths.
  - When a special case requires client-triggered Strapi data loading, hide token behind server code
    (prefer server action; if not feasible, use Route Handler).
- Strapi v5 compatibility guidelines:
  - Treat REST responses as flattened by default: read fields from `data.<field>` and do not assume
    `data.attributes`.
  - For document detail/update/delete flows, use `documentId` as the primary identifier.
  - Handle the common REST response envelope explicitly: `data` (document or document array), `meta`
    (pagination/metadata), and optional `error`.
  - For list `GET` responses, expect `meta.pagination` with `page`, `pageSize`, `pageCount`, and
    `total`.
  - Keep compatibility handling for legacy/transition payloads that still include `attributes` in
    mapper/entity normalization.
  - Normalize and map data in `entity.ts` (or mapper layer) before rendering; do not bind raw Strapi
    responses directly in JSX.

## Component Organization

- Keep section code tidy and easy to review.
- Split meaningful section-only UI parts into a `components` folder inside that section.
- Example: `SectionName/components/Card/index.tsx`.
- Do not put a large section's entire JSX tree into one file when it has clear sub-parts such as
  header, media, list, card, form, item, or CTA.
- Do not over-split into tiny abstractions that make the code harder to follow.
- Move code to `src/shared/components` only when it is genuinely reusable across multiple sections
  or layout areas.

For a new CMS block/section, prefer this folder pattern:

```txt
SectionName/
  index.tsx
  style.scss
  manifest.ts
  components/
    SectionPart/
      index.tsx
      style.scss
```

Only include `manifest.ts` when the section is registered as a CMS-rendered block.

## UI/FE Conventions

- Match Figma closely. Implement desktop first, then adapt tablet and mobile responsively.
- If tablet is not provided, infer a reasonable tablet layout from desktop and mobile and mention
  the assumption.
- Use semantic HTML for section structure, headings, navigation, buttons, links, forms, and media.
- Use Next.js primitives for routing and images: internal project links should use `Link` from
  `next/link`, and rendered images should use `Image` from `next/image` for optimization unless
  there is a specific technical reason not to.
- Use SCSS with the existing BEM-ish class style in the repo.
- In SCSS, do not use `&` to concatenate or create class names such as `&__item` or `&-main`; write
  the full class name instead. Use `&` only for pseudo selectors or local states such as `&:hover`,
  `&:focus`, `&::after`, or `&.is-active`.
- In section/component SCSS files, nest related selectors under the component root class to keep
  styles scoped. For example, in
  `src/render/components/desktop/NewsBlock/components/NewsCard/style.scss`, place
  `.news-block-card__media`, `.news-block-card__title`, and states inside `.news-block-card { ... }`
  while still writing full class names.
- Use project CSS variables from `src/styles/body.scss` when suitable.
- For section/page containers that match the standard `129rem` width, use
  `max-width: var(--maxWithPage)` instead of hard-coding `129rem`; this variable already adjusts for
  tablet and mobile spacing in `body.scss`.
- Use `rem` consistently with the root font-size strategy already defined in `body.scss`.
- Keep responsive behavior aligned with existing breakpoints: desktop, `max-width: 1024px`, and
  `max-width: 600px`, unless a section has a clear reason to add another breakpoint.
- Use real assets from Figma or `src/assets` when implementing visual sections. Avoid placeholder UI
  for final code.
- When converting a Figma design to code, always render images through `Image` from `next/image`
  (never a raw `<img>` tag) so Next.js can optimize format/size automatically. Set `width`/`height`
  (or `fill` with a sized parent) to match the Figma frame, mark the LCP/above-the-fold image with
  `priority`, and leave below-the-fold images to lazy-load by default.
- When converting a Figma design to code, default a block/section to a Server Component (no
  `'use client'`). Only add `'use client'` to the smallest subtree that genuinely needs the browser —
  interactive state, event handlers, forms, sliders/carousels, maps, or client-only hooks
  (`useDeviceType`, `usePathname`, `useSearchParams`, redux `useSelector`/`useDispatch`, etc.). Static
  parts of the same section (headings, copy, images, decorative markup) should stay outside that
  client boundary — e.g., as sibling Server Components, or passed into the client piece via
  `children`/props — instead of slapping `'use client'` on the whole section file by default. This
  keeps the "less client JS" advantage of the App Router: a client-marked ancestor pulls its entire
  imported subtree into the client bundle, so push the boundary as low as possible.
- Icon priority: use `react-feather` first. If the needed icon does not exist in `react-feather`,
  download or create it as a local component under `src/assets/icon`, export it from
  `src/assets/icon/index.ts`, and import it from that index.
- Image assets must be downloaded into `public/assets/images`, exported from
  `src/assets/images/index.ts`, and used through exported variables such as `logoFull` or
  `languageVN`. Do not hard-code public image paths directly in components.
- Keep text, images, and interactive controls accessible. Add `alt`, labels, semantic buttons/links,
  and keyboard-friendly behavior where applicable.
- Do not hard-code fixed user-facing text in components. Only translate fixed/static UI text;
  dynamic content received from CMS/data props does not need translation keys and should be rendered
  from the normalized data. For fixed text, add or update Vietnamese translation keys under
  `src/locale/viVN`; English translations will be updated at the end of the project unless
  explicitly requested. In components, import `useAltaIntl` from `@shared/hook/useTranslate`, call
  `const { formatMessage } = useAltaIntl();`, and render fixed text via
  `formatMessage('translation.key')`.

## Ant Design First

- Prefer Ant Design components when Ant Design already provides the needed UI behavior.
- Common preferred components include `Typography` `Button`, `Select`, `Dropdown`, `Menu`, `Modal`,
  `Drawer`, `Form`, `Input`, `Checkbox`, `Radio`, `Tabs`, `Collapse`, `Carousel`, `Pagination`,
  `Breadcrumb`, `Tooltip`, `Popover`, `Spin`, `Empty`, `Result`, and `Upload`.
- Do not recreate an Ant Design component from scratch unless Ant Design cannot meet the Figma
  visual/interaction requirements, or a simple semantic custom element is clearly cleaner.
- When customizing Ant Design, wrap it with section/component classes and override styles in scoped
  SCSS.
- Avoid broad global Ant Design overrides unless the change is intentionally global.
- Preserve Ant Design accessibility and interaction behavior instead of replacing it with fragile
  custom logic.

## Constraints And Do-Not Rules

- Do not add production dependencies unless the task truly requires it.
- Do not edit outside the requested scope unless needed to make the change work safely.
- Do not hard-code CMS/i18n text directly into reusable components when the content should come from
  props, constants, translations, or CMS data.
- Do not modify generated files, build output, cache files, or service worker artifacts unless the
  task explicitly targets them.
- Do not remove existing user changes or unrelated code.
- Do not silently change data contracts, manifest names, route structure, or localization behavior.
- Do not use Tailwind as the default implementation style for new section work.

## Definition Of Done

A frontend section/task is done when:

- The implementation has a clear breakdown and stated assumptions.
- Props/interfaces are explicit and easy to review.
- Section-only subcomponents are organized inside the section's `components` folder when useful.
- Existing shared components and Ant Design components are reused where appropriate.
- The UI works on desktop, tablet, and mobile.
- The implementation follows the Figma design closely.
- Static user-facing text is handled for Vietnamese and English when applicable.
- No new obvious console errors are introduced.
- Relevant validation commands have been run or skipped with a clear reason.
- `AI_TEMPLATE_STRUCTURE.md` is updated if routing, data flow, render manifests, aliases, or other
  architecture-level behavior changes.

## Planning Rule

Use a plan before implementing complex features, significant refactors, routing/data-flow changes,
manifest system changes, or changes that affect multiple sections.

For a small Figma section, a short implementation breakdown is enough before coding. The breakdown
should cover component structure, data shape, assumptions, and validation.
