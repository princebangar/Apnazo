/**
 * Words for the "old next to new" list an admin reads before approving a change to something live. Shared by Food and Quick Commerce.
 * Each line is { key, label, kind: 'text' | 'images', before, after }.
 */
const money = (n) => (n == null ? '' : `₹${Number(n)}`);
const photos = (x) => [...new Set([x?.image, ...(x?.images || [])].filter(Boolean))];

/** An approved add-on whose change waits: the version customers are charged for next to the waiting one. */
export const addonEdits = (live, next) => {
    if (!live || !next) return [];
    const text = [['name', 'Name', (x) => x.name || ''], ['price', 'Price', (x) => `₹${Number(x.price) || 0}`], ['description', 'Description', (x) => x.description || '']]
        .map(([key, label, at]) => ({ key, label, kind: 'text', before: at(live), after: at(next) }));
    const [before, after] = [photos(live), photos(next)];
    if (before.join() !== after.join()) text.push({ key: 'image', label: 'Photo', kind: 'images', before, after });
    return text.filter((e) => e.kind === 'images' || e.before !== e.after);
};

/** Add-on ids as names ('Cheese, Dip'). A name that is not known (the add-on was deleted) falls back to how many there are. */
export const addonText = (ids, nameOf) => {
    const list = Array.from(ids || []).map(String);
    if (!list.length) return 'None';
    const names = list.map((x) => nameOf(x)).filter(Boolean);
    return names.length === list.length ? names.join(', ') : `${list.length} add-on${list.length === 1 ? '' : 's'}`;
};

const sizeExtras = (v, nameOf) => ({
    normal: v?.basePrice != null && Number(v.basePrice) !== Number(v.price) ? `normal price ${money(v.basePrice)}` : 'no discount',
    min: v?.minOrderQuantity ? `min ${v.minOrderQuantity}` : 'no min',
    max: v?.maxOrderQuantity ? `max ${v.maxOrderQuantity}` : 'no max',
    bulk: v?.bulkSlabs?.length ? v.bulkSlabs.map((s) => `${s.minQty}+ at ${money(s.unitPrice)}`).join(', ') : 'no bulk price',
    sku: v?.sku ? `SKU ${v.sku}` : 'no SKU',
    addons: v?.addons?.length
        ? `add-ons ${v.addons.map((a) => `${nameOf(String(a.addonId)) || 'add-on'}${a.price == null ? '' : ` ${money(a.price)}`}`).join(', ')}`
        : v?.addonIds?.length ? `add-ons ${addonText(v.addonIds, nameOf)}` : 'no add-ons',
});

/**
 * The sizes of `variants` as 'Half ₹80, Full ₹150'. A detail inside a size (order limits, its add-ons, bulk prices...) is added only when it is
 * not the same in `other`, so a change that leaves every name and price alone still shows what changed.
 */
export const sizesText = (variants, other, nameOf) => {
    const twinOf = (v) => (other || []).find((x) => x._id && String(x._id) === String(v._id)) || (other || []).find((x) => x.name === v.name);
    return (variants || []).map((v) => {
        const o = twinOf(v);
        const mine = sizeExtras(v, nameOf);
        const theirs = o ? sizeExtras(o, nameOf) : null;
        const extra = theirs ? Object.keys(mine).filter((k) => mine[k] !== theirs[k]).map((k) => mine[k]) : [];
        return `${v.name} ${money(v.price)}${extra.length ? ` (${extra.join('; ')})` : ''}`;
    }).join(', ');
};

/** id -> name for every add-on (and brand) a waiting change of these items mentions, as a function. No waiting change, no query. */
export const namesForEdits = async (rows, { Addon, Brand = null }) => {
    const addons = new Set(); const brands = new Set();
    for (const r of rows) {
        const ch = r.pendingEdit?.status === 'pending' ? r.pendingEdit.changes || {} : null;
        if (!ch) continue;
        for (const o of [r, ch]) {
            if (ch.addonIds !== undefined) for (const x of o.addonIds || []) addons.add(String(x));
            if (ch.variants !== undefined) for (const v of o.variants || []) for (const x of [...(v.addonIds || []), ...(v.addons || []).map((a) => a.addonId)]) if (x) addons.add(String(x));
            if (ch.itemBrandId !== undefined && o.itemBrandId) brands.add(String(o.itemBrandId));
        }
    }
    const [a, b] = await Promise.all([
        addons.size ? Addon.find({ _id: { $in: [...addons] } }).select('draft.name published.name').lean() : [],
        Brand && brands.size ? Brand.find({ _id: { $in: [...brands] } }).select('name').lean() : [],
    ]);
    const names = new Map([...a.map((x) => [String(x._id), (x.published || x.draft)?.name || '']), ...b.map((x) => [String(x._id), x.name])]);
    return (id) => names.get(String(id || '')) || '';
};
