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

Run **Publish SDKs** manually on `main`. The default `check` builds and verifies the packages without publishing. For a release, bump each selected package to an unpublished version, review the commit and choose `npm`, `pypi` or `both`. Check the package names, versions and SHA-256 digests in the build summary before approving the `release` environment. The npm job sets the latest tag, including for preview builds.

Each registry trusts the GitHub Actions workflow `publish.yml` in the `release` environment. Only publishing jobs request OIDC credentials. If one registry succeeds and the other fails, rerun only the failed job.
