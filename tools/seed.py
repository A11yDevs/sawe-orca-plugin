"""A pending operation in the journal of a test environment, which nobody dispatched: seed.py STATE [TARGET [PROFILE]]. Never the journal of anybody."""
import sys
from pathlib import Path

from sawe.journal import Journal

state, target = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "A11yDevs/acessilia#1"
state.mkdir(parents=True, exist_ok=True)
profile = sys.argv[3] if len(sys.argv) > 3 else "acessilia-observe"
# Only one: the context of an issue finds it by its unit, and the one of a PR by its target.
Journal(state / "journal.db").reserve(
    operation_key=f"test {target}", capability="workflow.register", target=target, profile=profile, executor="orca",
    unit=("software-development", target))
