import React from 'react';
import { Text, TextInput, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { fixTextSize } from '../src/utils/fixedText';

test('text keeps its design size whatever font size the phone is set to', async () => {
  fixTextSize();
  let tree;
  await act(async () => {
    tree = renderer.create(
      <View>
        <Text testID="plain">₹250</Text>
        <Text testID="own" allowFontScaling>Follows the phone</Text>
        <TextInput testID="input" />
        {React.createElement(Text, { testID: 'made' }, 'x')}
      </View>,
    );
  });
  const get = id => tree.root.findAll(n => n.props.testID === id)[0].props.allowFontScaling;
  expect(get('plain')).toBe(false);
  expect(get('made')).toBe(false);
  expect(get('input')).toBe(false);
  expect(get('own')).toBe(true);
  expect(tree.root.findByType(View).props.allowFontScaling).toBeUndefined();
});
