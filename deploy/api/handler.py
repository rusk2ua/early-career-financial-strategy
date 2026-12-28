"""Anonymous usage totals for the site.

POST /api/count   adds 1 to a total for this hour, page and action. Open to everyone.
GET  /api/stats   returns the totals for the last N days. API Gateway checks the admin sign-in first.

Nothing about the visitor is stored or logged: no IP address, browser, cookie or ID.
Items look like  month="2026-12"  slot="28T15#growth.html#pdf"  n=3
"""
import json
import os
import re
from datetime import datetime, timedelta, timezone

import boto3
from boto3.dynamodb.conditions import Key

table = boto3.resource('dynamodb').Table(os.environ['TABLE'])
PLAIN = {'view', 'visit', 'use', 'pdf', 'csv', 'reset', 'pdf-failed'}
DETAIL = {'error': re.compile(r'[a-z0-9._-]{1,40}:\d{1,6}'),
          'missing': re.compile(r'/[A-Za-z0-9._/-]{0,80}'),
          'broken': re.compile(r'/[A-Za-z0-9._/-]{0,80}')}
PAGE = re.compile(r'[a-z0-9-]{1,40}\.html')
BOT = re.compile(r'bot|crawl|spider|headless|preview|monitor', re.I)
MAX_DAYS = 366


def respond(status, body=None):
    return {'statusCode': status, 'headers': {'content-type': 'application/json', 'cache-control': 'no-store'},
            'body': json.dumps(body) if body is not None else ''}


def slot_for(event, now):
    """The slot to add to, or None if the request isn't one the site's own pages would send."""
    headers = event.get('headers') or {}
    if headers.get('sec-fetch-site') != 'same-origin' or BOT.search(headers.get('user-agent', 'bot')):
        return None
    try:
        body = json.loads(event.get('body') or '')
        page, action, detail = body.get('page'), body.get('action'), body.get('detail')
    except (ValueError, AttributeError):
        return None
    if not isinstance(page, str) or not PAGE.fullmatch(page) or not isinstance(action, str):
        return None
    parts = [now.strftime('%dT%H'), page, action]
    if action in DETAIL:
        if not isinstance(detail, str) or not DETAIL[action].fullmatch(detail):
            return None
        parts.append(detail)
    elif action not in PLAIN:
        return None
    return '#'.join(parts)


def read(days, now):
    start = now - timedelta(days=days)
    rows, month = [], start.replace(day=1)
    while month <= now:
        name, args = month.strftime('%Y-%m'), {}
        while True:
            got = table.query(KeyConditionExpression=Key('month').eq(name), **args)
            for item in got['Items']:
                hour, page, action, *detail = item['slot'].split('#')
                at = f'{name}-{hour}:00Z'
                if at >= start.strftime('%Y-%m-%dT%H:00Z'):
                    rows.append([at, page, action, detail[0] if detail else '', int(item['n'])])
            if 'LastEvaluatedKey' not in got:
                break
            args = {'ExclusiveStartKey': got['LastEvaluatedKey']}
        month = (month + timedelta(days=32)).replace(day=1)
    return rows


def handler(event, _context, now=None):
    now = now or datetime.now(timezone.utc)
    if event.get('routeKey') == 'POST /api/count':
        slot = slot_for(event, now)
        if slot:
            table.update_item(Key={'month': now.strftime('%Y-%m'), 'slot': slot},
                              UpdateExpression='ADD n :one', ExpressionAttributeValues={':one': 1})
        return respond(204)
    if event.get('routeKey') == 'GET /api/stats':
        try:
            days = min(MAX_DAYS, max(1, int((event.get('queryStringParameters') or {}).get('days', 30))))
        except ValueError:
            return respond(400, {'error': 'days must be a number'})
        return respond(200, {'now': now.strftime('%Y-%m-%dT%H:%MZ'), 'days': days, 'rows': read(days, now)})
    return respond(404, {'error': 'not found'})
