# Changelog

Notable changes to opencode-model-switcher. Versions use CalVer (YYYY.MM.MICRO).

## 2026.12.0

- Serialize group cycle and switch operations per session so concurrent
  commands advance once each instead of collapsing onto one model.
- Add a Tear model test for concurrent cycles.
- Verified against OpenCode 2.5.1.

## 2026.10.1

- Verified against OpenCode 2.1.4. No behavior change.

## 2026.10.0

- Use `Plugin.define` from the host `@opencode/plugin` module.
- Test against OpenCode 2.1.3.

## 2026.9.0

- Adopted CalVer. Supersedes the 0.5.2 release.

