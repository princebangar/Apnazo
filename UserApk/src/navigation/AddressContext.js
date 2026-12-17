import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { listAddresses, saveAddress, deleteAddress, makeDefaultAddress } from '../api/commerce';

const AddressCtx = createContext({
  addresses: [],
  selected: null,
  loading: false,
  loaded: false,
  error: '',
  select: () => {},
  phoneAt: () => {},
  save: async () => null,
  remove: async () => {},
  reload: () => {},
});

export const formatAddress = a =>
  a ? [a.line1, a.landmark, [a.area, a.city].filter(Boolean).join(', '), a.pincode].filter(Boolean).join(', ') : '';

const NEAR_KM = 0.3; // the phone this close to a saved address means the customer is there
const kmBetween = (a, b) => {
  const rad = x => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const pinned = a => Number.isFinite(a?.lat) && Number.isFinite(a?.lng);

/**
 * The signed-in customer's saved addresses, from the server. Guests have none.
 *
 * At launch the default address is only a guess. Once the phone says where the customer is (`phoneAt`), the saved address there is
 * selected; if they are at none of them, nothing is selected ("away"), so Home shows the current location and checkout asks which
 * address to deliver to instead of sending the order to a house the customer is not at. An address the customer picks wins for the session.
 */
export function AddressProvider({ children }) {
  const { user } = useAuth();
  const uid = user ? String(user.id ?? user._id ?? 'u') : ''; // reload for another account, not for a new object of the same one
  const [addresses, setAddresses] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false); // the first load has finished: skeletons are for that one only, not for a pull or a reload
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState(false); // the customer picked (or saved) an address in this session
  const [phone, setPhone] = useState(null); // where the phone is, { lat, lng }

  const reload = useCallback(async () => {
    if (!user) {
      setAddresses([]);
      setSelectedId(null);
      setChosen(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const list = await listAddresses();
      setAddresses(list);
      setSelectedId(cur => (list.some(a => a.id === cur) ? cur : list.find(a => a.isDefault)?.id ?? list[0]?.id ?? null));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    reload();
  }, [reload]);

  /** Saves (create or edit) and selects it. Throws the server's message when it refuses. */
  const save = useCallback(async a => {
    const saved = await saveAddress(a);
    setAddresses(cur => (cur.some(x => x.id === saved.id) ? cur.map(x => (x.id === saved.id ? saved : x)) : [...cur, saved]));
    setSelectedId(saved.id);
    setChosen(true);
    return saved.id;
  }, []);
  const remove = useCallback(async id => {
    await deleteAddress(id);
    setAddresses(cur => cur.filter(x => x.id !== id));
    setSelectedId(cur => (cur === id ? null : cur));
  }, []);
  const select = useCallback(id => {
    setSelectedId(id);
    setChosen(true);
    makeDefaultAddress(id).catch(() => {});
  }, []);
  const phoneAt = useCallback(p => {
    if (pinned(p)) setPhone(cur => (cur && cur.lat === p.lat && cur.lng === p.lng ? cur : { lat: p.lat, lng: p.lng }));
  }, []);

  // the saved address the phone is at (nearest within NEAR_KM), or null when it is at none; undefined until the phone has answered
  const here = useMemo(() => {
    if (!phone || !addresses.length) return undefined;
    let best = null;
    let bestKm = NEAR_KM;
    for (const a of addresses) {
      if (!pinned(a)) continue;
      const km = kmBetween(phone, a);
      if (km <= bestKm) {
        best = a;
        bestKm = km;
      }
    }
    return best;
  }, [phone, addresses]);

  const value = useMemo(() => {
    const guess = addresses.find(a => a.id === selectedId) ?? addresses[0] ?? null;
    const selected = chosen || here === undefined ? guess : here;
    return { addresses, selected, auto: !chosen, away: !chosen && here === null, loading, loaded, error, select, save, remove, reload, phoneAt };
  }, [addresses, selectedId, chosen, here, loading, loaded, error, select, save, remove, reload, phoneAt]);
  return <AddressCtx.Provider value={value}>{children}</AddressCtx.Provider>;
}
export const useAddresses = () => useContext(AddressCtx);
