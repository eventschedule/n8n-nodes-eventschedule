import type { INodeProperties } from 'n8n-workflow';

export const scheduleLocator = (
	displayOptions: INodeProperties['displayOptions'],
): INodeProperties => ({
	displayName: 'Schedule',
	name: 'schedule',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	displayOptions,
	description: 'The schedule to work on',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a schedule...',
			typeOptions: { searchListMethod: 'searchSchedules', searchable: true },
		},
		{
			displayName: 'By Subdomain',
			name: 'subdomain',
			type: 'string',
			placeholder: 'e.g. bluenote',
			hint: 'The first part of the address, as in bluenote.eventschedule.com',
		},
	],
});

export const getManyFields = (resource: string): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: [resource], operation: ['getAll'] } },
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: { show: { resource: [resource], operation: ['getAll'], returnAll: [false] } },
		description: 'Max number of results to return',
	},
];

export const simplifyField = (resource: string): INodeProperties => ({
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	displayOptions: { show: { resource: [resource], operation: ['get', 'getAll'] } },
	description: 'Whether to return a simplified version of the response instead of the raw data',
});
