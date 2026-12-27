import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import transport from '../dist/nodes/EventSchedule/shared/transport.js';

// The copy the built node itself loads.
const { NodeApiError } = createRequire(import.meta.url)('n8n-workflow');
const { apiUrl, failureText, readableError } = transport;
const node = { id: '1', name: 'Event Schedule', type: 'x', typeVersion: 1, position: [0, 0], parameters: {} };
const refused = (status, data) =>
	Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data } });

test('what the API said is what the node says, also when n8n wrapped the error first', () => {
	const error = refused(422, { error: 'This event has sales and cannot be deleted.' });
	for (const given of [error, new NodeApiError(node, error)]) {
		const readable = readableError(node, given, 2);
		assert.equal(readable.message, 'This event has sales and cannot be deleted.');
		assert.equal(readable.httpCode, '422');
		assert.equal(readable.context.itemIndex, 2);
	}
});

test('a status we know comes with what to do about it', () => {
	const readable = readableError(node, new NodeApiError(node, refused(401, { error: 'Invalid API key' })));
	assert.equal(readable.message, 'Invalid API key');
	assert.match(readable.description, /Check the API key/);
});

test('every message of a refused form is told, and the address is found with or without /api', () => {
	assert.equal(failureText({ error: 'No', errors: { a: ['One.'], b: ['Two.'] } }), 'One. Two.');
	assert.equal(failureText('<html>'), null);
	assert.equal(apiUrl(' https://events.example.com/api/ '), 'https://events.example.com/api');
});
