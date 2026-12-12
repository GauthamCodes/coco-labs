# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: Azure retail prices for the candidate session VMs (public API, no account, nothing created).

    python3 hosting/measure/azure_prices.py OUT.json [region ...]

Keeps Linux virtual-machine meters only (drops Windows, HDInsight and other products that share a SKU
name), pay-as-you-go and Spot, in USD per hour, from https://prices.azure.com/api/retail/prices.
"""
import json
import sys
import time
import urllib.parse
import urllib.request

SIZES = ['Standard_F2s_v2', 'Standard_F4s_v2', 'Standard_D2as_v4', 'Standard_D4as_v4', 'Standard_D4s_v3',
         'Standard_B2as_v2', 'Standard_B4as_v2', 'Standard_D4as_v5', 'Standard_D4s_v5']
API = 'https://prices.azure.com/api/retail/prices'


def fetch(region, size):
    f = f"armRegionName eq '{region}' and armSkuName eq '{size}' and priceType eq 'Consumption'"
    with urllib.request.urlopen(API + '?' + urllib.parse.urlencode({'$filter': f}), timeout=30) as r:
        return json.load(r)['Items']


def main(out, regions):
    rows = []
    for region in regions:
        for size in SIZES:
            for it in fetch(region, size):
                prod = it['productName']
                if not prod.startswith('Virtual Machines ') or 'Windows' in prod:
                    continue
                kind = 'spot' if 'Spot' in it['skuName'] else 'low_priority' if 'Low Priority' in it['skuName'] else 'payg'
                if kind == 'low_priority':
                    continue
                rows.append({'region': region, 'size': size, 'kind': kind, 'usd_per_hour': it['retailPrice'],
                             'currency': it['currencyCode'], 'product': prod, 'meter': it['meterName'],
                             'effective': it['effectiveStartDate']})
    rows.sort(key=lambda r: (r['region'], r['size'], r['kind']))
    json.dump({'schema': 'coco_hosting.azure_prices', 'version': 1, 'source': API,
               'fetched_utc': time.strftime('%FT%TZ', time.gmtime()), 'rows': rows}, open(out, 'w'), indent=1)
    for r in rows:
        print(f"{r['region']:<14} {r['size']:<18} {r['kind']:<5} {r['usd_per_hour']}")


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:] or ['centralindia', 'southindia', 'southeastasia'])
