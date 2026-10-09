<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use shared storefront components and one static catalog module for Phase 1 so live Cloud data can replace sample data without redesigning pages.
- Use shared Swiper-based storefront sliders and Motion reveals with reduced-motion support; this keeps desktop and touch interactions consistent.
- Product detail routes use catalog IDs and a lazy browser-only Three.js photo presentation with a static-image fallback; this preserves real product imagery without pretending to provide a 360-degree shoe model.
- Home hero effects use a lazy client-mounted React Three Fiber photo scene with an always-present image fallback and only one visible scene; this preserves the photograph and limits GPU work.
