import type { INodeProperties } from 'n8n-workflow';
import { getManyFields, scheduleLocator, simplifyField } from './common';

const onEvent = (...operation: string[]) => ({ show: { resource: ['event'], operation } });

export const eventLocator = (displayOptions: INodeProperties['displayOptions']): INodeProperties => ({
	displayName: 'Event',
	name: 'event',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	displayOptions,
	description: 'The event to work on',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select an event...',
			typeOptions: { searchListMethod: 'searchEvents', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. MTAwMDAx',
		},
	],
});

const startsAtDescription =
	"When the event starts. A time that names no time zone is read in the workflow's own time zone.";

const name: INodeProperties = {
	displayName: 'Name',
	name: 'name',
	type: 'string',
	default: '',
	placeholder: 'e.g. Friday Night Jazz',
	description: 'The name of the event',
};

const startsAt: INodeProperties = {
	displayName: 'Starts At',
	name: 'startsAt',
	type: 'dateTime',
	default: '',
	description: startsAtDescription,
};

const externalId: INodeProperties = {
	displayName: 'External ID',
	name: 'externalId',
	type: 'string',
	default: '',
	placeholder: 'e.g. booking-1042',
	description:
		'The ID your own system knows this event by. A schedule can have it on one event only.',
};

/** What can be set on an event whether it is new or not. */
const details: INodeProperties[] = [
	{
		displayName: 'Category Name or ID',
		name: 'category_id',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCategories' },
		default: '',
		description:
			'The kind of event. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Description',
		name: 'description',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'The full text of the event page. Markdown works.',
	},
	{
		displayName: 'Duration (Hours)',
		name: 'duration',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 2 },
		default: 2,
		description: 'How long the event is, in hours',
	},
	{
		displayName: 'Flyer Image URL',
		name: 'flyer_image_url',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com/flyer.jpg',
		description: 'The public address of a picture, which Event Schedule copies as the flyer',
	},
	{
		displayName: 'Free Registration',
		name: 'rsvp_enabled',
		type: 'boolean',
		default: true,
		description: 'Whether people can sign up for free, with a name and an email address',
	},
	{
		displayName: 'Registration Limit',
		name: 'rsvp_limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'The most people who can sign up for one date',
	},
	{
		displayName: 'Registration URL',
		name: 'registration_url',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com/tickets',
		description: 'Where people get tickets, when they are sold somewhere else',
	},
	{
		displayName: 'Short Description',
		name: 'short_description',
		type: 'string',
		default: '',
		description: 'One or two sentences for lists and link previews',
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		options: [
			{ name: 'Draft', value: 'draft', description: 'Only the team sees it' },
			{ name: 'Published', value: 'published', description: 'Everybody sees it' },
		],
		default: 'published',
		description: "Who can see the event. A new event left without one follows the schedule's setting.",
	},
	{
		displayName: 'Venue Name or ID',
		name: 'venue_id',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getVenues' },
		default: '',
		description:
			'One of the venue schedules you run. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Website',
		name: 'event_url',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com/stream',
		description: 'The address of an online event',
	},
];

const subSchedule: INodeProperties = {
	displayName: 'Sub-Schedule Name or ID',
	name: 'schedule',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getSubSchedules' },
	default: '',
	description:
		'The part of the schedule to put the event in. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const tickets: INodeProperties[] = [
	{
		displayName: 'Payment Method',
		name: 'payment_method',
		type: 'options',
		options: [
			{ name: 'Cash', value: 'cash' },
			{ name: 'Invoice Ninja', value: 'invoiceninja' },
			{ name: 'Manual', value: 'manual' },
			{ name: 'PayFast', value: 'payfast' },
			{ name: 'Payment URL', value: 'payment_url' },
			{ name: 'PayPal', value: 'paypal' },
			{ name: 'Razorpay', value: 'razorpay' },
			{ name: 'Stripe', value: 'stripe' },
		],
		default: 'stripe',
		description: 'How tickets are paid for. It has to be set up in Event Schedule first.',
	},
	{
		displayName: 'Ticket Currency',
		name: 'ticket_currency_code',
		type: 'string',
		default: 'USD',
		placeholder: 'e.g. EUR',
		description: 'The three-letter code of the currency the prices are in',
	},
	{
		displayName: 'Tickets',
		name: 'tickets',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Ticket Type',
		default: {},
		description: 'The ticket types to sell. Adding one turns ticket sales on.',
		options: [
			{
				displayName: 'Ticket Type',
				name: 'ticket',
				values: [
					{
						displayName: 'Name',
						name: 'type',
						type: 'string',
						default: '',
						required: true,
						placeholder: 'e.g. General Admission',
						description: 'The name of the ticket type',
					},
					{
						displayName: 'Price',
						name: 'price',
						type: 'number',
						typeOptions: { minValue: 0, numberPrecision: 2 },
						default: 0,
						description: 'The price of one ticket, or 0 for a free one',
					},
					{
						displayName: 'Quantity',
						name: 'quantity',
						type: 'number',
						typeOptions: { minValue: 0 },
						default: 0,
						description: 'How many there are, or 0 for no limit',
					},
					{
						displayName: 'Description',
						name: 'description',
						type: 'string',
						default: '',
						description: 'What the ticket includes',
					},
				],
			},
		],
	},
];

const byLabel = (a: INodeProperties, b: INodeProperties) =>
	a.displayName.localeCompare(b.displayName);

export const eventDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['event'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel an event',
				description: 'Call an event off but keep its page and its sales',
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create an event',
				description: 'Create a new event on a schedule',
			},
			{
				name: 'Create or Update',
				value: 'upsert',
				action: 'Create or update an event',
				description: 'Create a new event, or update the current one if it already exists (upsert)',
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete an event',
				description: 'Delete an event that has no sales',
			},
			{ name: 'Get', value: 'get', action: 'Get an event', description: 'Retrieve an event' },
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many events',
				description: 'Retrieve a list of events',
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update an event',
				description: 'Change some fields of an event and keep the rest',
			},
		],
		default: 'create',
	},

	scheduleLocator(onEvent('create', 'upsert')),
	eventLocator(onEvent('get', 'update', 'cancel', 'delete')),
	{
		...externalId,
		required: true,
		displayOptions: onEvent('upsert'),
		description:
			'The ID your own system knows this event by. The event that already has it is updated; otherwise a new one is made.',
	},
	{ ...name, required: true, displayOptions: onEvent('create', 'upsert') },
	{ ...startsAt, required: true, displayOptions: onEvent('create', 'upsert') },
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: onEvent('create'),
		options: [...details, externalId, subSchedule, ...tickets].sort(byLabel),
	},
	{
		// No tickets here: a list sent for an event that exists replaces the types it already sells.
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: onEvent('upsert'),
		options: [...details, subSchedule].sort(byLabel),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: onEvent('update'),
		options: [...details, externalId, name, startsAt].sort(byLabel),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: onEvent('cancel'),
		options: [
			{
				displayName: 'Message',
				name: 'message',
				type: 'string',
				typeOptions: { rows: 2 },
				default: '',
				description: 'A note for the email, up to 280 characters',
			},
			{
				displayName: 'Notify Attendees',
				name: 'notify_attendees',
				type: 'boolean',
				default: true,
				description: 'Whether to email the people who bought a ticket or signed up',
			},
		],
	},

	...getManyFields('event'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: onEvent('getAll'),
		options: [
			{
				displayName: 'Cancelled',
				name: 'is_cancelled',
				type: 'boolean',
				default: false,
				description: 'Whether to return only cancelled events, or only the ones that are not',
			},
			{
				displayName: 'External ID',
				name: 'external_id',
				type: 'string',
				default: '',
				description: 'Return the event your own system knows by this ID',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'Return events with this text in their name',
			},
			{
				displayName: 'Schedule Name or ID',
				name: 'subdomain',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getSchedules' },
				default: '',
				description:
					'Return the events of one schedule. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Starts After',
				name: 'starts_after',
				type: 'dateTime',
				default: '',
				description: 'Return events that start on this day or later',
			},
			{
				displayName: 'Starts Before',
				name: 'starts_before',
				type: 'dateTime',
				default: '',
				description: 'Return events that start on this day or earlier',
			},
		],
	},
	simplifyField('event'),
];
