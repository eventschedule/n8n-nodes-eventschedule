import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import transport from '../dist/nodes/EventSchedule/shared/transport.js';
import trigger from '../dist/nodes/EventScheduleTrigger/EventScheduleTrigger.node.js';
import webhook from '../dist/nodes/EventScheduleTrigger/webhook.js';

const URL = 'https://n8n.example.com/webhook/abc';
const { default: lifecycle } = new trigger.EventScheduleTrigger().webhookMethods;

/** The part of n8n a trigger talks to, over a list of webhooks that stands in for the API. */
function n8n({ stored = [], staticData = {}, events = ['sale.paid'], fail } = {}) {
	const calls = [];
	let next = stored.length + 1;
	const context = {
		stored,
		staticData,
		calls,
		getNode: () => ({ name: 'Event Schedule Trigger', type: 'x', typeVersion: 1 }),
		getNodeWebhookUrl: () => URL,
		getNodeParameter: () => events,
		getWorkflow: () => ({ name: 'Tell the door' }),
		getWorkflowStaticData: () => staticData,
		getCredentials: async () => ({ baseUrl: 'https://eventschedule.com/', apiKey: 'k' }),
		helpers: {
			async httpRequestWithAuthentication(name, { method, url, body }) {
				calls.push(`${method} ${url}`);
				if (fail?.[method]) {
					throw Object.assign(new Error('Request failed'), {
						response: { status: fail[method], data: fail.body },
					});
				}
				if (method === 'GET') return { data: stored };
				if (method === 'POST') {
					const made = { id: `w${next++}`, is_active: true, ...body };
					stored.push(made);
					return { data: { ...made, secret: 's3cret' } };
				}
				const at = stored.findIndex(({ id }) => url.endsWith(`/${id}`));
				if (at < 0) throw Object.assign(new Error('gone'), { response: { status: 404 } });
				stored.splice(at, 1);
				return { data: { message: 'deleted' } };
			},
		},
	};
	return context;
}

test('turning a workflow on and off leaves nothing behind', async () => {
	const app = n8n({ stored: [{ id: 'theirs', url: 'https://other.example.com', is_active: true }] });

	assert.equal(await lifecycle.checkExists.call(app), false);
	assert.equal(await lifecycle.create.call(app), true);
	assert.equal(app.staticData.webhookSecret, 's3cret');
	assert.deepEqual(app.stored[1].event_types, ['sale.paid']);
	assert.equal(app.stored[1].description, 'n8n: Tell the door');
	assert.equal(await lifecycle.checkExists.call(app), true);

	assert.equal(await lifecycle.delete.call(app), true);
	assert.deepEqual(app.stored.map(({ id }) => id), ['theirs']);
	assert.deepEqual(app.staticData, {});
	assert.ok(app.calls.every((call) => call.includes('https://eventschedule.com/api/webhooks')));
});

test('a webhook left by a run that was cut short is replaced, not doubled', async () => {
	const app = n8n({ stored: [{ id: 'old', url: URL, is_active: true, event_types: ['sale.paid'] }] });

	assert.equal(await lifecycle.checkExists.call(app), false);
	await lifecycle.create.call(app);
	assert.equal(app.stored.length, 1);
	assert.notEqual(app.stored[0].id, 'old');
});

test('a webhook that was disabled, or listens for something else, is made again', async () => {
	const mine = { id: 'w1', url: URL, is_active: true, event_types: ['sale.paid'] };
	const staticData = { webhookId: 'w1', webhookSecret: 's' };

	assert.equal(await lifecycle.checkExists.call(n8n({ stored: [mine], staticData })), true);
	for (const change of [{ is_active: false }, { event_types: ['sale.paid', 'sale.created'] }, { url: 'x' }]) {
		const app = n8n({ stored: [{ ...mine, ...change }], staticData });
		assert.equal(await lifecycle.checkExists.call(app), false, JSON.stringify(change));
	}
});

test('a webhook somebody already deleted in Event Schedule does not stop the workflow', async () => {
	const app = n8n({ staticData: { webhookId: 'w9', webhookSecret: 's' } });
	assert.equal(await lifecycle.delete.call(app), true);
	assert.deepEqual(app.staticData, {});
});

test('a refused address says what to do, in the words of the API', async () => {
	const app = n8n({
		fail: { POST: 422, body: { error: 'Validation failed', errors: { url: ['This URL is not allowed.'] } } },
	});
	await assert.rejects(lifecycle.create.call(app), (error) => {
		assert.match(error.message, /This URL is not allowed\./);
		assert.match(error.description, /WEBHOOK_URL/);
		return true;
	});
	assert.deepEqual(app.staticData, {});
});

test('no event type at all is refused, because to the API it means every type', async () => {
	const app = n8n({ events: [] });
	await assert.rejects(lifecycle.create.call(app), /Choose at least one/);
	assert.equal(app.calls.length, 0);
});

/** One delivery, as Event Schedule sends it. */
async function deliver(body, { signature, secret = 's3cret' } = {}) {
	const rawBody = Buffer.from(JSON.stringify(body));
	const sent = { status: null };
	const response = {
		status(code) { sent.status = code; return response; },
		send() { return response; },
		end() { return response; },
	};
	const answer = await new trigger.EventScheduleTrigger().webhook.call({
		getRequestObject: () => ({ rawBody }),
		getResponseObject: () => response,
		getHeaderData: () => ({
			'x-webhook-signature':
				signature ?? `sha256=${createHmac('sha256', 's3cret').update(rawBody).digest('hex')}`,
		}),
		getBodyData: () => body,
		getWorkflowStaticData: () => ({ webhookSecret: secret }),
		helpers: { returnJsonArray: (json) => [{ json }] },
	});
	return { ...answer, status: sent.status };
}

test('a signed delivery starts the workflow with the whole payload', async () => {
	const body = { event: 'sale.paid', timestamp: '2027-01-01T00:00:00+00:00', data: { id: 'a' } };
	assert.deepEqual((await deliver(body)).workflowData, [[{ json: body }]]);
});

test('a delivery nobody signed starts nothing', async () => {
	const body = { event: 'sale.paid', data: {} };
	for (const options of [{ signature: 'sha256=00' }, { signature: '' }, { secret: 'other' }, { secret: undefined, signature: 'x' }]) {
		const answer = await deliver(body, options);
		assert.equal(answer.workflowData, undefined);
		assert.equal(answer.status, 401);
	}
	assert.equal(webhook.isSigned(Buffer.from('{}'), 'sha256=x', undefined), false);
});

test('the Test button is answered and starts nothing', async () => {
	const answer = await deliver({ event: 'webhook.test', data: {} });
	assert.equal(answer.workflowData, undefined);
	assert.equal(answer.status, null);
});

test('the address of an install is taken with or without /api', () => {
	for (const given of ['https://a.test', 'https://a.test/', ' https://a.test/api ', 'https://a.test/api/']) {
		assert.equal(transport.apiUrl(given), 'https://a.test/api');
	}
	assert.equal(transport.apiUrl('https://a.test/public'), 'https://a.test/public/api');
});
