import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CollectionsApi } from './collections-api';
import { environment } from '../../environments/environment';

describe('CollectionsApi', () => {
  let api: CollectionsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CollectionsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches movie collections, game series, and personal collections', () => {
    api.movie('10').subscribe();
    http.expectOne(`${environment.apiUrl}/api/collections/movie/10`).flush({
      kind: 'movie',
      id: '10',
      name: 'Star Wars',
      overview: '',
      posterUrl: null,
      backdropUrl: null,
      parts: [],
    });

    api.gameSeries('3328').subscribe((res) => expect(res).toBeNull());
    http.expectOne(`${environment.apiUrl}/api/collections/game/3328`).flush(null);

    api.mine().subscribe((res) => expect(res).toEqual([]));
    http.expectOne(`${environment.apiUrl}/api/collections/mine`).flush([]);
  });
});
