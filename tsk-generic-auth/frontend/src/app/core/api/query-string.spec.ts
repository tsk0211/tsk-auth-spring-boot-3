import { toQueryString } from './query-string';

describe('toQueryString', () => {
  it('builds a query string from non-empty values', () => {
    expect(toQueryString({ a: 1, b: '', c: null, d: 'x y' })).toBe('?a=1&d=x+y');
    expect(toQueryString({})).toBe('');
  });
});
