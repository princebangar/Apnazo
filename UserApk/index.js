/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { fixTextSize } from './src/utils/fixedText';
import { registerBackgroundHandler } from './src/utils/push';

registerBackgroundHandler();

fixTextSize();

AppRegistry.registerComponent(appName, () => App);
