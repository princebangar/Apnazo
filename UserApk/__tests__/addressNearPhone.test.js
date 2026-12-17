import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

const HOME = { id: 'h', label: 'Home', lat: 22.72, lng: 75.86, isDefault: true };
const WORK = { id: 'w', label: 'Work', lat: 22.75, lng: 75.89 };
jest.mock('../src/navigation/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../src/api/commerce', () => ({
  listAddresses: jest.fn(() => Promise.resolve([HOME, WORK])),
  saveAddress: jest.fn(),
  deleteAddress: jest.fn(),
  makeDefaultAddress: jest.fn(() => Promise.resolve()),
}));

import { AddressProvider, useAddresses } from '../src/navigation/AddressContext';

let ctx;
function Probe() {
  ctx = useAddresses();
  return <Text>{ctx.selected?.id || '-'}</Text>;
}
let r;
const mount = async () => {
  await act(async () => {
    r = renderer.create(
      <AddressProvider>
        <Probe />
      </AddressProvider>,
    );
  });
};
afterEach(() => act(() => r.unmount()));

describe('the selected address follows where the phone is', () => {
  test('before the phone answers, the default address is the guess', async () => {
    await mount();
    expect(ctx.selected.id).toBe('h');
    expect(ctx.away).toBe(false);
  });

  test('the phone at a saved address selects that address', async () => {
    await mount();
    act(() => ctx.phoneAt({ lat: 22.7505, lng: 75.8902 })); // about 60 m from Work
    expect(ctx.selected.id).toBe('w');
    expect(ctx.away).toBe(false);
  });

  test('the phone at none of them: nothing is selected, so checkout asks instead of delivering to Home', async () => {
    await mount();
    act(() => ctx.phoneAt({ lat: 23.25, lng: 77.41 })); // another city
    expect(ctx.selected).toBeNull();
    expect(ctx.away).toBe(true);
  });

  test('an address the customer picks wins over the phone', async () => {
    await mount();
    act(() => ctx.phoneAt({ lat: 23.25, lng: 77.41 }));
    act(() => ctx.select('h'));
    expect(ctx.selected.id).toBe('h');
    expect(ctx.away).toBe(false);
    act(() => ctx.phoneAt({ lat: 22.7505, lng: 75.8902 }));
    expect(ctx.selected.id).toBe('h');
  });
});
