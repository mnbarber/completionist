import { TestBed } from '@angular/core/testing';
import { StatsApi } from './stats-api';

describe('StatsApi', () => {
  let service: StatsApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(StatsApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
