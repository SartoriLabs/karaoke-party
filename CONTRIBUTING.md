# Contributing

Thanks for wanting to help with Karaoke Party!

## License of contributions

This project is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE).

**By opening a pull request, you agree that:**

1. Your contribution is your own original work (or you have the right to submit it).
2. You grant Junior Sartori / SartoriLabs a perpetual, worldwide, non-exclusive, royalty-free, irrevocable license to use, copy, modify, sublicense and distribute your contribution, **including for commercial purposes**, under any license terms, as part of this project or otherwise.
3. Everyone else receives your contribution under the PolyForm Noncommercial License 1.0.0, like the rest of the project.

If you don't agree, please don't open a pull request.

## How to contribute

1. Open an issue describing the bug or idea before large changes.
2. Fork, create a branch, and keep the PR focused.
3. Run `pnpm typecheck`, `pnpm lint` and `pnpm test` before pushing.
4. Database changes go in a new file under `supabase/migrations/` (never edit a migration that is already on `main`). Every table needs RLS policies and explicit grants.
5. Never commit secrets. Use `.env.local` (gitignored); `.env.example` lists the variable names.
