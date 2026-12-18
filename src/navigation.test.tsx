import { describe, expect, it } from 'vitest';
import { firstMenuPath, navItems } from './navigation';
import { parseView } from './stats/utils/view';

const base = { canSearch: true, canStats: false, canDaemon: false, canExclude: false, view: parseView(null) };

describe('사이드바', () => {
  it('샘플 검색 is a group of Photon (/) and Tachyon (/tachyon)', () => {
    const items = navItems(base);
    expect(items[0]).toMatchObject({
      label: '샘플 검색',
      children: [
        { label: 'Photon', to: '/' },
        { label: 'Tachyon', to: '/tachyon' },
      ],
    });
    expect(firstMenuPath(items)).toBe('/');
  });
  it('hidden without search', () => {
    expect(navItems({ ...base, canSearch: false })).toEqual([]);
  });
});
