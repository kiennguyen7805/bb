"""Standalone launcher for Android Termux (or Linux) without Windows-only checks."""
from pathlib import Path
import os
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'server'))
os.chdir(ROOT)

os.environ.setdefault('BB_DATABASE', str(ROOT / 'data' / 'bangbang.sqlite3'))
os.environ.setdefault('BB_ACCELERATION', 'auto')

import app

if __name__ == '__main__':
    print('BangBang Mobile Server: http://127.0.0.1:19083/html5/')
    print('Web Buff: http://127.0.0.1:19083/admin/buff/')
    sys.argv = [
        str(ROOT / 'server' / 'app.py'),
        '--bind', '127.0.0.1',
        '--port', '19083',
        '--html5-local',
        '--native-port', '49119',
        '--enable-admin-buff',
        '--admin-key-file', str(ROOT / 'data' / 'admin_buff.key'),
        '--log-level', 'WARNING',
    ]
    app.main()
