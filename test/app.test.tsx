import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { App } from '../src/App.tsx';
import { example } from '../src/example.ts';
import { toLink } from '../src/store.ts';

beforeEach(() => { localStorage.clear(); location.hash = ''; });
afterEach(cleanup);
const section = (name: RegExp) => screen.getByRole('region', { name });

async function start() {
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText('Name'), 'House');
  await user.type(screen.getByLabelText(/Who's in it/), 'Achieng, Brian, Chebet');
  await user.click(screen.getByRole('button', { name: 'Start the group' }));
  return user;
}

test('a bill from start to settled', async () => {
  const user = await start();
  await user.click(screen.getByRole('button', { name: 'Add a bill' }));
  await user.type(screen.getByLabelText('What for'), 'Rent');
  await user.type(screen.getByLabelText(/^Amount in/), '30,000');
  await user.selectOptions(screen.getByLabelText('Paid by'), 'Brian');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  const settle = section(/Settle up in 2 payments/);
  expect(within(settle).getAllByText('KES 10,000')).toHaveLength(2);
  expect(within(section(/stands/)).getByText('gets KES 20,000')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Achieng has paid Brian' }));
  await user.click(screen.getByRole('button', { name: 'Chebet has paid Brian' }));
  expect(section(/Everyone is even/)).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Remove Rent' }));
  expect(section(/Settle up in 2 payments/), 'Brian has been paid for nothing now').toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(section(/Everyone is even/)).toBeTruthy();

  cleanup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: /House/ }));
  expect(screen.getByText('Rent')).toBeTruthy();
});

test('sharing by amounts has to add up', async () => {
  const user = await start();
  await user.click(screen.getByRole('button', { name: 'Add a bill' }));
  await user.type(screen.getByLabelText('What for'), 'Shopping');
  await user.type(screen.getByLabelText(/^Amount in/), '1000');
  await user.click(screen.getByLabelText('By amounts'));
  await user.type(screen.getByLabelText('Amount of Achieng'), '600');
  expect(screen.getByText('KES 400 still to share out')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByRole('alert').textContent).toMatch(/don't add up/);
  await user.type(screen.getByLabelText('Amount of Chebet'), '400');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(within(section(/stands/)).getByText('owes KES 400')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Change Shopping' }));
  await user.click(screen.getByLabelText('By shares'));
  await user.clear(screen.getByLabelText('Shares of Brian'));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(within(section(/stands/)).getByText('owes KES 500')).toBeTruthy();
});

test('several people can pay one bill', async () => {
  const user = await start();
  await user.click(screen.getByRole('button', { name: 'Add a bill' }));
  await user.type(screen.getByLabelText('What for'), 'Fuel');
  await user.type(screen.getByLabelText(/^Amount in/), '900');
  await user.selectOptions(screen.getByLabelText('Paid by'), 'Several people');
  await user.type(screen.getByLabelText('Achieng paid'), '500');
  await user.type(screen.getByLabelText('Brian paid'), '400');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(section(/Settle up in 2 payments/).textContent).toMatch(/Chebet pays Achieng.*KES 200.*Chebet pays Brian.*KES 100/);
});

test('a link offers the group and asks before replacing yours', async () => {
  const g = example('trip');
  localStorage.setItem('bill-splitter', JSON.stringify([{ ...g, name: 'My version' }]));
  location.hash = await toLink(g);
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByText(/replaces yours/)).toBeTruthy();
  expect(location.hash).toBe('');
  expect(screen.getByText('My version')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Open it' }));
  expect(screen.getByRole('heading', { name: 'Mombasa weekend' })).toBeTruthy();
});

test('a damaged link says so', async () => {
  location.hash = '#g=abcdefgh';
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/damaged/);
});

test('people in bills cannot be removed, others can', async () => {
  const user = await start();
  await user.click(screen.getByText('People and other things'));
  await user.type(screen.getByLabelText('Someone new'), 'Daudi');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Remove Daudi' }));
  expect(screen.queryByLabelText('Name of Daudi')).toBeNull();
  await user.selectOptions(screen.getByLabelText('Payment from'), 'Achieng');
  await user.selectOptions(screen.getByLabelText('to'), 'Brian');
  await user.type(screen.getByLabelText('Amount'), '50');
  await user.click(screen.getByRole('button', { name: 'Add payment' }));
  expect(screen.getByText('Achieng paid Brian back')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Remove Achieng' }) as HTMLButtonElement).disabled).toBe(true);
});
