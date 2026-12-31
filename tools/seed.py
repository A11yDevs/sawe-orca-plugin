"""A pending operation in the journal of a test environment, which nobody dispatched: seed.py STATE [TARGET [PROFILE]]. Never the journal of anybody."""
import sys
from pathlib import Path

from sawe.journal import Journal

state, target = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "A11yDevs/acessilia#1"
state.mkdir(parents=True, exist_ok=True)
profile, (repository, _, number) = sys.argv[3] if len(sys.argv) > 3 else "acessilia-observe", target.rpartition("#")
# Only GitHub tells whether the number is of an issue or of a PR, and each has its unit: the context reads the one that it is.
for unit in (target, f"{repository}#pr{number}"):
    Journal(state / "journal.db").reserve(
        operation_key=f"test {unit}", capability="workflow.register", target=target, profile=profile, executor="orca",
        unit=("software-development", unit))
