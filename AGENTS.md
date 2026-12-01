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

## Application conventions
- Use one shared Query dataset loaded through a public server function; browser mutations use the generated client and RLS. This keeps route reads consistent.
- Keep domain calculations in pure modules and assert rules with concrete unit tests. This prevents financial regressions.
- Keep each content page as a file route and share the navigation shell. This preserves native routing.
