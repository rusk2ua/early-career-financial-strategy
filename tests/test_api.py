"""Run: python3 tests/test_api.py. Uses a stand-in for DynamoDB, so it needs no AWS account or packages."""
import json
import os
import sys
import types
import unittest
from datetime import datetime, timezone


class Table:
    def __init__(self):
        self.items = {}

    def update_item(self, Key, **_):
        k = (Key['month'], Key['slot'])
        self.items[k] = self.items.get(k, 0) + 1

    def query(self, KeyConditionExpression, **_):
        return {'Items': [{'month': m, 'slot': s, 'n': n} for (m, s), n in self.items.items() if m == KeyConditionExpression]}


table = Table()
boto3, dynamodb, conditions = types.ModuleType('boto3'), types.ModuleType('boto3.dynamodb'), types.ModuleType('boto3.dynamodb.conditions')
boto3.resource = lambda _: types.SimpleNamespace(Table=lambda _: table)
conditions.Key = lambda _: types.SimpleNamespace(eq=lambda v: v)
sys.modules.update({'boto3': boto3, 'boto3.dynamodb': dynamodb, 'boto3.dynamodb.conditions': conditions})
os.environ['TABLE'] = 't'
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'deploy', 'api'))
from handler import handler  # noqa: E402

NOW = datetime(2027, 1, 3, 9, 30, tzinfo=timezone.utc)
GOOD = {'sec-fetch-site': 'same-origin', 'user-agent': 'Mozilla/5.0 Safari'}


def post(body, headers=GOOD, now=NOW):
    return handler({'routeKey': 'POST /api/count', 'headers': headers, 'body': body if isinstance(body, str) else json.dumps(body)}, None, now)


class Api(unittest.TestCase):
    def setUp(self):
        table.items.clear()

    def test_counts_and_reads_back_across_months(self):
        post({'page': 'growth.html', 'action': 'pdf'})
        post({'page': 'growth.html', 'action': 'pdf'})
        post({'page': 'growth.html', 'action': 'view'}, now=datetime(2026, 12, 30, 1, tzinfo=timezone.utc))
        post({'page': 'growth.html', 'action': 'view'}, now=datetime(2026, 12, 1, 1, tzinfo=timezone.utc))
        r = json.loads(handler({'routeKey': 'GET /api/stats', 'queryStringParameters': {'days': '7'}}, None, NOW)['body'])
        self.assertEqual(sorted(r['rows']), [['2026-12-30T01:00Z', 'growth.html', 'view', '', 1], ['2027-01-03T09:00Z', 'growth.html', 'pdf', '', 2]])

    def test_errors_keep_only_a_file_and_line(self):
        post({'page': 'growth.html', 'action': 'error', 'detail': 'calc.js:12'})
        post({'page': 'growth.html', 'action': 'error', 'detail': 'my salary is 61000'})
        self.assertEqual(list(table.items), [('2027-01', '03T09#growth.html#error#calc.js:12')])

    def test_junk_other_sites_and_bots_are_ignored(self):
        for body in ['', 'x', '[]', '1', {'page': 5, 'action': 'view'}, {'page': 'a#b.html', 'action': 'view'}, {'page': 'a.html', 'action': 'salary'},
                     {'page': 'a.html', 'action': 'missing', 'detail': '/a?name=me'}, {'page': 'a.html', 'action': ['view']}]:
            self.assertEqual(post(body)['statusCode'], 204)
        ok = {'page': 'a.html', 'action': 'view'}
        post(ok, {**GOOD, 'sec-fetch-site': 'cross-site'})
        post(ok, {**GOOD, 'user-agent': 'Googlebot/2.1'})
        post(ok, {})
        self.assertEqual(table.items, {})


if __name__ == '__main__':
    unittest.main()
