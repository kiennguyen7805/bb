#!/data/data/com.termux/files/usr/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v python >/dev/null 2>&1; then
  pkg update -y && pkg install -y python
fi
echo "Dang khoi dong BangBang Mobile..."
echo "Mo Chrome tren dien thoai vao: http://127.0.0.1:19083/html5/"
python Start_Android_Termux.py
