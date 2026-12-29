import { noteServerTime, serverNow } from '../src/utils/serverClock';

const near = (a, b) => expect(Math.abs(a - b)).toBeLessThan(2000);

test('a phone whose clock is wrong still knows the server time', () => {
  const server = Date.now() - 10 * 60000;
  noteServerTime(new Date(server).toUTCString());
  near(serverNow(), server);
});

test('a small difference, or an answer without a date, changes nothing', () => {
  noteServerTime(new Date(Date.now() - 2000).toUTCString());
  near(serverNow(), Date.now());
  noteServerTime(null);
  noteServerTime('nonsense');
  near(serverNow(), Date.now());
});
