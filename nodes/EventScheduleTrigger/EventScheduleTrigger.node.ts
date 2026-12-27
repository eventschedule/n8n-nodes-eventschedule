import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';
import { apiRequest, failureStatus, readableError } from '../EventSchedule/shared/transport';
import { hasTypes, isSigned } from './webhook';

interface Listed {
	id: string;
	url: string;
	is_active: boolean;
	event_types: string[];
}

const byId = (id: unknown) => `/webhooks/${encodeURIComponent(String(id))}`;

async function listed(context: IHookFunctions): Promise<Listed[]> {
	const { data } = await apiRequest.call(context, 'GET', '/webhooks');
	return data as unknown as Listed[];
}

/** Take a webhook away. One that is gone already is what was asked for. */
async function remove(context: IHookFunctions, id: unknown): Promise<void> {
	try {
		await apiRequest.call(context, 'DELETE', byId(id));
	} catch (error) {
		if (failureStatus(error) !== 404) {
			throw new NodeApiError(context.getNode(), error as JsonObject);
		}
	}
}

export class EventScheduleTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Event Schedule Trigger',
		name: 'eventScheduleTrigger',
		icon: {
			light: 'file:../../icons/eventschedule.svg',
			dark: 'file:../../icons/eventschedule.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Start a workflow when something happens in Event Schedule',
		defaults: { name: 'Event Schedule Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'eventScheduleApi', required: true }],
		webhooks: [
			{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
		],
		properties: [
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['sale.paid'],
				description: 'What starts the workflow',
				options: [
					{
						name: 'Attendee Checked In',
						value: 'ticket.scanned',
						description: 'A ticket was scanned at the door',
					},
					{
						name: 'Event Cancelled',
						value: 'event.cancelled',
						description: 'An event was called off',
					},
					{
						name: 'Event Deleted',
						value: 'event.deleted',
						description: 'A published event was deleted',
					},
					{
						name: 'Event Published',
						value: 'event.created',
						description: 'An event was added, or a draft was published',
					},
					{
						name: 'Event Requested',
						value: 'event.requested',
						description: 'Somebody asked for an event to be listed on your schedule',
					},
					{
						name: 'Event Updated',
						value: 'event.updated',
						description: 'A published event was saved',
					},
					{
						name: 'Feedback Submitted',
						value: 'feedback.submitted',
						description: 'An attendee rated an event',
					},
					{
						name: 'Installment Failed',
						value: 'installment.failed',
						description: 'A payment of an installment plan could not be collected',
					},
					{
						name: 'Installment Paid',
						value: 'installment.paid',
						description: 'A payment of an installment plan was collected',
					},
					{
						name: 'New Follower',
						value: 'follower.created',
						description: 'Somebody followed your schedule',
					},
					{
						name: 'New Subscriber',
						value: 'subscriber.confirmed',
						description: 'Somebody joined the email list of your schedule',
					},
					{
						name: 'Pass Booking Cancelled',
						value: 'ticket.booking_cancelled',
						description: 'A pass holder gave up a place',
					},
					{
						name: 'Pass Booking Created',
						value: 'ticket.booked',
						description: 'A pass holder reserved a place',
					},
					{
						name: 'Sale Cancelled',
						value: 'sale.cancelled',
						description: 'A sale was cancelled',
					},
					{
						name: 'Sale Created',
						value: 'sale.created',
						description: 'An order or a sign-up came in, paid or not',
					},
					{
						name: 'Sale Paid',
						value: 'sale.paid',
						description: 'A sale was paid, or was free',
					},
					{
						name: 'Sale Refunded',
						value: 'sale.refunded',
						description: 'A sale was refunded in full',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const { webhookId, webhookSecret } = this.getWorkflowStaticData('node');
				// The secret is told once, so a webhook without one is made again by create().
				if (!webhookId || !webhookSecret) return false;

				const url = this.getNodeWebhookUrl('default');
				const types = this.getNodeParameter('events') as string[];

				return (await listed(this)).some(
					(webhook) =>
						webhook.id === webhookId &&
						webhook.url === url &&
						webhook.is_active &&
						hasTypes(webhook, types),
				);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const types = this.getNodeParameter('events') as string[];
				// No types means every type to the API, the ones added later too.
				if (types.length === 0) {
					throw new NodeOperationError(
						this.getNode(),
						"Choose at least one value for 'Trigger On'",
					);
				}

				try {
					// This address is this node's alone, so what is still there was left by a run that
					// was cut short, and would send everything twice.
					for (const webhook of await listed(this)) {
						if (webhook.url === url) await remove(this, webhook.id);
					}

					const { data } = await apiRequest.call(this, 'POST', '/webhooks', {
						body: {
							url,
							event_types: types,
							description: `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 255),
						},
					});
					const { id, secret } = data as IDataObject;
					const staticData = this.getWorkflowStaticData('node');
					staticData.webhookId = id;
					staticData.webhookSecret = secret;
				} catch (error) {
					const readable = readableError(this.getNode(), error);
					const status = failureStatus(error);
					if (status === 422) {
						readable.description =
							'Event Schedule sends to public addresses only. If n8n runs on your own computer or network, give it a public address and set WEBHOOK_URL to it.';
					} else if (status === 404) {
						readable.description =
							"The trigger needs Event Schedule 1.0.160 or later. Check the version of your install, and the 'Base URL' of the credential.";
					}
					throw readable;
				}

				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (staticData.webhookId) await remove(this, staticData.webhookId);

				delete staticData.webhookId;
				delete staticData.webhookSecret;

				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const { webhookSecret } = this.getWorkflowStaticData('node');

		if (!isSigned(request.rawBody, this.getHeaderData()['x-webhook-signature'], webhookSecret)) {
			this.getResponseObject().status(401).send('The signature does not match').end();
			return { noWebhookResponse: true };
		}

		const body = this.getBodyData();
		// What the Test button in Event Schedule sends: it asks for an answer, not for a run.
		if (body.event === 'webhook.test') return { webhookResponse: 'OK' };

		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
