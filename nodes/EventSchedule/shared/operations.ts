import { NodeOperationError, type IDataObject, type IExecuteFunctions } from 'n8n-workflow';
import { toDay, toUtc } from './dates';
import { apiRequest, apiRequestAll } from './transport';

type Operation = (this: IExecuteFunctions, item: number) => Promise<IDataObject | IDataObject[]>;

/** The fields a simplified answer keeps, by resource. */
const SIMPLE: Record<string, string[]> = {
	event: [
		'id',
		'name',
		'url',
		'starts_at',
		'ends_at',
		'venue_name',
		'short_description',
		'is_draft',
		'is_cancelled',
		'external_id',
	],
	sale: [
		'id',
		'event_id',
		'event_name',
		'event_date',
		'name',
		'email',
		'status',
		'payment_amount',
		'total_quantity',
		'created_at',
	],
	schedule: ['id', 'subdomain', 'name', 'url', 'type', 'timezone', 'email', 'city', 'country_code'],
};

function simplify(resource: string, row: IDataObject): IDataObject {
	return Object.fromEntries(SIMPLE[resource].map((field) => [field, row[field] ?? null]));
}

function locator(context: IExecuteFunctions, parameter: string, item: number): string {
	const value = String(
		context.getNodeParameter(parameter, item, '', { extractValue: true }) ?? '',
	).trim();
	if (!value) {
		throw new NodeOperationError(
			context.getNode(),
			`Choose a value for '${parameter === 'schedule' ? 'Schedule' : 'Event'}' [Item ${item}]`,
			{ itemIndex: item },
		);
	}
	return encodeURIComponent(value);
}

function moment(context: IExecuteFunctions, label: string, value: unknown, item: number): string {
	const utc = toUtc(value, context.getTimezone());
	if (utc === null) {
		throw new NodeOperationError(
			context.getNode(),
			`The value of '${label}' is not a date and time [Item ${item}]`,
			{ description: 'Use a value such as 2027-03-14 19:30', itemIndex: item },
		);
	}
	return utc;
}

function day(context: IExecuteFunctions, label: string, value: unknown, item: number): string {
	const date = toDay(value);
	if (date === null) {
		throw new NodeOperationError(
			context.getNode(),
			`The value of '${label}' is not a date [Item ${item}]`,
			{ description: 'Use a value such as 2027-03-14', itemIndex: item },
		);
	}
	return date;
}

/** The body of an event, from the fields as the node names them. */
export function eventBody(
	context: IExecuteFunctions,
	fields: IDataObject,
	item: number,
): IDataObject {
	const { startsAt, status, tickets, externalId, category_id, venue_id, schedule, ...body } =
		fields;
	const rows = (tickets as { ticket?: IDataObject[] } | undefined)?.ticket ?? [];

	if (startsAt) body.starts_at = moment(context, 'Starts At', startsAt, item);
	if (status) body.is_draft = status === 'draft';
	if (externalId) body.external_id = externalId;
	// A list with nothing chosen is not a value to send.
	if (category_id) body.category_id = category_id;
	if (venue_id) body.venue_id = venue_id;
	if (schedule) body.schedule = schedule;
	if (rows.length > 0) {
		body.tickets_enabled = true;
		body.tickets = rows;
	}

	return body;
}

function filters(context: IExecuteFunctions, item: number): IDataObject {
	const chosen = context.getNodeParameter('filters', item, {}) as IDataObject;
	const labels: Record<string, string> = {
		starts_after: 'Starts After',
		starts_before: 'Starts Before',
		event_date: 'Event Date',
	};

	return Object.fromEntries(
		Object.entries(chosen)
			.filter(([, value]) => value !== '' && value !== null && value !== undefined)
			.map(([field, value]) => {
				if (labels[field]) return [field, day(context, labels[field], value, item)];
				// A query string says true and false as 1 and 0.
				return [field, typeof value === 'boolean' ? Number(value) : value];
			}),
	);
}

const one = async (
	context: IExecuteFunctions,
	...request: Parameters<typeof apiRequest>
): Promise<IDataObject> => (await apiRequest.apply(context, request)).data as IDataObject;

function getMany(resource: string, path: string): Operation {
	return async function (item) {
		const all = this.getNodeParameter('returnAll', item) as boolean;
		const limit = all ? Infinity : (this.getNodeParameter('limit', item) as number);
		const rows = await apiRequestAll.call(this, path, filters(this, item), limit);

		return this.getNodeParameter('simplify', item)
			? rows.map((row) => simplify(resource, row))
			: rows;
	};
}

function getOne(resource: string, path: (context: IExecuteFunctions, item: number) => string): Operation {
	return async function (item) {
		const row = await one(this, 'GET', path(this, item));
		return this.getNodeParameter('simplify', item) ? simplify(resource, row) : row;
	};
}

const eventPath = (context: IExecuteFunctions, item: number) =>
	`/events/${locator(context, 'event', item)}`;
const salePath = (context: IExecuteFunctions, item: number) =>
	`/sales/${encodeURIComponent(String(context.getNodeParameter('saleId', item)).trim())}`;

function saveNewEvent(upsert: boolean): Operation {
	return async function (item) {
		const fields = this.getNodeParameter('additionalFields', item, {}) as IDataObject;
		const body = eventBody(
			this,
			{
				...fields,
				name: this.getNodeParameter('name', item),
				startsAt: this.getNodeParameter('startsAt', item),
				...(upsert ? { externalId: this.getNodeParameter('externalId', item) } : {}),
			} as IDataObject,
			item,
		);

		return await one(this, 'POST', `/events/${locator(this, 'schedule', item)}`, {
			body: upsert ? { ...body, upsert: true } : body,
		});
	};
}

function saleAction(action: string): Operation {
	return async function (item) {
		return await one(this, 'PUT', salePath(this, item), { body: { action } });
	};
}

export const operations: Record<string, Record<string, Operation>> = {
	event: {
		create: saveNewEvent(false),
		upsert: saveNewEvent(true),
		get: getOne('event', eventPath),
		getAll: getMany('event', '/events'),
		async update(item) {
			const fields = this.getNodeParameter('updateFields', item, {}) as IDataObject;
			if (Object.keys(fields).length === 0) {
				throw new NodeOperationError(
					this.getNode(),
					`Add at least one field under 'Update Fields' [Item ${item}]`,
					{ itemIndex: item },
				);
			}
			return await one(this, 'PUT', eventPath(this, item), {
				body: eventBody(this, fields, item),
			});
		},
		async cancel(item) {
			return await one(this, 'POST', `${eventPath(this, item)}/cancel`, {
				body: this.getNodeParameter('additionalFields', item, {}) as IDataObject,
			});
		},
		async delete(item) {
			await one(this, 'DELETE', eventPath(this, item));
			return { deleted: true };
		},
	},
	sale: {
		async create(item) {
			const chosen = this.getNodeParameter('tickets', item, {}) as { ticket?: IDataObject[] };
			const { event_date } = this.getNodeParameter('additionalFields', item, {}) as IDataObject;
			const tickets: Record<string, number> = {};
			for (const { type, quantity } of chosen.ticket ?? []) {
				if (type) tickets[String(type)] = (tickets[String(type)] ?? 0) + Number(quantity);
			}
			if (Object.keys(tickets).length === 0) {
				throw new NodeOperationError(
					this.getNode(),
					`Choose at least one ticket type under 'Tickets' [Item ${item}]`,
					{ itemIndex: item },
				);
			}

			return await one(this, 'POST', '/sales', {
				body: {
					event_id: decodeURIComponent(locator(this, 'event', item)),
					name: this.getNodeParameter('name', item) as string,
					email: this.getNodeParameter('email', item) as string,
					tickets,
					...(event_date ? { event_date: day(this, 'Event Date', event_date, item) } : {}),
				},
			});
		},
		get: getOne('sale', salePath),
		getAll: getMany('sale', '/sales'),
		markPaid: saleAction('mark_paid'),
		cancel: saleAction('cancel'),
	},
	schedule: {
		get: getOne(
			'schedule',
			(context, item) => `/schedules/${locator(context, 'schedule', item)}`,
		),
		getAll: getMany('schedule', '/schedules'),
	},
};
