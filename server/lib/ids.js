// The id in a details or review URL: digits for most things, "OL...W" for older Open Library
// books, and a short code for Google Books volumes
export const ID_FORMAT = {
  movie: /^\d+$/,
  tv: /^\d+$/,
  book: /^(OL\d+W|[A-Za-z0-9_-]{6,20})$/,
  game: /^\d+$/,
};

export const OPEN_LIBRARY_ID = /^OL\d+W$/;

// Books saved from Open Library are stored as "/works/OL123W"
export const toExternalId = (type, id) =>
  type === 'book' && OPEN_LIBRARY_ID.test(id) ? `/works/${id}` : id;