// Drives a real n8n, with this package installed in it, against a real Event Schedule install.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const { APP_DIR, API_KEY, APP_URL, APP_URL_FROM_N8N, N8N_URL } = process.env;
const PACKAGE = '@eventschedule/n8n-nodes-eventschedule';
const NODE = `${PACKAGE}.eventSchedule`;
const TRIGGER = `${PACKAGE}.eventScheduleTrigger`;
let cookie = '';

async function n8n(method, path, body) {
	const answer = await fetch(`${N8N_URL}/rest${path}`, {
		method,
		headers: { 'content-type': 'application/json', cookie, 'browser-id': 'e2e' },
		body: body && JSON.stringify(body),
	});
	const set = answer.headers.getSetCookie();
	if (set.length > 0) cookie = set.map((value) => value.split(';')[0]).join('; ');
	const text = await answer.text();
	assert.ok(answer.ok, `${method} ${path}: ${answer.status} ${text.slice(0, 1500)}`);
	return JSON.parse(text).data;
}

async function api(method, path, body) {
	const answer = await fetch(`${APP_URL}/api${path}`, {
		method,
		headers: { 'content-type': 'application/json', accept: 'application/json', 'x-api-key': API_KEY },
		body: body && JSON.stringify(body),
	});
	const text = await answer.text();
	assert.ok(answer.ok, `${method} /api${path}: ${answer.status} ${text.slice(0, 1500)}`);
	return JSON.parse(text).data;
}

const step = async (name, run) => {
	const result = await run();
	console.log(`ok - ${name}`);
	return result;
};
/** n8n answers that a workflow is on or off a moment before it is. */
async function until(what, check) {
	for (let i = 0; i < 60; i++) {
		const found = await check();
		if (found) return found;
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	assert.fail(`Waited 15 seconds for ${what}`);
}
const pick = (value) => ({ __rl: true, mode: 'list', value });

await n8n('POST', '/owner/setup', {
	email: 'owner@example.com', firstName: 'Test', lastName: 'Owner', password: 'Not-a-secret-1',
});
const type = 'eventScheduleApi';
const data = { apiKey: API_KEY, baseUrl: `${APP_URL_FROM_N8N}/` };
const credential = await n8n('POST', '/credentials', { name: 'Event Schedule', type, data });
const credentials = { [type]: { id: credential.id, name: 'Event Schedule' } };

await step('the credential test tells a good key from a bad one', async () => {
	const test = (apiKey) =>
		n8n('POST', '/credentials/test', {
			credentials: { id: credential.id, name: 'Event Schedule', type, data: { ...data, apiKey } },
		});
	assert.equal((await test(API_KEY)).status, 'OK');
	assert.equal((await test('wrong')).status, 'Error');
});

const schedule = await api('POST', '/schedules', { name: 'Blue Note', type: 'talent', timezone: 'America/New_York' });
const venue = await api('POST', '/schedules', { name: 'The Cellar', type: 'venue', address1: '1 Main St', timezone: 'America/New_York' });
await api('POST', `/schedules/${schedule.subdomain}/groups`, { name: 'Late Shows' });

async function activate(workflow) {
	const { id, versionId } = await n8n('POST', '/workflows', {
		settings: { executionOrder: 'v1', timezone: 'America/New_York' }, ...workflow,
	});
	await n8n('POST', `/workflows/${id}/activate`, { versionId });
	return id;
}

/** Run the node once with these parameters, in a workflow of its own, and return its items. */
async function run(parameters) {
	const path = randomUUID();
	const id = await activate({
		name: `run ${parameters.resource} ${parameters.operation}`,
		nodes: [
			{
				id: randomUUID(), name: 'Start', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: path,
				parameters: { path, responseMode: 'lastNode', responseData: 'allEntries' },
			},
			{
				id: randomUUID(), name: 'Event Schedule', type: NODE, typeVersion: 1, position: [200, 0],
				parameters, credentials, onError: 'continueRegularOutput',
			},
		],
		connections: { Start: { main: [[{ node: 'Event Schedule', type: 'main', index: 0 }]] } },
	});
	const answer = await until('the workflow to be on', async () => {
		const reply = await fetch(`${N8N_URL}/webhook/${path}`);
		return reply.status === 404 ? null : reply;
	});
	const text = await answer.text();
	assert.equal(answer.status, 200, text.slice(0, 1500));
	await n8n('POST', `/workflows/${id}/deactivate`, {});
	return JSON.parse(text);
}

const one = async (parameters) => {
	const items = await run(parameters);
	assert.equal(items.length, 1);
	assert.equal(items[0].error, undefined, JSON.stringify(items[0]));
	return items[0];
};

const lookup = { path: '', nodeTypeAndVersion: { name: NODE, version: 1 }, credentials };
const options = (methodName, currentNodeParameters = {}) =>
	n8n('POST', '/dynamic-node-parameters/options', { ...lookup, methodName, currentNodeParameters });

await step('the lists in the editor are filled from the account', async () => {
	const list = await n8n('POST', '/dynamic-node-parameters/resource-locator-results', {
		...lookup, methodName: 'searchSchedules', filter: 'Blue', currentNodeParameters: {},
	});
	assert.deepEqual(list.results.map(({ value }) => value), [schedule.subdomain]);

	const chosen = { schedule: pick(schedule.subdomain) };
	assert.ok((await options('getCategories', chosen)).length > 5);
	assert.ok((await options('getCategories')).length > 5);
	assert.deepEqual((await options('getSubSchedules', chosen)).map(({ name }) => name), ['Late Shows']);
	assert.deepEqual((await options('getVenues')).map(({ name }) => name), ['The Cellar']);
	assert.equal((await options('getSchedules')).length, 2);
});

const year = new Date().getUTCFullYear() + 1;
const [{ value: subSchedule }] = await options('getSubSchedules', { schedule: pick(schedule.subdomain) });

const created = await step('an event is created with its tickets, at the time on the workflow clock', async () => {
	const event = await one({
		resource: 'event', operation: 'create', schedule: pick(schedule.subdomain),
		name: 'Friday Night Jazz', startsAt: `${year}-07-16T19:30:00`,
		additionalFields: {
			description: 'Two sets.', duration: 2.5, status: 'published', venue_id: venue.id, schedule: subSchedule,
			payment_method: 'cash', ticket_currency_code: 'USD',
			tickets: { ticket: [{ type: 'General', price: 20, quantity: 50, description: '' }, { type: 'Front Row', price: 35.5, quantity: 10, description: 'Seats' }] },
		},
	});
	assert.equal(event.starts_at, `${year}-07-16 23:30:00`);
	assert.equal(event.duration, 2.5);
	assert.equal(event.venue_name, 'The Cellar');
	assert.equal(event.is_draft, false);
	assert.deepEqual(event.tickets.map(({ type: name, price }) => [name, Number(price)]).sort(), [['Front Row', 35.5], ['General', 20]]);
	return event;
});

await step('a draft stays a draft, and an update changes only what it names', async () => {
	const draft = await one({
		resource: 'event', operation: 'create', schedule: pick(schedule.subdomain),
		name: 'Not yet', startsAt: `${year}-01-16T19:30:00`, additionalFields: { status: 'draft' },
	});
	assert.equal(draft.is_draft, true);
	assert.equal(draft.starts_at, `${year}-01-17 00:30:00`);

	const updated = await one({
		resource: 'event', operation: 'update', event: pick(created.id),
		updateFields: { name: 'Friday Night Jazz, Late', short_description: 'With guests' },
	});
	assert.equal(updated.name, 'Friday Night Jazz, Late');
	assert.equal(updated.starts_at, created.starts_at);
	assert.equal(updated.venue_name, 'The Cellar');
	assert.equal(updated.tickets.length, 2);

	assert.deepEqual(await one({ resource: 'event', operation: 'delete', event: pick(draft.id) }), { deleted: true });
});

await step('create or update makes one event out of two runs', async () => {
	const parameters = {
		resource: 'event', operation: 'upsert', schedule: pick(schedule.subdomain), externalId: 'row-7',
		name: 'From a sheet', startsAt: `${year}-08-01T20:00:00Z`, additionalFields: {},
	};
	const first = await one(parameters);
	const second = await one({ ...parameters, name: 'From a sheet, edited' });
	assert.equal(second.id, first.id);
	assert.equal(second.name, 'From a sheet, edited');
	assert.equal(second.starts_at, `${year}-08-01 20:00:00`);
});

await step('events are listed, filtered and simplified', async () => {
	const list = (extra) => run({ resource: 'event', operation: 'getAll', returnAll: true, filters: {}, simplify: true, ...extra });
	assert.equal((await list()).length, 2);
	assert.equal((await list({ returnAll: false, limit: 1 })).length, 1);
	assert.deepEqual((await list({ filters: { external_id: 'row-7' } })).map(({ name }) => name), ['From a sheet, edited']);
	assert.deepEqual((await list({ filters: { starts_after: `${year}-07-20T00:00:00`, subdomain: schedule.subdomain, is_cancelled: false } })).length, 1);
	assert.equal(Object.keys((await list())[0]).length, 10);

	const raw = await one({ resource: 'event', operation: 'get', event: pick(created.id), simplify: false });
	assert.equal(raw.description, 'Two sets.');
});

const sale = await step('a sale is created and marked as paid', async () => {
	const types = await options('getTicketTypes', { resource: 'sale', operation: 'create', event: pick(created.id) });
	const typeOf = (wanted) => types.find(({ name }) => name === wanted).value;
	assert.equal(types.length, 2);

	const made = await one({
		resource: 'sale', operation: 'create', event: pick(created.id), name: 'Nathan Smith', email: 'nathan@example.com',
		tickets: { ticket: [{ type: typeOf('General'), quantity: 2 }, { type: typeOf('Front Row'), quantity: 1 }] }, additionalFields: {},
	});
	assert.equal(made.status, 'unpaid');
	assert.equal(Number(made.payment_amount), 75.5);

	const paid = await one({ resource: 'sale', operation: 'markPaid', saleId: made.id });
	assert.equal(paid.status, 'paid');

	const found = await run({ resource: 'sale', operation: 'getAll', returnAll: true, simplify: true, filters: { email: 'nathan@example.com', status: 'paid' } });
	assert.deepEqual(found.map(({ id, total_quantity }) => [id, total_quantity]), [[made.id, 3]]);
	return made;
});

await step('what the API refuses is said in its own words', async () => {
	const [refused] = await run({ resource: 'event', operation: 'delete', event: pick(created.id) });
	assert.match(refused.error, /has sales and cannot be deleted/);
	const [missing] = await run({ resource: 'sale', operation: 'get', saleId: 'nothing-here', simplify: true });
	assert.match(missing.error, /not found/i);
	const [date] = await run({ resource: 'event', operation: 'update', event: pick(created.id), updateFields: { startsAt: 'next week' } });
	assert.match(date.error, /'Starts At' is not a date/);
});

await step('schedules are read', async () => {
	assert.equal((await run({ resource: 'schedule', operation: 'getAll', returnAll: true, simplify: true })).length, 2);
	assert.equal((await one({ resource: 'schedule', operation: 'get', schedule: pick(venue.subdomain), simplify: true })).name, 'The Cellar');
});

await step('the trigger adds its webhook, runs on a signed delivery only, and cleans up', async () => {
	const id = await activate({
		name: 'Tell the door',
		nodes: [{
			id: randomUUID(), name: 'Event Schedule Trigger', type: TRIGGER, typeVersion: 1, position: [0, 0], webhookId: randomUUID(),
			parameters: { events: ['sale.paid', 'event.requested'] }, credentials,
		}],
		connections: {},
	});
	const webhook = await until('the webhook', async () => (await api('GET', '/webhooks'))[0]);
	assert.deepEqual(webhook.event_types.sort(), ['event.requested', 'sale.paid']);
	assert.equal(webhook.description, 'n8n: Tell the door');

	const real = JSON.parse(execFileSync('php', [new URL('app.php', import.meta.url).pathname, 'deliver', sale.id], { cwd: APP_DIR, encoding: 'utf8' }));
	assert.equal(real.url, webhook.url);
	const send = async (body, signature) => {
		const { status } = await fetch(N8N_URL + new URL(real.url).pathname, {
			method: 'POST', body,
			headers: { 'content-type': 'application/json', 'x-webhook-event': 'sale.paid', ...(signature ? { 'x-webhook-signature': signature } : {}) },
		});
		return status;
	};
	const executions = async () => (await n8n('GET', `/executions?filter=${encodeURIComponent(JSON.stringify({ workflowId: id }))}`)).results;

	const signature = real.headers['X-Webhook-Signature'];
	assert.equal(await send(real.body.replace('nathan@', 'mallory@'), signature), 401);
	assert.equal(await send(real.body), 401);
	assert.equal(await send(real.body, signature), 200);

	const runs = await until('the run', async () => {
		const found = await executions();
		return found.length > 0 && found.every(({ status }) => status === 'success') ? found : null;
	});
	assert.equal(runs.length, 1, JSON.stringify(runs));
	const { data: output } = await n8n('GET', `/executions/${runs[0].id}`);
	assert.ok(output.includes(sale.id) && output.includes('Nathan Smith'), 'the sale is not in the output');

	await n8n('POST', `/workflows/${id}/deactivate`, {});
	await until('the webhook to go', async () => (await api('GET', '/webhooks')).length === 0);
});

await step('an event is cancelled and keeps its page', async () => {
	const cancelled = await one({ resource: 'event', operation: 'cancel', event: pick(created.id), additionalFields: { notify_attendees: false } });
	assert.equal(cancelled.is_cancelled, true);
});
console.log('All steps passed');
