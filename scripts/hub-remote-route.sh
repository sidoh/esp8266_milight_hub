#!/usr/bin/env sh
# Usage: ./scripts/hub-remote-route.sh <hub_ip> <source_hex> <live|virtual|both|status> [target_hex]
set -eu
HUB_IP="${1:-192.168.7.121}"
SRC_HEX="${2:-0x4542}"
MODE="${3:-status}"
TGT_HEX="${4:-0x125C}"
python3 - "$HUB_IP" "$SRC_HEX" "$MODE" "$TGT_HEX" <<PY
import json, sys, urllib.request
hub_ip, src_hex, mode, tgt_hex = sys.argv[1], sys.argv[2], sys.argv[3].lower(), sys.argv[4]
base = "http://" + hub_ip if not hub_ip.startswith("http") else hub_ip
src_id = int(src_hex, 16) if src_hex.lower().startswith("0x") else int(src_hex)
tgt_id = int(tgt_hex, 16) if tgt_hex.lower().startswith("0x") else int(tgt_hex)
def get_j(p):
    with urllib.request.urlopen(base + p, timeout=8) as r: return json.loads(r.read().decode())
def put_j(p, m, obj):
    req = urllib.request.Request(base + p, data=json.dumps(obj, separators=(",", ":")).encode(), method=m, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=8) as r: return r.status
remotes, settings = get_j("/api/remotes"), get_j("/settings")
src_rem = next((r for r in remotes if int(r.get("device_id", -1)) == src_id), None)
if not src_rem: raise SystemExit("Remote not found: " + src_hex)
bridges = settings.get("zone_bridges") or []
cur_b = [b for b in bridges if int(b.get("source_device_id", -1)) == src_id]
if mode == "status":
    on = src_rem.get("active", True) is not False
    st = "live" if (cur_b and not on) else ("both" if (cur_b and on) else "virtual")
    print(json.dumps({"hex": "0x%04X" % src_id, "name": src_rem.get("name"), "mode": st, "mqtt_active": on}))
    raise SystemExit(0)
nb = [b for b in bridges if int(b.get("source_device_id", -1)) != src_id]
if mode in ("live", "rf_relay", "both"):
    tr = next((r for r in remotes if int(r.get("device_id", -1)) == tgt_id), None)
    tt = tr.get("remote_type", src_rem.get("remote_type", "fut089")) if tr else src_rem.get("remote_type", "fut089")
    mz, tmz = int(src_rem.get("num_zones") or 8), (int(tr.get("num_zones") or 8) if tr else 8)
    for z in range(0, mz + 1):
        nb.append({"source_device_id": src_id, "source_type": src_rem.get("remote_type", "fut089"), "source_group": z, "target_device_id": tgt_id, "target_type": tt, "target_group": 0 if z == 0 else min(z, tmz), "white_mode": "pure_white_v2"})
settings["zone_bridges"] = nb
live_only = mode in ("live", "rf_relay")
if live_only and isinstance(settings.get("device_ids"), list): settings["device_ids"] = [d for d in settings["device_ids"] if int(d) != src_id]
src_rem["active"] = not live_only
put_j("/settings", "PUT", settings); put_j("/api/remotes", "POST", src_rem)
print("OK: 0x%04X -> %s" % (src_id, mode))
PY
