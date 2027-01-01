"""Writes the answers of the two domains, software and the document example, that the tests of the panel read, with the simulated GitHub and Orca of the tests of SAWE.

    PYTHONPATH=SAWE/tests RECORD_TO=FOLDER python -m pytest -q -p no:cacheprovider --rootdir=SAWE/tests -c /dev/null tools/record_answers.py

No Orca, GitHub or agent is asked. What is not the same twice (when, the ids of the operations, and the digests of a plan) is replaced, so that the same SAWE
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
from test_documents import demo
from test_superseded import Documents, Software

PANEL = ["workflow.context@1", "workflow.status@1", "workflow.operation@1", "host.doctor@1"]
PLANS = [*PANEL, "workflow.plan@1"]
OPERATION = re.compile(r"op_[0-9a-f]{32}")
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
EPOCH = re.compile(r"\b1[78]\d{8}(?:\.\d+)?\b")
DIGEST = re.compile(r"[0-9a-f]{64}")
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
    if name in ("sha256", "revision", "version") and isinstance(value, str) and DIGEST.fullmatch(value):  # of a journal with its times, of a publication with its date, and of what is made with them
        return "0" * 64
    return EPOCH.sub("1767225600", WHEN.sub("2026-01-01T00:00:00Z", value)) if isinstance(value, str) else value


class Writes:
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
        return self.write(name, "workflow.context@1", {"target": target, "compact": True, "stages": True})[1]["result"]

    def plan(self, name, target=TARGET, **more):
        """``more`` is never asked by the panel: it is only how to get an answer that it has to understand."""
        return self.write(name, "workflow.plan@1", {"target": target, **more})[1]


class Desk(Writes, Software):
    pass


class Shelf(Writes, Documents):
    pass


@pytest.fixture
def desk(tmp_path, capsys):
    found = Desk(tmp_path, capsys)
    found.declares({"panel": PANEL})
    return found


@pytest.fixture
def shelf(tmp_path, capsys):
    found = Shelf(tmp_path, capsys)
    (found.document / "structure.json").unlink()  # nothing was extracted yet
    found.declares({"panel": PLANS}, planning="documents.planning@1")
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
        for capability, value in (("host.whoami@1", None), ("workflow.context@1", {"target": target, "compact": True, "stages": True})):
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


def test_what_sawe_says_of_its_own_query(desk):
    found = desk.write("describe", "reflect.describe@1", {"capability": "workflow.context@1"})[1]  # also if the profile does not list it
    assert "stages" in found["result"]["input"]["schema"]["properties"]


def test_the_stages_of_a_work_that_ended_and_of_a_profile_without_an_order(desk):
    needing(desk)
    desk.configured("lifecycle", value=None)
    assert desk.context("without-order")["now"]["stages"]["path"] is None
    desk.configured("lifecycle", value=["implementation", "technical_review", "architectural_review", "reassessment", "merge"])
    desk.pull.state = "MERGED"
    found = desk.context("over")["now"]
    assert found["next_kind"] == "terminal" and found["stages"]["actions"] == [] and found["stages"]["path"]


def test_plans_of_software(desk):
    needing(desk)
    desk.declares({"panel": PLANS})
    assert desk.plan("plan")["result"]["status"] == "plan_found"
    desk.broken["github"] = GitHubError("HTTP 502")
    assert desk.plan("plan-failed")["error"] == {"code": "REQUEST_FAILED"}
    del desk.broken["github"]
    desk.configured("planning", value="dev.review-cycle@2")  # of transitions that the domain of this test does not bind
    assert desk.plan("plan-invalid")["details"]["status"] == "invalid_model"
    desk.configured("planning", value=None)
    assert desk.plan("plan-not-enabled")["error"] == {"code": "REQUEST_FAILED"}  # it does not say that the profile does not plan
    desk.declares({"panel": PANEL})
    assert desk.plan("plan-unlisted")["error"]["code"] == "UNKNOWN_CAPABILITY"


def test_a_plan_with_nothing_left_and_one_with_an_operation_under_way(desk):
    desk.pull.report("implementation-report")
    desk.declares({"panel": PLANS})
    assert desk.plan("plan-satisfied")["result"]["status"] == "goal_satisfied"
    desk.starts(None)
    desk.declares({"panel": PLANS})
    assert desk.plan("plan-abstains")["details"]["status"] == "abstain"


def test_a_policy_of_before_does_not_know_the_plan(desk):
    desk.declares({"panel": PLANS})
    desk.call("host.whoami@1", None, allows=None, consumer="panel")  # it puts the policy there
    policy = desk.path / "domains/software-development/policies/consumer.rego"
    before = policy.read_text(encoding="utf-8")
    assert '"workflow.plan@1", ' in before
    policy.write_text(before.replace('"workflow.plan@1", ', ""), encoding="utf-8")
    assert desk.plan("plan-denied")["status"] == "denied"


def test_the_document_example(shelf):
    assert shelf.context("documents", "report")["now"]["stages"]["path"] is None
    assert [one["predicted_only"] for one in shelf.plan("documents-plan", "report", goal="validated")["result"]["steps"]] == [False, True]
    assert shelf.plan("documents-abstains", "report")["details"]["status"] == "abstain"
    assert shelf.plan("documents-limit", "report", goal="validated", max_depth=1)["details"]["status"] == "search_limit"


def test_what_did_not_take_the_place_of_another_and_the_checks_that_did_not_pass(desk):
    desk.proves("2026-01-01 10:00:00")  # before the one that fails
    desk.fails()
    desk.declares({"panel": PANEL})
    desk.pull.checks = [{"name": name, "status": "COMPLETED", "conclusion": how, "detailsUrl": f"https://ci.example/{name}"}
                        for name, how in (("tests", "FAILURE"), ("docs", "FAILURE"), ("lint", "SUCCESS"))]
    found = desk.context("not-superseded")
    assert any(one.get("not_superseded_by") for one in found["operations"]["items"])
    assert found["now"]["checks"]


def test_an_answer_that_left_operations_out(desk):
    for _ in range(6):
        desk.proves()
    desk.declares({"panel": PANEL})
    left = desk.context("reduced")["reduced"]["operations"]
    assert desk.write("operation-left-out", "workflow.operation@1", {"operation": left[0]})[1]["result"]["state"] == "committed"
    assert desk.write("operation-unknown", "workflow.operation@1", {"operation": "op_" + "f" * 32})[1]["error"]["code"] == "UNKNOWN_OPERATION"


def test_the_operations_of_the_document_example(shelf):
    shelf.fails()
    shelf.proves()
    shelf.declares({"panel": PLANS}, planning="documents.planning@1")
    found = shelf.context("documents-operations", "report")
    assert len(found["operations"]["items"]) == 2 and found["records"]


def test_the_diagnosis(desk):
    assert desk.write("diagnose", "host.diagnose@1")[1]["status"] == "ok"


def test_refusals(desk):
    assert desk.write("of-another-repository", "workflow.context@1", {"target": "other/repo#1"})[1]["error"]["code"] == "REQUEST_FAILED"
    desk.declares({"coordinator": PANEL})
    assert desk.write("unknown-consumer", "host.whoami@1")[1]["result"]["recognized"] is False
