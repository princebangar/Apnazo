const COLOURS = ['#0f766e', '#1d4ed8', '#7c3aed', '#be185d', '#b45309', '#15803d', '#b91c1c', '#0369a1'];
const escapeXml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A picture with the initials of a name, made in the browser. Without a background the colour follows the name. */
export const initialsAvatar = (name, { background, color = '#fff', bold = false } = {}) => {
  const text = String(name || '').trim() || 'User';
  const words = text.split(/\s+/);
  const first = (w) => Array.from(w)[0];
  const initials = (words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : Array.from(text).slice(0, 2).join('')).toUpperCase();
  const fill = background || COLOURS[Array.from(text).reduce((n, c) => n + c.codePointAt(0), 0) % COLOURS.length];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><rect width="128" height="128" fill="${fill}"/><text x="64" y="66" fill="${color}" font-family="Arial,sans-serif" font-size="52"${bold ? ' font-weight="700"' : ''} text-anchor="middle" dominant-baseline="central">${escapeXml(initials)}</text></svg>`)}`;
};

/** For onError: shows `picture` instead, once (setting the same picture again would loop when that one fails too). */
export const showFallback = (event, picture) => {
  const img = event.currentTarget || event.target;
  if (img.getAttribute('src') !== picture) img.setAttribute('src', picture);
};
