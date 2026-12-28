import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const template = fs.readFileSync('deploy/template.yaml', 'utf8');
const code = template.split('FunctionCode: !Sub |\n')[1].split('\n\n')[0];
const load = (domain, hash) => new Function('require', code.replaceAll('${DomainName}', domain).replaceAll('${PasswordHash}', hash) + '\nreturn handler;')(createRequire(import.meta.url));
const req = (host, uri = '/', authorization) => ({ request: { uri, headers: { host: { value: host }, ...(authorization && { authorization: { value: authorization } }) } } });
const basic = (s) => 'Basic ' + Buffer.from(s).toString('base64');

test('the public site serves pages without a password and sends www to the main name', () => {
  const h = load('example.com', '');
  assert.equal(h(req('example.com')).uri, '/index.html');
  assert.equal(h(req('example.com', '/car.html')).uri, '/car.html');
  const r = h(req('www.example.com', '/car.html'));
  assert.equal(r.statusCode, 301);
  assert.equal(r.headers.location.value, 'https://example.com/car.html');
});

test('the preview needs the right password on every file', () => {
  const h = load('p.example.com', createHash('sha256').update(basic('preview:right')).digest('hex'));
  for (const uri of ['/', '/index.html', '/js/calc.js']) {
    assert.equal(h(req('p.example.com', uri)).statusCode, 401);
    assert.equal(h(req('p.example.com', uri, basic('preview:wrong'))).statusCode, 401);
    assert.equal(h(req('p.example.com', uri, basic('preview:right'))).statusCode, undefined);
  }
});
