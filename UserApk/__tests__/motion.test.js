import { motionSafe } from '../src/utils/motion';

describe('entrance animations', () => {
  afterEach(() => { delete global._REANIMATED_IS_REDUCED_MOTION; });
  test('kept on a normal phone, dropped where animations are switched off', () => {
    const a = { duration: 200 };
    expect(motionSafe(a)).toBe(a);
    global._REANIMATED_IS_REDUCED_MOTION = true;
    expect(motionSafe(a)).toBeUndefined();
  });
});
