/**
 * The server's time on this phone. A request is open for a set time from the moment the SERVER sent it; on a phone whose clock is a few
 * minutes wrong, comparing with the phone's own clock would drop every request the moment it arrives. Each API answer carries the time.
 */
let skew = 0; // server minus phone, in ms

export const noteServerTime = date => {
  const t = Date.parse(date || '');
  if (!Number.isFinite(t)) return;
  const d = t - Date.now();
  skew = Math.abs(d) < 5000 ? 0 : d; // the header has whole seconds and the answer took a moment to arrive: a small difference is no difference
};

export const serverNow = () => Date.now() + skew;
