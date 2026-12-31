# Development

An Orca panel that shows what [SAWE](https://github.com/A11yDevs/sawe) knows. The specification is `docs/specs/1.4.0/especificacao-painel.md` in SAWE, and its [AGENTS.md](https://github.com/A11yDevs/sawe/blob/main/AGENTS.md) says who decides, merges and releases.

- It only reads. Never add a capability that records, `--mode`, a network call or a read of the journal.
- `src/sawe.mjs` knows nothing of Orca, and `src/told.js` has no rule of the process. An unknown code is shown as it came.
- Plain JavaScript, no runtime dependency, no build. Code in English; what a person reads in the panel, in Portuguese.
- What comes from an answer goes in with `textContent`.
- Public repository: no path, account, token or journal content.

```sh
npm test    # without SAWE_REPO and SAWE_PYTHON, the contract tests are skipped, and that proves nothing
python3 tools/measure.py    # what the maintainer runs in a real Orca
```
