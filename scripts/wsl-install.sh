#!/usr/bin/env bash
set -euo pipefail
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
cd /home/daggy/projects/prediction-perps
python3 - <<'PY'
import json
json.load(open('package.json'))
print('ok')
PY
pnpm install
