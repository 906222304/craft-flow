#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/craft-flow"
DATA_DIR="${HOME}/.gemini/antigravity/plugin_data/craft-flow"

MODE="install"
PURGE_DATA="0"

for arg in "$@"; do
  case "$arg" in
    --status) MODE="status" ;;
    --uninstall) MODE="uninstall" ;;
    --purge-data) PURGE_DATA="1" ;;
    -h|--help)
      echo "Usage: bash ./install.sh [--status | --uninstall [--purge-data]]"
      exit 0
      ;;
  esac
done

resolve_path() {
  python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]))' "$1" 2>/dev/null || readlink -f "$1" 2>/dev/null || echo "$1"
}

check_deps() {
  if ! command -v node >/dev/null 2>&1; then
    echo "✗ 未检测到 Node.js (>= 20)。请先安装 Node.js 20+ 后重试。"
    exit 1
  fi
  local node_ver node_major
  node_ver="$(node -v)"
  node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [[ "${node_major}" -lt 20 ]]; then
    echo "✗ 当前 Node.js 版本过低 (${node_ver})，Craft Flow 需要 Node.js >= 20。"
    exit 1
  fi
  echo "✓ Node.js: ${node_ver} (>= 20)"

  # Check Homebrew / standard dirs too (matches runtime GUI discovery)
  local py_bin=""
  for cand in "${CRAFT_FLOW_PYTHON:-}" "/opt/homebrew/bin/python3" "/usr/local/bin/python3" "$(command -v python3 2>/dev/null || true)"; do
    if [[ -n "$cand" && -x "$cand" ]]; then
      if "$cand" -c "import PIL; v=tuple(int(x) for x in PIL.__version__.split('.')[:2]); exit(0 if v >= (9,1) else 1)" >/dev/null 2>&1; then
        py_bin="$cand"
        break
      fi
    fi
  done

  if [[ -n "$py_bin" ]]; then
    local pil_ver
    pil_ver="$("$py_bin" -c 'import PIL; print(PIL.__version__)' 2>/dev/null || echo '?')"
    echo "✓ Python3 + Pillow ${pil_ver} 已就绪 (${py_bin})"
  else
    echo "! 提示：未检测到支持 Pillow >= 9.1 的 python3（Extract 预览/导出/Polish、2.5D 视差、破框裸眼 3D、贴纸切图、Blueprint 平面图均需要），请执行：pip3 install -U pillow"
  fi

  local ff_bin=""
  for cand in "${CRAFT_FLOW_FFMPEG:-}" "/opt/homebrew/bin/ffmpeg" "/usr/local/bin/ffmpeg" "$(command -v ffmpeg 2>/dev/null || true)"; do
    if [[ -n "$cand" && -x "$cand" ]]; then
      ff_bin="$cand"
      break
    fi
  done
  if [[ -n "$ff_bin" ]]; then
    echo "✓ FFmpeg 已就绪 (${ff_bin})"
  else
    echo "! 提示：未检测到 ffmpeg（MP4 渲染、2.5D 视差、时间线合片、L2 脚本视频实帧验收及 WebM/MOV 转码 MP4 需要），可执行：brew install ffmpeg"
  fi

  local chrome_bin=""
  for cand in "${CRAFT_FLOW_CHROME_PATH:-}" "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Chromium.app/Contents/MacOS/Chromium" "/usr/bin/google-chrome" "/usr/bin/chromium"; do
    if [[ -n "$cand" && -x "$cand" ]]; then
      chrome_bin="$cand"
      break
    fi
  done
  if [[ -n "$chrome_bin" ]]; then
    echo "✓ Chrome/Chromium 已就绪（服务端无头 SVG 栅格预览/导出可用）"
  else
    echo "! 提示：未检测到本机 Chrome/Chromium（仅无头 SVG 栅格预览与导出 PNG 需要；交互式 SVG 编辑不受影响）"
  fi
}

check_key_status() {
  if [[ -f "${DATA_DIR}/config.json" ]] && grep -q '"apiKey"[[:space:]]*:[[:space:]]*"[^"]' "${DATA_DIR}/config.json" 2>/dev/null; then
    echo "✓ Gemini API Key: 已在 Craft Flow 本地设置配置"
  elif [[ -n "${GEMINI_API_KEY:-}" || -n "${GOOGLE_API_KEY:-}" ]]; then
    echo "✓ Gemini API Key: 检测到环境变量"
  elif grep -qsE '^(export[[:space:]]+)?(GEMINI_API_KEY|GOOGLE_API_KEY)=' "${HOME}/.baoyu-skills/.env" "${HOME}/.gemini/.env" "${HOME}/.env" 2>/dev/null; then
    echo "✓ Gemini API Key: 检测到本机 .env 配置"
  else
    echo "• Gemini API Key: 尚未配置（安装后点右上角「配置 Key」填入即可）"
  fi
}

if [[ "$MODE" == "status" ]]; then
  echo "=== Craft Flow · Status ==="
  check_deps
  check_key_status
  if [[ -f "${TARGET_DIR}/plugin.json" && -f "${TARGET_DIR}/dist/server.cjs" && -f "${TARGET_DIR}/dist/app.html" && -d "${TARGET_DIR}/dist/workflows" && -d "${TARGET_DIR}/dist/plaza" ]]; then
    echo "✓ 已安装目录：${TARGET_DIR}"
    echo "  dist/server.cjs: $(du -h "${TARGET_DIR}/dist/server.cjs" 2>/dev/null | cut -f1)"
    echo "  dist/app.html:   $(du -h "${TARGET_DIR}/dist/app.html" 2>/dev/null | cut -f1)"
    echo "  dist/workflows + dist/plaza: 完整"
    if command -v agy >/dev/null 2>&1; then
      agy plugin validate "${TARGET_DIR}" --strict
    fi
  else
    echo "✗ Craft Flow 安装不完整或尚未安装（请检查 ${TARGET_DIR}/dist/* 与 plugin.json）"
    exit 1
  fi
  exit 0
fi

REAL_ROOT="$(resolve_path "${ROOT_DIR}")"
REAL_TARGET="$(resolve_path "${TARGET_DIR}")"

if [[ "$MODE" == "uninstall" ]]; then
  echo "=== Craft Flow · Uninstall ==="
  if [[ "${REAL_ROOT}" == "${REAL_TARGET}" ]]; then
    echo "✗ 安全拦截：当前源码仓库目录就是 ${TARGET_DIR}，已拒绝 --uninstall 删除源码目录本身。"
    exit 1
  fi
  if [[ -d "${TARGET_DIR}" ]]; then
    rm -rf "${TARGET_DIR}"
    echo "✓ 已移除插件包：${TARGET_DIR}"
  else
    echo "• 插件包不存在，无需移除：${TARGET_DIR}"
  fi
  if [[ "$PURGE_DATA" == "1" && -d "${DATA_DIR}" ]]; then
    rm -rf "${DATA_DIR}"
    echo "✓ 已清理本机插件数据：${DATA_DIR}"
  else
    echo "• 已保留历史工程与个人工作流数据（如需一并清理请加 --purge-data）"
  fi
  exit 0
fi

echo "=== Craft Flow · Antigravity Plugin Installer ==="
check_deps

if [[ ! -f "${ROOT_DIR}/dist/server.cjs" || ! -f "${ROOT_DIR}/dist/app.html" || ! -d "${ROOT_DIR}/dist/workflows" || ! -d "${ROOT_DIR}/dist/plaza" ]]; then
  echo "→ 正在构建自包含产物..."
  (cd "${ROOT_DIR}" && npm install && npm run build)
fi

if [[ "${REAL_ROOT}" == "${REAL_TARGET}" ]]; then
  echo "• 当前仓库已直接位于安装目录 (${TARGET_DIR})，跳过覆盖拷贝以防自删源码。"
  if command -v agy >/dev/null 2>&1; then
    agy plugin validate "${TARGET_DIR}" --strict
  fi
  exit 0
fi

mkdir -p "$(dirname "${TARGET_DIR}")"
STAGING_DIR="${TARGET_DIR}.staging.$$"
BACKUP_DIR="${TARGET_DIR}.backup.$$"
SWAP_DONE=0
cleanup() {
  rm -rf "${STAGING_DIR}" 2>/dev/null || true
  if [[ "${SWAP_DONE}" -eq 1 ]]; then
    rm -rf "${BACKUP_DIR}" 2>/dev/null || true
  elif [[ -e "${BACKUP_DIR}" && ! -e "${TARGET_DIR}" ]]; then
    mv "${BACKUP_DIR}" "${TARGET_DIR}" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "→ 在临时目录组装纯净插件包（无运行期 node_modules）..."
rm -rf "${STAGING_DIR}"
mkdir -p "${STAGING_DIR}"
cp "${ROOT_DIR}/plugin.json" "${ROOT_DIR}/mcp_config.json" "${ROOT_DIR}/README.md" "${STAGING_DIR}/"
if [[ -f "${ROOT_DIR}/LICENSE" ]]; then
  cp "${ROOT_DIR}/LICENSE" "${STAGING_DIR}/"
fi
mkdir -p "${STAGING_DIR}/docs"
cp "${ROOT_DIR}/docs/README.zh-CN.md" "${ROOT_DIR}/docs/INSTALL_AGENT.md" "${ROOT_DIR}/docs/FLOW_PACK_AUTHORING.md" "${STAGING_DIR}/docs/"
cp -R "${ROOT_DIR}/assets" "${ROOT_DIR}/dist" "${ROOT_DIR}/skills" "${STAGING_DIR}/"

# Rewrite relative docs/screenshots links inside INSTALLED README copies to GitHub raw URLs
# so the lean runtime install (which omits 11 MB docs/screenshots/) has zero broken image links.
node -e '
  const fs = require("fs");
  const rawBase = "https://raw.githubusercontent.com/ZSeven-W/craft-flow/main/docs/screenshots/";
  const enPath = process.argv[1];
  const zhPath = process.argv[2];
  if (fs.existsSync(enPath)) {
    const s = fs.readFileSync(enPath, "utf8").replace(/docs\/screenshots\//g, rawBase);
    fs.writeFileSync(enPath, s, "utf8");
  }
  if (fs.existsSync(zhPath)) {
    const s = fs.readFileSync(zhPath, "utf8").replace(/\.\/screenshots\//g, rawBase);
    fs.writeFileSync(zhPath, s, "utf8");
  }
' "${STAGING_DIR}/README.md" "${STAGING_DIR}/docs/README.zh-CN.md"

# Always resolve and write the verified absolute Node (>=20) binary path into the INSTALLED mcp_config.json
# so GUI/Dock cold-launch with minimal /usr/bin:/bin PATH NEVER fails with exit 127 (repo mcp_config.json stays portable "node")!
NODE_BIN="$(command -v node)"
if [[ -n "${NODE_BIN}" && -x "${NODE_BIN}" ]]; then
  node -e '
    const fs = require("fs");
    const p = process.argv[1];
    const nodeBin = process.argv[2];
    const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
    if (cfg?.mcpServers?.studio?.command === "node") {
      cfg.mcpServers.studio.command = nodeBin;
      fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", "utf8");
    }
  ' "${STAGING_DIR}/mcp_config.json" "${NODE_BIN}"
  echo "✓ 已为 Dock 冷启动写入已校验的本机 Node >=20 绝对路径：${NODE_BIN}"
fi

if command -v agy >/dev/null 2>&1; then
  echo "→ 校验临时插件包 (agy plugin validate --strict)..."
  agy plugin validate "${STAGING_DIR}" --strict
fi

echo "→ 安全替换安装至 ${TARGET_DIR}..."
if [[ -e "${TARGET_DIR}" ]]; then
  mv "${TARGET_DIR}" "${BACKUP_DIR}"
fi
if mv "${STAGING_DIR}" "${TARGET_DIR}"; then
  SWAP_DONE=1
  rm -rf "${BACKUP_DIR}"
else
  # Roll back previous installation if swap fails
  if [[ -e "${BACKUP_DIR}" && ! -e "${TARGET_DIR}" ]]; then
    mv "${BACKUP_DIR}" "${TARGET_DIR}"
  fi
  echo "✗ 安装替换失败，已恢复旧版本。"
  exit 1
fi

check_key_status
echo ""
echo "✔ Craft Flow 安装完成！"
echo "  1. 打开 Antigravity，点击右侧栏「+」→「Craft Flow」（或左侧边栏全屏打开）"
echo "  2. 点击右上角「配置 Key」填入 GEMINI_API_KEY（已配置环境变量或 ~/.baoyu-skills/.env 会自动就绪）"
echo "  3. 也可以直接拖入图片对 Agent 说：用 Craft Flow 把这张图拆成透明图层并做破框裸眼 3D"
