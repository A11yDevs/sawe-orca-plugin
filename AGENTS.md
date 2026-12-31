# Development

An Orca panel that shows what [SAWE](https://github.com/A11yDevs/sawe) knows. The specification is `docs/specs/1.4.0/especificacao-painel.md` in SAWE, and its [AGENTS.md](https://github.com/A11yDevs/sawe/blob/main/AGENTS.md) says who decides, merges and releases.

- It only reads. Never add a capability that records, `--mode`, a network call or a read of the journal.
- `src/sawe.mjs` knows nothing of Orca. `src/worker.mjs` says of which context each answer is. `src/flow.js` has the situations of the specification, `src/told.js` the words, and `src/panel.js` the page. None has a rule of the process, and an unknown code is shown as it came.
- Plain JavaScript, no runtime dependency, no build. Code in English; what a person reads in the panel, in Portuguese.
- What comes from an answer goes in with `textContent`.
- `prova/` is a throwaway probe of Orca, for SAWE 1.5.0. It is another plugin, with its own permissions: the panel never imports it, and it never runs without the maintainer.
- Public repository: no path, account, token or journal content.

```sh
npm test    # without SAWE_REPO and SAWE_PYTHON, the contract tests are skipped, and that proves nothing
node test/browser.mjs    # the page, with a playwright that you have
python3 -m unittest discover -s test    # the scripts of the maintainer, with an Orca that is not there
python3 tools/measure.py    # what the maintainer runs in a real Orca
python3 tools/accept.py    # the acceptance, step by step: it reads docs/aceite.md
```

`test/answers` is written by `tools/record_answers.py`, over the simulators of SAWE, and never by hand. The commit of SAWE is in the CI and in `tools/measure.py`: when one changes, change both and record again.
