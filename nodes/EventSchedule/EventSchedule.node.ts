import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { eventDescription } from './descriptions/event';
import { saleDescription } from './descriptions/sale';
import { scheduleDescription } from './descriptions/schedule';
import {
	getCategories,
	getSchedules,
	getSubSchedules,
	getTicketTypes,
	getVenues,
	searchEvents,
	searchSchedules,
} from './shared/lookups';
import { operations } from './shared/operations';
import { readableError } from './shared/transport';

export class EventSchedule implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Event Schedule',
		name: 'eventSchedule',
		icon: {
			light: 'file:../../icons/eventschedule.svg',
			dark: 'file:../../icons/eventschedule.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Create events, sell tickets and read sales in Event Schedule',
		defaults: { name: 'Event Schedule' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'eventScheduleApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Event', value: 'event' },
					{ name: 'Sale', value: 'sale' },
					{ name: 'Schedule', value: 'schedule' },
				],
				default: 'event',
			},
			...eventDescription,
			...saleDescription,
			...scheduleDescription,
		],
	};

	methods = {
		listSearch: { searchSchedules, searchEvents },
		loadOptions: { getCategories, getSchedules, getSubSchedules, getTicketTypes, getVenues },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				const answer = await operations[resource][operation].call(this, i);
				for (const json of Array.isArray(answer) ? answer : [answer]) {
					returnData.push({ json: json as IDataObject, pairedItem: { item: i } });
				}
			} catch (error) {
				const readable =
					error instanceof NodeOperationError ? error : readableError(this.getNode(), error, i);
				if (this.continueOnFail()) {
					returnData.push({ json: { error: readable.message }, pairedItem: { item: i } });
					continue;
				}
				throw readable;
			}
		}

		return [returnData];
	}
}
