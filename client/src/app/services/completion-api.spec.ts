import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CompletionApi } from './completion-api';
import { environment } from '../../environments/environment';
import { SearchResult } from '../models/search-result';
import { Completion } from '../models/completion';

describe('CompletionApi', () => {
  let service: CompletionApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CompletionApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('clears pending status after add and remove so statusOf does not stay stale', () => {
    const item: SearchResult = {
      mediaType: 'movie',
      externalId: '603',
      title: 'The Matrix',
      year: 1999,
      posterUrl: null,
      creator: null,
    };
    const created: Completion = {
      id: 'c1',
      mediaType: 'movie',
      status: 'want',
      title: 'The Matrix',
      year: 1999,
      externalId: '603',
    };

    service.addFromResult(item, 'want');
    expect(service.statusOf('movie', '603')).toBe('want');

    const postReq = http.expectOne(`${environment.apiUrl}/api/completions`);
    expect(postReq.request.method).toBe('POST');
    postReq.flush(created);
    expect(service.statusOf('movie', '603')).toBe('want');

    service.remove('c1');
    const delReq = http.expectOne(`${environment.apiUrl}/api/completions/c1`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);

    const watchesReq = http.expectOne(`${environment.apiUrl}/api/watches`);
    watchesReq.flush([]);

    expect(service.statusOf('movie', '603')).toBeNull();
  });
});
