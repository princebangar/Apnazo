import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { ThemeProvider, useTheme } from '../src/theme';
import { GROCERY_BRAND, LiveServiceTheme, ScreenServiceTheme, serviceOfRoute } from '../src/navigation/ServiceTheme';
import { setActiveService } from '../src/navigation/activeService';

const Probe = () => <Text>{useTheme().colors.primary}</Text>;
const RED = '#E11D48';
const show = async el => {
  let r;
  await act(async () => { r = TestRenderer.create(<ThemeProvider>{el}</ThemeProvider>); });
  return () => r.root.findByType(Text).props.children;
};

describe('shared pages wear the colour of the service', () => {
  afterEach(() => act(() => setActiveService('food')));

  test('red in Food, green in Grocery, and back, without reopening', async () => {
    const colour = await show(<LiveServiceTheme><Probe /></LiveServiceTheme>);
    expect(colour()).toBe(RED);
    await act(async () => setActiveService('grocery'));
    expect(colour()).toBe(GROCERY_BRAND.primary);
    await act(async () => setActiveService('food'));
    expect(colour()).toBe(RED);
  });

  test('a page keeps the colour it was opened with; an order page follows its order', async () => {
    setActiveService('grocery');
    const cart = await show(<ScreenServiceTheme route={{ name: 'Cart' }}><Probe /></ScreenServiceTheme>);
    expect(cart()).toBe(GROCERY_BRAND.primary);
    const food = await show(<ScreenServiceTheme route={{ name: 'OrderDetail', params: { type: 'food' } }}><Probe /></ScreenServiceTheme>);
    expect(food()).toBe(RED);
    expect(serviceOfRoute({ params: { vertical: 'qc' } })).toBe('grocery');
    expect(serviceOfRoute({})).toBeNull();
  });
});
