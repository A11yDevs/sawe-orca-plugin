"""The `sawe` of the document example of SAWE, with folders of its own: host.py EXAMPLE STATE [words of sawe]."""
import sys
from pathlib import Path

example, state = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(example))
from documents_demo import DocumentsHost  # noqa: E402
from sawe.capabilities import main  # noqa: E402

sys.exit(main(sys.argv[3:], runtimes=[DocumentsHost()], config_dir=example, state_dir=state))
