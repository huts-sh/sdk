# Huts SDKs

Submit Python projects, follow live output from a saved cursor, cancel jobs and download verified results. This preview uses free CPU compute on [Huts](https://huts.sh).

- [TypeScript](sdks/typescript/README.md) · `npm install huts.sh`
- [Python](sdks/python/README.md) · `python -m pip install --pre huts`
- [API reference](https://huts.sh/api/) · [OpenAPI 3.1](sdks/openapi.json)

Use the SDKs on trusted machines. Device credentials have account access. Keep them out of browser code, submitted files and command output.

## Build and verify

Use a fresh checkout with Bun 1.5.0, Node.js 24 and Python 3.13 in a virtual environment.

```sh
python -m pip install build==1.6.1 twine==7.0.0
bun install --frozen-lockfile --ignore-scripts
bun run package
```

This checks local installations of the npm tarball and Python wheel. The generated distributions are in `packages/`.

## Release

A push to `main` runs the tests, builds both SDKs and checks clean installs. After CI passes, GitHub Actions publishes each new version automatically through the `release` environment. Bump the relevant version in `sdks/typescript/package.json` or `sdks/python/pyproject.toml` when the SDK is ready for release. New npm releases use the `latest` tag, including previews.

Already published versions are skipped. If a registry lookup fails, neither upload starts. To retry a partial release, rerun the failed job or push a fix to `main`. Running **Publish SDKs** manually only checks the build and version history. Only the two upload jobs have permission to request OIDC credentials.
