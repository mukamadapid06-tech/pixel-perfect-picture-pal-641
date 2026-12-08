<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- UI copy is Indonesian everyday language; money, dates and "today" go through `src/lib/format.ts` (Rupiah, Indonesian dates, WIB). Why: one place keeps formats consistent.
- Tenant data is read and written from the browser Supabase client and isolated by RLS on `school_id`; never filter tenants only in app code. Why: RLS is the security boundary.
- Money-changing operations (recording/voiding payments, generating invoices) run as database functions, never as multi-step client writes. Why: they must be atomic and logged.
- Signed-in pages live under `src/routes/_authenticated/_sekolah/` and read `sekolah`/`peran` from route context; onboarding (`/mulai`) sits outside that layout. Why: the layout redirects users without a finished school setup.
- Deletes are soft (`deleted_at`) and always confirmed with `ConfirmDialog`. Why: school records must stay recoverable.
- Lists read through the Data API use `fetchAll` from `src/lib/queries.ts`. Why: responses cap at 1000 rows.
- Excel/PDF libraries are loaded with dynamic `import()` inside `src/lib/export.ts` only. Why: keeps them out of the first page load and off the server.
