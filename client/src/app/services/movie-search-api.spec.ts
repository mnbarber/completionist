import { TestBed } from '@angular/core/testing';
import { MovieSearchApi } from './movie-search-api';

describe('MovieSearchApi', () => {
  let service: MovieSearchApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MovieSearchApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
