import type { INodeProperties } from 'n8n-workflow';
import { getManyFields, simplifyField } from './common';
import { eventLocator } from './event';

const onSale = (...operation: string[]) => ({ show: { resource: ['sale'], operation } });

export const saleDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['sale'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel a sale',
				description: 'Cancel a sale. No money is sent back.',
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create a sale',
				description: 'Create a new sale. One with a price starts out unpaid.',
			},
			{ name: 'Get', value: 'get', action: 'Get a sale', description: 'Retrieve a sale' },
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many sales',
				description: 'Retrieve a list of sales',
			},
			{
				name: 'Mark as Paid',
				value: 'markPaid',
				action: 'Mark a sale as paid',
				description: 'Record that an unpaid sale was paid for',
			},
		],
		default: 'getAll',
	},

	{
		displayName: 'Sale ID',
		name: 'saleId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: onSale('get', 'markPaid', 'cancel'),
		placeholder: 'e.g. MTAwMDAx',
		description: 'The ID of the sale, as the trigger and the other sale operations return it',
	},

	eventLocator(onSale('create')),
	{
		displayName: 'Buyer Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		displayOptions: onSale('create'),
		placeholder: 'e.g. Nathan Smith',
		description: 'Who the tickets are for',
	},
	{
		displayName: 'Buyer Email',
		name: 'email',
		type: 'string',
		default: '',
		required: true,
		displayOptions: onSale('create'),
		placeholder: 'e.g. nathan@example.com',
		description: 'The address the tickets go to',
	},
	{
		displayName: 'Tickets',
		name: 'tickets',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Ticket',
		default: { ticket: [{ type: '', quantity: 1 }] },
		required: true,
		displayOptions: onSale('create'),
		description: 'Which tickets, and how many of each',
		options: [
			{
				displayName: 'Ticket',
				name: 'ticket',
				values: [
					{
						displayName: 'Ticket Type Name or ID',
						name: 'type',
						type: 'options',
						typeOptions: {
							loadOptionsMethod: 'getTicketTypes',
							loadOptionsDependsOn: ['event.value'],
						},
						default: '',
						description:
							'One of the ticket types of the event. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{
						displayName: 'Quantity',
						name: 'quantity',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 1,
						description: 'How many tickets of this type',
					},
				],
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: onSale('create'),
		options: [
			{
				displayName: 'Event Date',
				name: 'event_date',
				type: 'dateTime',
				default: '',
				description:
					'Which date of a recurring event the tickets are for. Left out, it is the first one.',
			},
		],
	},

	...getManyFields('sale'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: onSale('getAll'),
		options: [
			{
				displayName: 'Buyer Email',
				name: 'email',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
				description: 'Return the sales to this address',
			},
			{
				displayName: 'Event Date',
				name: 'event_date',
				type: 'dateTime',
				default: '',
				description: 'Return sales for this day of the event',
			},
			{
				displayName: 'Event ID',
				name: 'event_id',
				type: 'string',
				default: '',
				description: 'Return the sales of one event',
			},
			{
				displayName: 'Payment Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Cancelled', value: 'cancelled' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Paid', value: 'paid' },
					{ name: 'Refunded', value: 'refunded' },
					{ name: 'Unpaid', value: 'unpaid' },
				],
				default: 'paid',
				description: 'Return the sales in this state',
			},
			{
				displayName: 'Schedule Name or ID',
				name: 'subdomain',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getSchedules' },
				default: '',
				description:
					'Return the sales of one schedule. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	},
	simplifyField('sale'),
];
