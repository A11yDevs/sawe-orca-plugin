# Development

An Orca panel that shows what [SAWE](https://github.com/A11yDevs/sawe) knows. The specification is `docs/specs/1.4.0/especificacao-painel.md` in SAWE, and its [AGENTS.md](https://github.com/A11yDevs/sawe/blob/main/AGENTS.md) says who decides, merges and releases.

- It only reads. Never add a capability that records, `--mode`, a network call or a read of the journal.
- `src/sawe.mjs` knows nothing of Orca. `src/worker.mjs` keeps the last reading of each context, says of which one each answer is, and runs two queries at a time at most; `src/signals.js` says when the page asks, `src/list.js` what is told of the works that a person follows, and in which order, and `src/offers.js` what a workspace without a work may be associated with. `src/flow.js` has the situations of the specification, `src/told.js` the words, `src/out.js` what may be opened or copied, `src/news.js` what changed between two readings, and `src/panel.js` the page. None has a rule of the process, and an unknown code is shown as it came. The names of stages, actions and facts are of the domain: they are translated, and decide nothing.
- `workflow.context@1` is asked for `stages` only if `reflect.describe@1` shows that input, never by the version. `workflow.plan@1` is asked only by a click, and is shown apart: it is another reading, and a prediction.
- An address is checked by `src/out.js` in the worker and again in the page, and is opened only by a click. A command that is copied only queries, and has nothing that came from an answer but the id of an operation.
- What changed is compared by the fields of the contract, with the evidence of each in the two readings, and never by a text. What was not read is neither new nor settled. The reference is the reading that the person marked, by its identity and not by its time.
- Plain JavaScript, no runtime dependency, no build. Code in English; what a person reads in the panel, in Portuguese.
- Ask after a signal, never in an interval or with the panel closed. A reading is kept by the context in which it was asked, and never on disk. Of `agent:read`, only the workspace and the state.
- What comes from an answer goes in with `textContent`.
- Public repository: no path, account, token or journal content.

```sh
npm test    # without SAWE_REPO and SAWE_PYTHON, the contract tests are skipped, and that proves nothing
node test/browser.mjs    # the page, with a playwright that you have
python3 -m unittest discover -s test    # the scripts of the maintainer, with an Orca that is not there
python3 tools/measure.py    # what the maintainer runs in a real Orca
python3 tools/accept.py    # the acceptance, step by step: it reads docs/aceite.md
python3 tools/isolated.py    # the acceptance of a candidate beside the SAWE in use, which it only reads
```

Every reason, kind of event, name of the domain of software and code of a plan that SAWE declares has a phrase in `src/told.js`: `test/declared.py` takes them from the commit of the CI, and the contract test compares.

`test/answers` is written by `tools/record_answers.py`, over the simulators of SAWE, and never by hand. `calls.json` is how many times GitHub is asked by one reading: `test/signals.test.mjs` uses it to measure an hour, which may not go over 500. The commit of SAWE is in the CI and in `tools/measure.py`: when one changes, change both and record again.
