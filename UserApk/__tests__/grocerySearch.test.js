import { matchesProduct } from '../src/api/commerce';

const atta = { name: 'Ashirwad atta', brandName: 'Aashirvaad', category: 'Atta, Rice & Dal' };

describe('grocery search', () => {
  test('a product is found by its name or its brand, not by its category', () => {
    expect(matchesProduct(atta, 'ATTA')).toBe(true);
    expect(matchesProduct({ name: 'Red Chilli Powder', brandName: 'Everest', category: 'Masala' }, 'everest')).toBe(true);
    expect(matchesProduct({ name: 'Chana Dal', category: 'Atta, Rice & Dal' }, 'atta')).toBe(false);
  });
  test('every typed word must be there, in any order', () => {
    expect(matchesProduct(atta, 'atta ashir')).toBe(true);
    expect(matchesProduct(atta, 'atta milk')).toBe(false);
  });
});
