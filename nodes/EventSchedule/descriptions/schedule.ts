import type { INodeProperties } from 'n8n-workflow';
import { getManyFields, scheduleLocator, simplifyField } from './common';

export const scheduleDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['schedule'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a schedule',
				description: 'Retrieve a schedule',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many schedules',
				description: 'Retrieve a list of the schedules you run',
			},
		],
		default: 'getAll',
	},
	scheduleLocator({ show: { resource: ['schedule'], operation: ['get'] } }),
	...getManyFields('schedule'),
	simplifyField('schedule'),
];
