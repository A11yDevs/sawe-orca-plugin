"""Writes the answers of the domain of software that the tests of the panel read, with the simulated GitHub and Orca of the tests of SAWE.

    PYTHONPATH=SAWE/tests RECORD_TO=FOLDER python -m pytest -q -p no:cacheprovider --rootdir=SAWE/tests -c /dev/null tools/record_answers.py

No Orca, GitHub or agent is asked. What is not the same twice (when, and the ids of the operations) is replaced, so that the same SAWE
gives the same files, and the CI compares them.
"""
import json
import os
import re
from pathlib import Path

import pytest
from acp_fixtures import H2, REPO, finding, proposal, responds_to
from sawe_orca.orca import OrcaUnreachable
from sawe_orca.github import GitHubError
from test_managed import ISSUE, TARGET
from test_superseded import Software

PANEL = ["workflow.context@1", "workflow.status@1", "workflow.operation@1", "host.doctor@1"]
OPERATION = re.compile(r"op_[0-9a-f]{32}")
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
EPOCH = re.compile(r"\b1[78]\d{8}(?:\.\d+)?\b")
WHEN = re.compile(r"20\d\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)?")
FOLDER = Path(os.environ["RECORD_TO"])


def steady(value, name=""):
    if isinstance(value, dict):
        # `until` is there only if the clock went to another second meanwhile.
        return {k: steady(v, k) for k, v in value.items() if k != "until"}
    if isinstance(value, list):
        return [steady(v, name) for v in value]
    if isinstance(value, (int, float)) and value > 1e9:
        return 1767225600
    return EPOCH.sub("1767225600", WHEN.sub("2026-01-01T00:00:00Z", value)) if isinstance(value, str) else value


class Desk(Software):
    def write(self, name, capability, value=None):
        code, out = self.call(capability, value, allows=None, consumer="panel")
        text = json.dumps(steady(out), ensure_ascii=False, indent=1, sort_keys=True)
        for number, found in enumerate(dict.fromkeys(OPERATION.findall(text)), 1):
            text = text.replace(found, f"op_{number:032x}")
        for number, found in enumerate(dict.fromkeys(UUID.findall(text)), 1):
            text = text.replace(found, f"00000000-0000-0000-0000-{number:012x}")
        if name == "diagnose":  # it says where it looked
            text = text.replace(str(self.path), "/teste")
        assert str(self.path) not in text
        (FOLDER / f"{name}.json").write_text(text + "\n", encoding="utf-8")
        return code, out

    def context(self, name, target=TARGET):
        return self.write(name, "workflow.context@1", {"target": target, "compact": True})[1]["result"]


@pytest.fixture
def desk(tmp_path, capsys):
    found = Desk(tmp_path, capsys)
    found.declares({"panel": PANEL})
    return found


def needing(desk):
    desk.pull.report("implementation-report")
    review = desk.pull.report("technical-review", [finding("RV-01"), finding("RV-02", blocking=False)])
    desk.pull.head = H2
    desk.pull.report("correction-report", [proposal("RV-01")], [responds_to(review)])


def test_an_issue_without_a_pr_and_without_a_journal(desk):
    found = desk.context("issue-without-pr", f"{REPO}#{ISSUE}")
    assert found["findings"]["complete"] is False and found["findings"]["items"] == [] and found["now"]["next_kind"] == "unknown"
    assert found["sources"]["journal"]["why"] == "there is no journal yet"


def test_findings_and_what_holds_the_merge(desk):
    needing(desk)
    found = desk.context("findings")
    assert found["now"]["next_kind"] == "action" and found["findings"]["items"] and found["findings"]["complete"] is True
    assert found["now"]["impediments"]


def test_a_pending_operation(desk):
    needing(desk)
    operation = desk.starts(None)[0]
    desk.declares({"panel": PANEL})
    found = desk.context("pending")
    assert found["now"]["next_kind"] == "waiting" and found["operations"]["items"][0]["recorded_state"] == "submitted"
    assert desk.write("status", "workflow.status@1")[1]["result"]["pending"]
    assert desk.write("operation", "workflow.operation@1", {"operation": operation})[1]["result"]["events"]
    desk.broken["orca"] = OrcaUnreachable("down")
    found = desk.context("orca-unread")
    assert found["sources"]["orca"]["status"] == "unavailable" and found["now"]["next_kind"] == "waiting"


def test_a_superseded_operation(desk):
    first = desk.fails()
    desk.proves()
    desk.declares({"panel": PANEL})
    items = desk.context("superseded")["operations"]["items"]
    assert next(o for o in items if o["id"] == first)["superseded_by"]


def test_github_unread(desk):
    desk.broken["github"] = GitHubError("HTTP 502")
    found = desk.context("github-unread")
    assert found["now"]["next_kind"] == "unavailable" and found["now"]["next"] is None


def test_partly_read(desk):
    needing(desk)
    desk.pull.ruleset = None
    assert desk.context("partly-read")["sources"]["github"]["status"] == "partial"


def test_what_a_reading_costs(desk):
    """How many times GitHub is asked by one reading of a context, for the measure of test/signals.test.mjs."""
    def cost(target):
        asked, given = [], desk.gh
        desk.gh = lambda args: (asked.append(args), given(args))[1]
        for capability, value in (("host.whoami@1", None), ("workflow.context@1", {"target": target, "compact": True})):
            desk.call(capability, value, allows=None, consumer="panel")
        desk.gh = given
        return len(asked)

    found = {"issue without a PR": cost(f"{REPO}#{ISSUE}")}
    needing(desk)
    found["PR with reports"] = cost(TARGET)
    desk.starts(None)
    desk.declares({"panel": PANEL})
    found["PR with an operation"] = cost(TARGET)
    (FOLDER / "calls.json").write_text(json.dumps(found, indent=1) + "\n", encoding="utf-8")
    assert all(found.values())


def test_the_diagnosis(desk):
    assert desk.write("diagnose", "host.diagnose@1")[1]["status"] == "ok"


def test_refusals(desk):
    assert desk.write("of-another-repository", "workflow.context@1", {"target": "other/repo#1"})[1]["error"]["code"] == "REQUEST_FAILED"
    desk.declares({"coordinator": PANEL})
    assert desk.write("unknown-consumer", "host.whoami@1")[1]["result"]["recognized"] is False
