#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
#
# COCO Lab V6: deploy the hosted ROS 2 session host on Azure with ONE script.
#
#   hosting/infra/deploy.sh plan    [options]     # default: print every command and the rendered files; creates NOTHING
#   hosting/infra/deploy.sh apply   [options] --approved-cap-usd N    # creates the resources (needs Gautham's "yes")
#   hosting/infra/deploy.sh verify  [options]     # the security tests ON the VM, against the real image
#   hosting/infra/deploy.sh open    [options]     # start the VM (on demand) and wait for /api/status
#   hosting/infra/deploy.sh close   [options]     # deallocate it (it also does so itself when idle)
#   hosting/infra/deploy.sh update  [options]     # move the VM to this repo's HEAD on origin/main, then run verify
#   hosting/infra/deploy.sh destroy [options]     # deletes the resource group (everything this created)
#
# Options (defaults are the HOSTING.md recommendation):
#   --rg coco-lab-v6  --location malaysiawest  --size Standard_D4s_v4  --spot (Spot pricing, evictable)
#   (Azure for Students allows five regions only; F4s_v2 had no capacity in any of them on 2026-12-13:
#    docs/v6/data/hosting/vm/README.md)
#   --dns-label coco-ros2     -> wss://coco-ros2.<location>.cloudapp.azure.com (free; or --domain yours)
#   --cap-usd 7   --cpusets 0-3 (one comma-free set per slot, space-separated: "0-1 2-3")   --shutdown-utc 1730   --ssh-cidr '<ip>/32 [<ip2>/32]' (a network may alternate egress addresses) --ssh-key ~/.ssh/id_ed25519.pub
#   --alert-email <address>   (the budget alert; passed to Azure only, never written to the repo)
#
# `apply` refuses unless --approved-cap-usd equals --cap-usd: the cap Gautham approved, typed again.
# Every resource is tagged project=coco-lab-v6 and lives in one resource group, so `destroy` removes all.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
CMD=${1:-plan}; shift || true

RG=coco-lab-v6 LOC=malaysiawest SIZE=Standard_D4s_v4 SPOT=0 LABEL=coco-ros2 DOMAIN= CAP_USD=7 CPUSETS=0-3
SHUTDOWN=1730 SSH_CIDR= SSH_KEY=$HOME/.ssh/id_ed25519.pub EMAIL= APPROVED= VM=coco-session-host
BASE_IMAGE=ghcr.io/gauthamcodes/coco-ros2:5.0.0@sha256:7510691fcc22cef0ebc28b2d08e049f0ed88376d6f2d5affaa9a7815c3e8189e
while [ $# -gt 0 ]; do
  case "$1" in
    --rg) RG=$2; shift 2 ;; --location) LOC=$2; shift 2 ;; --size) SIZE=$2; shift 2 ;;
    --spot) SPOT=1; shift ;; --dns-label) LABEL=$2; shift 2 ;; --domain) DOMAIN=$2; shift 2 ;;
    --cap-usd) CAP_USD=$2; shift 2 ;; --cpusets) CPUSETS=$2; shift 2 ;;
    --shutdown-utc) SHUTDOWN=$2; shift 2 ;; --ssh-cidr) SSH_CIDR=$2; shift 2 ;; --ssh-key) SSH_KEY=$2; shift 2 ;;
    --alert-email) EMAIL=$2; shift 2 ;; --approved-cap-usd) APPROVED=$2; shift 2 ;; --vm) VM=$2; shift 2 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done
DOMAIN=${DOMAIN:-$LABEL.$LOC.cloudapp.azure.com}
read -r -a _SETS <<< "$CPUSETS"
CAP=${#_SETS[@]}
CPUSETS_JSON=$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1:]))' "${_SETS[@]}")
SHA=$(git -C "$REPO" rev-parse HEAD)
OUT=${COCO_DEPLOY_OUT:-$(mktemp -d)}

# -- prices (retail API, so the guard meters the real rate) ------------------------------------------
price() {  # size kind -> USD/h, Linux VM meter only
  python3 - "$LOC" "$1" "$2" <<'EOF'
import json, sys, urllib.parse, urllib.request
loc, size, kind = sys.argv[1:]
f = f"armRegionName eq '{loc}' and armSkuName eq '{size}' and priceType eq 'Consumption'"
items = json.load(urllib.request.urlopen('https://prices.azure.com/api/retail/prices?' + urllib.parse.urlencode({'$filter': f}), timeout=30))['Items']
ok = [i for i in items if i['productName'].startswith('Virtual Machines ') and 'Windows' not in i['productName']
      and ('Spot' in i['skuName']) == (kind == 'spot') and 'Low Priority' not in i['skuName']]
print(ok[0]['retailPrice'] if ok else 'unknown')
EOF
}
KIND=$([ $SPOT = 1 ] && echo spot || echo payg)
HOURLY=$(price "$SIZE" "$KIND")
# fixed monthly: a Standard static public IP (0.005 USD/h x 730 h); the 64 GB P6 OS disk is in the student
# offer's free allowance (P6 LRS Disk - Free in the subscription's usage); HOSTING.md §Cost re-checks both
FIXED=3.65

# -- render ----------------------------------------------------------------------------------------
sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__CAP__|$CAP|g" -e "s|__CPUSETS__|$CPUSETS_JSON|g" -e "s|__CAP_USD__|$CAP_USD|g" \
    -e "s|__VM_HOURLY__|$HOURLY|g" -e "s|__FIXED_MONTHLY__|$FIXED|g" "$HERE/broker.example.json" > "$OUT/broker.json"
python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$OUT/broker.json"
SHUTDOWN_CAL="${SHUTDOWN:0:2}:${SHUTDOWN:2:2}:00"
sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__REPO_SHA__|$SHA|g" -e "s|__SHUTDOWN_CAL__|$SHUTDOWN_CAL|g" -e "s|__BASE_IMAGE__|$BASE_IMAGE|g" \
    -e "s|__DAEMON_JSON_B64__|$(base64 -w0 "$HERE/daemon.json")|" \
    -e "s|__BROKER_JSON_B64__|$(base64 -w0 "$OUT/broker.json")|" "$HERE/cloud-init.yaml" > "$OUT/cloud-init.yaml"
SUB=$(az account show --query id -o tsv 2>/dev/null || echo SUBSCRIPTION_ID)
sed "s|SUBSCRIPTION_ID|$SUB|" "$HERE/role-deallocate-self.json" > "$OUT/role.json"

SPOT_ARGS=()
[ $SPOT = 1 ] && SPOT_ARGS=(--priority Spot --eviction-policy Deallocate --max-price -1)
TAGS=(project=coco-lab-v6 owner=gautham purpose=hosted-ros2-sessions)

run() { if [ "$CMD" = apply ] || [ "$CMD" = destroy ] || [ "$CMD" = verify ]; then echo "+ $*"; "$@"; else printf '  %q' "$@"; echo; fi; }

summary() {
  cat <<EOF
COCO Lab V6 session host -- $CMD
  subscription  $(az account show --query name -o tsv 2>/dev/null || echo '?') ($SUB)
  group/vm      $RG / $VM in $LOC, $SIZE ($KIND, \$$HOURLY/h), 64 GB P6 OS disk
  endpoint      wss://$DOMAIN  (TLS by Caddy + Let's Encrypt)
  sessions      cap $CAP concurrent, pinned to CPU sets $CPUSETS, 10 min, hosted image built on the VM from $BASE_IMAGE
  budget        hard cap \$$CAP_USD/month: broker closes + VM deallocates itself; Azure budget alert; nightly
                auto-shutdown at ${SHUTDOWN} UTC
  repo          $SHA
  rendered      $OUT/{cloud-init.yaml,broker.json,role.json}
EOF
}

case "$CMD" in
  plan|apply)
    summary
    if [ "$CMD" = apply ]; then
      [ "$APPROVED" = "$CAP_USD" ] || { echo "refusing: --approved-cap-usd must equal --cap-usd ($CAP_USD), the cap Gautham approved" >&2; exit 3; }
      [ -n "$SSH_CIDR" ] || { echo "refusing: --ssh-cidr (your address/32) is required" >&2; exit 3; }
      [ "$HOURLY" != unknown ] || { echo "refusing: no retail price for $SIZE in $LOC" >&2; exit 3; }
      git -C "$REPO" fetch -q origin main && git -C "$REPO" merge-base --is-ancestor "$SHA" origin/main \
        || { echo "refusing: $SHA is not on origin/main (the VM clones that commit)" >&2; exit 3; }
      [ -f "$SSH_KEY" ] || { echo "refusing: no SSH public key at $SSH_KEY" >&2; exit 3; }
      [ "$(wc -c < "$OUT/cloud-init.yaml")" -lt 65536 ] || { echo "refusing: custom data over Azure's 64 KB" >&2; exit 3; }
    else
      echo; echo "Commands (nothing is created by 'plan'):"
    fi
    run az group create -n "$RG" -l "$LOC" --tags "${TAGS[@]}"
    run az vm create -g "$RG" -n "$VM" --image Canonical:ubuntu-24_04-lts:server:latest --size "$SIZE" \
      --admin-username coco --ssh-key-values "$SSH_KEY" --public-ip-sku Standard \
      --public-ip-address-dns-name "$LABEL" --nsg-rule NONE --os-disk-size-gb 64 --storage-sku Premium_LRS \
      --custom-data "$OUT/cloud-init.yaml" --assign-identity '[system]' --tags "${TAGS[@]}" "${SPOT_ARGS[@]}"
    NSG="${VM}NSG"
    run az network nsg rule create -g "$RG" --nsg-name "$NSG" -n https --priority 100 --access Allow \
      --protocol Tcp --destination-port-ranges 80 443 --source-address-prefixes Internet
    run az network nsg rule create -g "$RG" --nsg-name "$NSG" -n ssh-owner --priority 110 --access Allow \
      --protocol Tcp --destination-port-ranges 22 --source-address-prefixes ${SSH_CIDR:-OWNER_IP/32}
    run az role definition create --role-definition "$OUT/role.json"
    if [ "$CMD" = apply ]; then
      PID=$(az vm show -g "$RG" -n "$VM" --query identity.principalId -o tsv)
      VMID=$(az vm show -g "$RG" -n "$VM" --query id -o tsv)
    else PID='<vm identity>'; VMID='<vm id>'; fi
    run az role assignment create --assignee-object-id "$PID" --assignee-principal-type ServicePrincipal \
      --role "COCO session host: deallocate itself" --scope "$VMID"
    # Azure's schedule doesn't exist in every region (not Malaysia West); the on-VM timer
    # coco-nightly-deallocate.timer deallocates at the same time either way.
    run az vm auto-shutdown -g "$RG" -n "$VM" --time "$SHUTDOWN" \
      || echo "  (no Azure auto-shutdown in $LOC: the on-VM nightly deallocate timer covers it)"
    if [ -n "$EMAIL" ] || [ "$CMD" = plan ]; then
      run az consumption budget create --budget-name coco-lab-v6 --amount "$CAP_USD" --category cost \
        --time-grain monthly --start-date "$(date -u +%Y-%m-01)" --end-date "$(date -u -d '+1 year' +%Y-%m-01)" \
        --resource-group "$RG"
      echo "  (then a notification at 80% and 100% to the alert e-mail, set in the portal or by REST: HOSTING.md §Budget)"
    fi
    [ "$CMD" = apply ] && echo "health: curl -fsS https://$DOMAIN/healthz (first boot builds the hosted image: allow ~15 min)"
    ;;
  verify)
    IP=$(az vm show -d -g "$RG" -n "$VM" --query publicIps -o tsv)
    # an earlier result never stands in for this run: the file is removed first, written only on a pass
    run ssh -i "${SSH_KEY%.pub}" "coco@$IP" "sudo rm -f /var/lib/coco-broker/security-verified.json; \
      sudo apt-get install -y -q python3-pytest >/dev/null && cd /opt/coco-hosting && \
      sudo ISOLATION_HOST_FIREWALL=1 ISOLATION_OUT=/tmp/isolation.jsonl \
      PYTHONPATH=hosting/broker python3 -m pytest -q -p no:cacheprovider hosting/tests/test_isolation.py \
      && sudo install -m 0644 -o root /tmp/isolation.jsonl /var/lib/coco-broker/security-verified.json; \
      cat /tmp/isolation.jsonl; test -f /var/lib/coco-broker/security-verified.json"
    ;;
  open)
    # V6.5 on demand (the cheapest way to run it): the VM is off unless opened; the broker deallocates it
    # after idle_close_s without a session, the on-VM timer at --shutdown-utc, the budget guard at the cap.
    run az vm start -g "$RG" -n "$VM"
    for _ in $(seq 1 40); do
      curl -fsS -m 10 "https://$DOMAIN/api/status" 2>/dev/null && { echo; exit 0; }
      sleep 15
    done
    echo "the host started but https://$DOMAIN/api/status did not answer within 10 minutes" >&2; exit 4
    ;;
  close)
    run az vm deallocate -g "$RG" -n "$VM"
    ;;
  update)
    # move the VM's checkout to $SHA (on origin/main), reinstall the units, revoke the security result
    # (the code under test changed), restart; then run 'verify' to reopen.
    git -C "$REPO" fetch -q origin main && git -C "$REPO" merge-base --is-ancestor "$SHA" origin/main \
      || { echo "refusing: $SHA is not on origin/main" >&2; exit 3; }
    IP=$(az vm show -d -g "$RG" -n "$VM" --query publicIps -o tsv)
    run ssh -i "${SSH_KEY%.pub}" "coco@$IP" "set -e; cd /opt/coco-hosting && sudo git fetch -q origin main && \
      sudo git checkout -q --detach $SHA && sudo cp hosting/infra/coco-firewall.service hosting/infra/coco-broker.service \
      hosting/infra/coco-nightly-deallocate.service hosting/infra/coco-nightly-deallocate.timer /etc/systemd/system/ && \
      sudo python3 -c \"import json; p='/etc/coco-broker/broker.json'; c=json.load(open(p)); c.setdefault('idle_close_s', 1200); json.dump(c, open(p, 'w'), indent=2)\" && \
      sudo rm -f /var/lib/coco-broker/security-verified.json && sudo systemctl daemon-reload && \
      sudo systemctl enable --now coco-nightly-deallocate.timer && sudo systemctl restart coco-broker && git rev-parse HEAD"
    ;;
  destroy)
    run az group delete -n "$RG" --yes
    ;;
  *) echo "usage: deploy.sh plan|apply|verify|open|close|update|destroy [options]" >&2; exit 2 ;;
esac
