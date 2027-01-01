import { TestBed } from '@angular/core/testing';
import { BrowseApi } from './browse-api';

describe('BrowseApi', () => {
  let service: BrowseApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(BrowseApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
