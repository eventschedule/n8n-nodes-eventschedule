# @eventschedule/n8n-nodes-eventschedule

This is an n8n community node. It lets you use [Event Schedule](https://eventschedule.com) in your n8n workflows.

Event Schedule is an open-source platform for sharing events, selling tickets and taking bookings. Use it at eventschedule.com or selfhost it.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation)
[Trigger](#trigger)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Example workflows](#example-workflows)
[Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and enter `@eventschedule/n8n-nodes-eventschedule`.

## Trigger

**Event Schedule Trigger** starts a workflow when something happens:

- **Sales**: created, paid, refunded or cancelled, and installments paid or failed
- **Events**: published, updated, cancelled, deleted, or requested by somebody else
- **At the door**: an attendee checked in, or a pass booking created or cancelled
- **People**: a new follower, a new subscriber, or feedback from an attendee

The node adds its own webhook to your Event Schedule account when you activate the workflow and removes it when you deactivate it. Every delivery is signed, and one with a wrong signature is refused.

Event Schedule sends to public addresses only. If you run n8n on your own computer or network, give it a public address and set n8n's `WEBHOOK_URL` to it.

## Operations

- **Event**: Create, Create or Update, Get, Get Many, Update, Cancel, Delete
- **Sale**: Create, Get, Get Many, Mark as Paid, Cancel
- **Schedule**: Get, Get Many

Good to know:

- A date without a time zone is read in the workflow's time zone.
- **Create or Update** finds an event by its External ID, the ID your own system knows it by, so running a workflow twice does not make two events. It leaves ticket types alone.
- Refunds are not in this node, because they send money back.

## Credentials

1. In Event Schedule, open **Settings**, choose the **Developers** tab and turn on the API.
2. Copy the API key. It is shown once and lasts a year.
3. In n8n, add an **Event Schedule API** credential and paste the key.
4. If you selfhost Event Schedule, set **Base URL** to the address of your install.

At eventschedule.com, the API's write operations and webhooks need a schedule on the Pro plan. A selfhosted install includes them.

## Compatibility

The trigger needs Event Schedule 1.0.160 or later. Everything at eventschedule.com is always up to date.

## Example workflows

**Tell the team about each ticket sale**

1. Event Schedule Trigger, with **Trigger On** set to _Sale Paid_.
2. Slack, with the message `{{ $json.data.name }} bought {{ $json.data.total_quantity }} for {{ $json.data.event_name }}`.

**Add every new subscriber to a mailing list**

1. Event Schedule Trigger, with **Trigger On** set to _New Subscriber_.
2. Your email tool, with the address `{{ $json.data.email }}`.

**Publish events from a spreadsheet**

1. Google Sheets, reading one event per row.
2. Event Schedule, with the operation _Create or Update_ and the row's own ID as the **External ID**.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Event Schedule API](https://eventschedule.com/docs/developer/api)
- [Event Schedule webhooks](https://eventschedule.com/docs/developer/webhooks), with the payload of each event

## License

[MIT](LICENSE.md)
