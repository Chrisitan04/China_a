#!/bin/zsh
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

if curl -fsS http://127.0.0.1:8787/api/health >/dev/null 2>&1; then
  open http://127.0.0.1:8787
  exit 0
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "未找到 Python 3，请先安装 Python 3.11 或更高版本。"
  read -r "?按回车键退出..."
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "未找到 Node.js/npm，请先安装 Node.js 20 或更高版本。"
  read -r "?按回车键退出..."
  exit 1
fi

if [[ ! -x .venv/bin/python ]]; then
  echo "正在创建 Python 环境..."
  python3 -m venv .venv
fi

echo "正在检查 Python 依赖..."
.venv/bin/python -m pip install -q -r requirements.txt

if [[ ! -d frontend/node_modules ]]; then
  echo "正在安装前端依赖..."
  npm --prefix frontend install
fi

echo "正在构建仪表盘..."
npm --prefix frontend run build

(
  for attempt in {1..40}; do
    if curl -fsS http://127.0.0.1:8787/api/health >/dev/null 2>&1; then
      open http://127.0.0.1:8787
      exit 0
    fi
    sleep 0.25
  done
) &

echo "A股估值雷达已启动：http://127.0.0.1:8787"
echo "关闭本窗口或按 Control+C 可停止程序。"
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8787

