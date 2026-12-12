import { sortItems } from './sort';

type Item = { title: string; rating?: number; year?: number };

const items: Item[] = [
  { title: 'The Matrix', rating: 4, year: 1999 },
  { title: 'Alien', year: 1979 },
  { title: 'Heat', rating: 5 },
  { title: 'Arrival', rating: 4, year: 2016 },
];
const titles = (list: Item[]) => list.map((i) => i.title);

describe('sortItems', () => {
  it('sorts by rating, best first, with ties by title and unrated last', () => {
    const out = sortItems(items, { key: 'mine', dir: 'desc' }, (i) => i.rating);
    expect(titles(out)).toEqual(['Heat', 'Arrival', 'The Matrix', 'Alien']);
  });

  it('keeps missing values last when reversed', () => {
    const out = sortItems(items, { key: 'release', dir: 'asc' }, (i) => i.year);
    expect(titles(out)).toEqual(['Alien', 'The Matrix', 'Arrival', 'Heat']);
  });

  it('ignores a leading "The" when sorting by title', () => {
    const out = sortItems(items, { key: 'title', dir: 'asc' }, () => null);
    expect(titles(out)).toEqual(['Alien', 'Arrival', 'Heat', 'The Matrix']);
  });

  it('leaves the original order alone, or flips it', () => {
    expect(titles(sortItems(items, { key: 'default', dir: 'asc' }, () => null))).toEqual(titles(items));
    expect(titles(sortItems(items, { key: 'default', dir: 'desc' }, () => null))).toEqual(
      titles(items).reverse()
    );
  });
});
