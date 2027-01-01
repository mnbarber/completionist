import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UpNext } from './up-next';
import { environment } from '../../../environments/environment';

describe('UpNext', () => {
  let component: UpNext;
  let fixture: ComponentFixture<UpNext>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UpNext],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UpNext);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('loads and renders next unwatched episodes', () => {
    http.expectOne(`${environment.apiUrl}/api/up-next`).flush([
      {
        completionId: 'c1',
        externalId: '1396',
        title: 'Breaking Bad',
        anime: false,
        posterUrl: null,
        seasonNumber: 1,
        episodeNumber: 2,
        episodeName: "Cat's in the Bag...",
        airDate: '2008-01-27',
        runtime: 48,
        stillUrl: null,
        seasonWatched: 1,
        seasonTotal: 7,
        remainingInSeason: 6,
      },
    ]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(component).toBeTruthy();
    expect(text).toContain('Breaking Bad');
    expect(text).toContain('S1 E2');
  });
});
