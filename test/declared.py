"""What SAWE declares, from its own code, as JSON: declared.py REPOSITORY, run by a Python that has SAWE installed.

`reasons` is every `why` that it may tell by name. `events` is every kind that its journal records: the third argument of each `_event`. A
form that this does not know stops it, so that a kind is never left out without anybody knowing. `names` is what the domain of software
may say of its stages and of a plan, by what each one is: from its transitions, its catalogs and the profile that is shipped, and, for
the codes of a plan, from every place where the code of SAWE makes one."""
import ast
import itertools
import json
import sys
from pathlib import Path

from sawe import context, journal, managed, planning, transitions
from sawe_dev import findings, lifecycle, observation, operations
from sawe_dev import planning as planned
from sawe_orca import acp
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


# What only answers another query, or is the code of an exception that no answer by name has (`enabled`: the answer is REQUEST_FAILED).
NOT_OF_A_PLAN = {"_refused", "_judged", "compare", "_unproven", "enabled"}
# Of a proposal, of the comparison with `propose`, and of one fact of the basis: none of them is a reason of a plan.
NOT_ITS_REASONS = {"base_changed", "plan_not_conclusive", "unknown"}


def codes(repository):
    """The first argument of `_reason`, `PlanningError` and `IRError`, and the `code` of every dict, in the modules that answer a plan."""
    def given(node, where):
        if isinstance(node, (ast.Constant, ast.IfExp)):
            return texts(node.body) | texts(node.orelse) if isinstance(node, ast.IfExp) else texts(node)
        if isinstance(node, ast.Attribute) and node.attr == "code" or isinstance(node, ast.Name) and node.id == "code":
            return set()  # of an error that is made in another place
        sys.exit(f"{where}, line {node.lineno}: the code of this reason is not known")

    found = set()
    for name in ("sawe/planning.py", "sawe/planning_basis.py", "sawe/planning_ir.py", "sawe/stateful_observation.py", "sawe_dev/planning.py"):
        nodes = [ast.parse((Path(repository) / "src" / name).read_text(encoding="utf-8"))]
        while nodes:
            one = nodes.pop()
            if isinstance(one, ast.FunctionDef) and one.name in NOT_OF_A_PLAN | {"row_of", "verify"}:  # the last two are of planning.verify@1
                continue
            if isinstance(one, ast.Call) and getattr(one.func, "id", None) in ("_reason", "PlanningError", "IRError"):
                found |= given(one.args[0], name)
            if isinstance(one, ast.Dict):
                for key, value in zip(one.keys, one.values):
                    if isinstance(key, ast.Constant) and key.value == "code":
                        found |= given(value, name)
            nodes.extend(ast.iter_child_nodes(one))
    return found - NOT_ITS_REASONS


def told():
    """What the dimensions of an operation may say, from the functions of SAWE that say it, given every kind of evidence."""
    some = ((), ("r",))
    seen = [managed.assess(ended=ended, claimed=None, effects=effects, confirmed=a, associated=b, consistent=c) for ended, effects, a, b, c in itertools.product(
        (True, False, None), ({}, {"e": True}, {"e": False}, {"e": None}), some, some, some)]
    found = {name: {one[name]["status"] for one in seen} | {context.NOT_OBSERVED} for name in ("worker", "delivery", "objective")}
    checks = (managed.SATISFIED, managed.VIOLATED, managed.UNKNOWN)
    found["compliance"] = {managed.comply({"a": a, "b": b})["status"] for a, b in itertools.product(checks, checks)} | {context.NOT_OBSERVED}
    found["agent"] = {managed.compatibility(["a"], one)["status"] for one in (None, ["a"], ["b"])} | {context.NOT_OBSERVED}
    return found


def names(repository):
    config = json.loads((Path(repository) / "src/sawe_orca/profiles/new.json").read_text(encoding="utf-8"))["config"]
    declared = [one for stages in ({}, config["report_stages"]) for before in (True, False) for alone in (True, False) for bound in (True, False)
                for one in lifecycle.default_transitions(stages, config["decision_map"], consolidated_before=before, reviewer_concludes=alone, bound=bound)]
    facts = {*transitions.GUARDS, *findings.GUARDS, *findings.MERGE_READINESS, *planned.HOLDS}
    for one in (*(t["requires"] for t in declared), *(a["effects"] for c in planned.OFFERED.values() for a in c["actions"]),
                *(g for c in planned.OFFERED.values() for g in c["goals"].values())):
        facts |= set(one)
    return {"stage": {*config["lifecycle"], *config["report_stages"].values(), *config["decision_map"].values(), *(t["stage"] for t in declared)},
            "action": {t["name"] for t in declared}, "fact": facts,
            "reason": {transitions.NOT_ACCEPTED, operations.IN_PROGRESS, operations.OVERLAP_UNKNOWN},
            **told(), "check": {*observation._WORST_FIRST, "missing"},
            "required": {observation.requirement_status(known, states) for known, states in (
                (False, {}), (True, {}), *((True, {"a": one}) for one in (*observation._WORST_FIRST, "missing")))},
            "declared": {*acp._RESOLVED, "FIX_REPORTED", "DISPUTED"}, "verdict": {*acp._RECOMMENDS, *config["decision_map"], "NO_BLOCKERS", "CHANGES_REQUIRED"},
            "type": {*config["report_stages"], *(one for p in config["operations"]["purposes"].values() for one in p["reports"])},
            "role": set(config["operations"]["roles"]),
            "goal": {g for c in planned.OFFERED.values() for g in c["goals"]}, "status": set(planning.STATUSES), "plan": codes(repository)}


source = (Path(sys.argv[1]) / "src/sawe/journal.py").read_text(encoding="utf-8")
print(json.dumps({"reasons": sorted(context.REASONS | REASONS), "events": sorted(kinds(ast.parse(source))),
                  "states": {"going": list(journal.ACTIVE), "ended": list(journal.TERMINAL)},
                  "names": {kind: sorted(found) for kind, found in names(sys.argv[1]).items()}}))
