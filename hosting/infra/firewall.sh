#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# Host rules for the session bridge (br-coco), applied at boot before the broker starts:
#  - a session may not open a connection TO the host (sshd, the broker, Caddy, the metadata service);
#    the broker's own connections to sessions are allowed back (ESTABLISHED,RELATED);
#  - nothing from the bridge is forwarded anywhere (belt and braces with --internal);
#  - so the Azure metadata service (169.254.169.254) and wireserver (168.63.129.16) are unreachable:
#    a session's packets to them are forwarded traffic, dropped by DOCKER-USER.
set -euo pipefail
BR=br-coco
ipt() { iptables -w "$@"; }
for chain in INPUT FORWARD; do
  ipt -C $chain -i $BR -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null \
    || ipt -I $chain 1 -i $BR -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  ipt -C $chain -i $BR -j DROP 2>/dev/null || ipt -I $chain 2 -i $BR -j DROP
done
ipt -C DOCKER-USER -i $BR -j DROP 2>/dev/null || ipt -I DOCKER-USER 1 -i $BR -j DROP
# IPv6: sessions get none (the network has no IPv6); drop the bridge anyway
ip6tables -w -C INPUT -i $BR -j DROP 2>/dev/null || ip6tables -w -I INPUT 1 -i $BR -j DROP
ip6tables -w -C FORWARD -i $BR -j DROP 2>/dev/null || ip6tables -w -I FORWARD 1 -i $BR -j DROP
echo "firewall: $BR closed to the host and the world"
