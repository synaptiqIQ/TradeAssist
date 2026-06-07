# AGENTS.md

Guidance for AI agents working in the TradeAssist repository.

## Project status

TradeAssist is a **greenfield repository**. As of the initial commit, it contains only `README.md` with the project name. There is no application source code, dependency manifests, tests, lint configuration, or service definitions yet.

## Tech stack

Not chosen yet. No `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `docker-compose.yml`, or similar files exist.

## Development commands

None defined yet. When application code is added, document install, lint, test, build, and run commands here and in `README.md`.

## Services

No services are defined. Nothing can be started for end-to-end testing until the project is scaffolded.

## Environment variables

None documented. Add a `.env.example` when secrets or configuration are introduced.

## Cursor Cloud specific instructions

- **VM tooling available**: Node.js (via nvm), npm, pnpm, yarn, Python 3.12, pip, and git are present on the Cloud Agent VM. Docker is not installed by default.
- **Update script**: No dependency installation is required on startup until manifests (e.g. `package.json`, `requirements.txt`) are added to the repo. The VM update script is a no-op (`true`).
- **Lint / test / build / run**: Not applicable until code and tooling are added. Do not assume a stack; read new manifests and README sections when they appear.
- **End-to-end demo**: Requires a runnable application. Until then, verify setup by confirming git works and any new documented dev commands succeed.
