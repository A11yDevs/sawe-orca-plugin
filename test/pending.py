"""One pending operation in a new journal of a test: pending.py STATE."""
import sys
from pathlib import Path

from sawe.journal import Journal

Path(sys.argv[1]).mkdir(parents=True)
Journal(Path(sys.argv[1]) / "journal.db").reserve(
    operation_key="k", capability="workflow.register", target="A11yDevs/acessilia#1", profile="acessilia-observe", executor="orca",
    unit=("software-development", "A11yDevs/acessilia#1"))
