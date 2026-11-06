"""Opt-in actual CLI smoke check: no prompt, no authentication, no network."""
import argparse
import json
from pathlib import Path
from bridge import Bridge, BridgeError

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--cli", type=Path, required=True)
parser.add_argument("--private-root", type=Path, required=True)
args = parser.parse_args()
bridge = Bridge(args.cli, args.private_root, timeout=35)
report = {"probe": "actual_cli_offline_initialize_session", "modelCalls": 0,
          "projectOrUserContentSupplied": False, "accountValidityVerified": False,
          "creditAllowanceVerified": False, "stages": []}
exit_code = 0
try:
    report["stages"].append(bridge.start())
    report["stages"].append(bridge.new_session())
except BridgeError as error:
    report["error"] = error.code
    report["stages"].append(bridge.status())
    exit_code = 1
finally:
    workspace = bridge.workspace
    bridge.shutdown()
    report["finalState"] = bridge.status()
    report["emptyWorkspaceRemoved"] = not workspace or not workspace.exists()
print(json.dumps(report, indent=2))
raise SystemExit(exit_code)
