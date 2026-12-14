import os
import sys
import traceback
from pathlib import Path

LAST_ERROR = ""


def get_last_error() -> str:
    return LAST_ERROR


def start_server(root_dir: str, db_path: str = ""):
    global LAST_ERROR
    LAST_ERROR = ""
    try:
        os.environ["BB_ROOT"] = root_dir
        os.environ["BB_DATABASE"] = db_path if db_path else str(Path(root_dir) / "data" / "bangbang.sqlite3")
        os.environ["BB_ACCELERATION"] = "python"
        os.chdir(root_dir)

        server_dir = Path(__file__).resolve().parent
        if str(server_dir) not in sys.path:
            sys.path.insert(0, str(server_dir))

        import app

        sys.argv = [
            "app.py",
            "--bind", "127.0.0.1",
            "--port", "19083",
            "--html5-local",
            "--native-port", "49119",
            "--log-level", "WARNING",
        ]
        app.main()
    except BaseException:
        LAST_ERROR = traceback.format_exc()
