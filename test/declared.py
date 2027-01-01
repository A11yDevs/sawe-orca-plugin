"""What SAWE declares, from its own code, as JSON: declared.py REPOSITORY, run by a Python that has SAWE installed.

`reasons` is every `why` that it may tell by name. `events` is every kind that its journal records: the third argument of each `_event`. A
form that this does not know stops it, so that a kind is never left out without anybody knowing."""
import ast
import json
import sys
from pathlib import Path

from sawe import context, journal
from sawe_orca.reasons import REASONS


def texts(node):
    return {one.value for one in ast.walk(node) if isinstance(one, ast.Constant) and isinstance(one.value, str)}


def kinds(tree):
    found = set()
    for function in (one for one in ast.walk(tree) if isinstance(one, ast.FunctionDef)):
        for call in (one for one in ast.walk(function) if isinstance(one, ast.Call) and getattr(one.func, "attr", None) == "_event"):
            kind = call.args[2]
            if isinstance(kind, ast.Constant):
                found.add(kind.value)
            elif isinstance(kind, ast.Name) and kind.id == "state":  # checked against STATES before it is recorded
                found |= set(journal.STATES)
            elif isinstance(kind, ast.Name) and isinstance(getattr(journal, kind.id, None), str):
                found.add(getattr(journal, kind.id))
            elif isinstance(kind, ast.Name) and (given := [one.value for one in ast.walk(function) if isinstance(one, ast.Assign)
                                                           and any(getattr(name, "id", None) == kind.id for name in one.targets)]):
                for one in given:
                    while isinstance(one, ast.IfExp):
                        found |= texts(one.body)
                        one = one.orelse
                    found |= texts(one)
            else:
                sys.exit(f"journal.py, line {call.lineno}: the kind of this event is not known")
    return found


source = (Path(sys.argv[1]) / "src/sawe/journal.py").read_text(encoding="utf-8")
print(json.dumps({"reasons": sorted(context.REASONS | REASONS), "events": sorted(kinds(ast.parse(source))),
                  "states": {"going": list(journal.ACTIVE), "ended": list(journal.TERMINAL)}}))
