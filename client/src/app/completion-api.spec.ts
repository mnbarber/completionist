import { TestBed } from '@angular/core/testing';
import { CompletionApi } from './completion-api';

describe('CompletionApi', () => {
  let service: CompletionApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CompletionApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
