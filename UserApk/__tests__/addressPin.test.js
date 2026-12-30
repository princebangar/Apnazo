import React from 'react';
import { TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// An address is saved only with a pin the customer has seen: a rough GPS fix or a typed address opens the map first.
const mockSave = jest.fn(() => Promise.resolve());
const mockCoords = jest.fn();
const mockSearch = jest.fn();
let mockParams;
let mockAddresses = [];
let mockMap = {};
jest.mock('../src/utils/geo', () => ({
  getCurrentCoords: (...a) => mockCoords(...a),
  searchPlaces: (...a) => mockSearch(...a),
  reverseGeocode: async () => ({ road: '109-B', area: 'Chhoti Gwaltoli', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' }),
}));
jest.mock('../src/components/LocationPicker', () => props => { mockMap = props; return null; });
jest.mock('../src/navigation/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', phone: '9000000000' } }) }));
jest.mock('../src/navigation/AddressContext', () => ({ useAddresses: () => ({ addresses: mockAddresses, save: mockSave }), formatAddress: () => '' }));
jest.mock('@react-navigation/native', () => {
  const nav = { goBack: jest.fn(), navigate: jest.fn() };
  return { ...jest.requireActual('@react-navigation/native'), useNavigation: () => nav, useRoute: () => ({ params: mockParams }) };
});

import { DialogProvider, ToastProvider } from '../src/components/Kit';
import { AddAddressScreen } from '../src/screens/AddressScreens';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
let tree;
const open = async () => {
  await act(async () => {
    tree = renderer.create(<SafeAreaProvider initialMetrics={METRICS}><ToastProvider><DialogProvider><AddAddressScreen /></DialogProvider></ToastProvider></SafeAreaProvider>);
  });
};
const textOf = n => (typeof n === 'string' ? n : (n?.children || []).map(textOf).join(''));
const press = async label => {
  const hit = tree.root.findAll(n => typeof n.props.onPress === 'function' && textOf(n).trim() === label)[0];
  if (!hit) throw new Error(`no button "${label}"`);
  await act(async () => { await hit.props.onPress(); });
};
const type = async (i, text) => { await act(async () => { tree.root.findAllByType(TextInput)[i].props.onChangeText(text); }); };
const SAVED = { id: 'a1', label: 'Home', line1: '109-B', area: 'Chhoti Gwaltoli', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001', landmark: '', lat: 22.7174, lng: 75.8716 };

beforeEach(() => { jest.clearAllMocks(); mockParams = undefined; mockAddresses = []; mockMap = {}; });
afterEach(() => { act(() => tree.unmount()); });

test('a sharp GPS fix fills the form; a rough one also opens the map', async () => {
  mockCoords.mockResolvedValueOnce({ lat: 22.7174, lng: 75.8716, accuracy: 12 });
  await open();
  await press('Use current');
  expect(mockMap).toMatchObject({ visible: false, initial: { lat: 22.7174, lng: 75.8716 } });
  mockCoords.mockResolvedValueOnce({ lat: 22.72, lng: 75.87, accuracy: 900 });
  await press('Use current');
  expect(mockMap).toMatchObject({ visible: true, initial: { lat: 22.72, lng: 75.87 } });
});

test('a typed address opens the map near it and is saved only with the confirmed pin', async () => {
  mockSearch.mockResolvedValue([{ lat: 22.75, lng: 75.89 }]);
  await open();
  for (const [i, v] of ['12 MG Road', 'Vijay Nagar', '', 'Indore', '452010'].entries()) await type(i, v);
  await press('Save address');
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockMap).toMatchObject({ visible: true, note: 'Move the pin to your door, then save.', initial: { lat: 22.75, lng: 75.89 } });
  await act(async () => mockMap.onPick({ lat: 22.7512, lng: 75.8955, address: null }));
  await press('Save address');
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ lat: 22.7512, lng: 75.8955, area: 'Vijay Nagar' }));
});

test('a saved address moved to another area asks for the new pin; a changed flat number does not', async () => {
  mockParams = { id: 'a1' };
  mockAddresses = [SAVED];
  await open();
  await type(1, 'Vijay Nagar');
  await press('Save address');
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockMap.visible).toBe(true);
  await type(1, 'Chhoti Gwaltoli');
  await type(0, '110-B');
  await press('Save address');
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ line1: '110-B', lat: 22.7174 }));
});
