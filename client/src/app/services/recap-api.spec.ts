import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecapApi } from './recap-api';
import { environment } from '../../environments/environment';

describe('RecapApi', () => {
  let api: RecapApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RecapApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches available recap years and a yearly recap', () => {
    api.years('megan').subscribe((years) => expect(years).toEqual([2026, 2025]));
    http.expectOne(`${environment.apiUrl}/api/recap/megan`).flush([2026, 2025]);

    api.get('megan', 2026).subscribe();
    http.expectOne(`${environment.apiUrl}/api/recap/megan/2026`).flush({});
  });
});
