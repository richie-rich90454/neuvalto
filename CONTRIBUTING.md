# Contributing to neuvalto

Thanks for your interest. Issues and pull requests are welcome.

## Development setup

Requires Node.js 22.12+ or 24 and pnpm (pinned via `packageManager`).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Before opening a pull request

- Run the tests: `pnpm test`
- Type-check and build: `pnpm build`
- Keep changes focused. One logical change per pull request.
- Match the existing style. There is no separate lint step; the build's type check is the gate.

## Pull request process

1. Fork the repository and create a branch from `main`.
2. Make your change, with a test when it touches the model, geography or persistence logic.
3. Open a pull request using the template. Describe the change and how you verified it.
4. A maintainer reviews it. Review may take a while; that is normal.

## Reporting bugs and ideas

Use the issue templates. For a bug, include your browser, operating system, steps to reproduce, and what you expected.

## Security

Please do not open public issues for security problems. See [SECURITY.md](SECURITY.md).

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
