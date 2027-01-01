import { TestBed } from '@angular/core/testing';
import { ImportApi } from './import-api';

describe('ImportApi', () => {
  let service: ImportApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ImportApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
