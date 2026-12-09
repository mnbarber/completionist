// Ratings run from 0.5 to 5 in steps of half a star
export const isValidRating = (value) =>
  typeof value === 'number' && value >= 0.5 && value <= 5 && Number.isInteger(value * 2);