import assert from 'node:assert/strict';
import { test } from 'node:test';
import dates from '../dist/nodes/EventSchedule/shared/dates.js';

const { toUtc, toDay } = dates;

test('a time with no zone is read on the clock of the workflow', () => {
	assert.equal(toUtc('2027-01-14T19:30:00', 'America/New_York'), '2027-01-15 00:30:00');
	assert.equal(toUtc('2027-07-14 19:30', 'America/New_York'), '2027-07-14 23:30:00');
	assert.equal(toUtc('2027-07-14T19:30:00.000', 'Asia/Kolkata'), '2027-07-14 14:00:00');
	assert.equal(toUtc('2027-07-14', 'UTC'), '2027-07-14 00:00:00');
});

test('a time that names its zone keeps it', () => {
	assert.equal(toUtc('2027-07-14T19:30:00Z', 'Asia/Tokyo'), '2027-07-14 19:30:00');
	assert.equal(toUtc('2027-07-14T19:30:00.000-04:00', 'Asia/Tokyo'), '2027-07-14 23:30:00');
	assert.equal(toUtc('2027-07-14T19:30+0200', 'Asia/Tokyo'), '2027-07-14 17:30:00');
});

test('the hours around a clock change are right on both sides', () => {
	// New York, 2027: clocks go forward at 02:00 on March 14 and back at 02:00 on November 7.
	assert.equal(toUtc('2027-03-14T01:30', 'America/New_York'), '2027-03-14 06:30:00');
	assert.equal(toUtc('2027-03-14T03:30', 'America/New_York'), '2027-03-14 07:30:00');
	assert.equal(toUtc('2027-11-07T00:30', 'America/New_York'), '2027-11-07 04:30:00');
	assert.equal(toUtc('2027-11-07T03:30', 'America/New_York'), '2027-11-07 08:30:00');
	assert.equal(toUtc('2027-04-04T12:00', 'Australia/Sydney'), '2027-04-04 02:00:00');
});

test('dates from an expression, and what is not a date', () => {
	assert.equal(toUtc(new Date('2027-07-14T19:30:00Z'), 'Asia/Tokyo'), '2027-07-14 19:30:00');
	for (const bad of ['', null, undefined, 'tomorrow', '2027-02-31', '2027-02-31T10:00', new Date('x')]) {
		assert.equal(toUtc(bad, 'UTC'), null, String(bad));
	}
});

test('a day is the day that was written', () => {
	assert.equal(toDay('2027-07-14T23:30:00-04:00'), '2027-07-14');
	assert.equal(toDay('2027-07-14'), '2027-07-14');
	assert.equal(toDay({ toISODate: () => '2027-07-14' }), '2027-07-14');
	assert.equal(toDay('soon'), null);
});
