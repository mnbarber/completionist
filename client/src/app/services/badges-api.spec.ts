import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BadgesApi } from './badges-api';
import { environment } from '../../environments/environment';

describe('BadgesApi', () => {
  let api: BadgesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(BadgesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests badges for a user and marks newly earned badges as seen', () => {
    api.forUser('megan').subscribe((res) => expect(res.username).toBe('megan'));
    http
      .expectOne(`${environment.apiUrl}/api/badges/user/megan`)
      .flush({ username: 'megan', badges: [] });

    api.newOnes().subscribe((res) => expect(res.firstTime).toBe(false));
    http
      .expectOne(`${environment.apiUrl}/api/badges/me/new`)
      .flush({ firstTime: false, badges: [] });

    api.markSeen().subscribe();
    const seen = http.expectOne(`${environment.apiUrl}/api/badges/me/seen`);
    expect(seen.request.method).toBe('POST');
    seen.flush(null);
  });
});
