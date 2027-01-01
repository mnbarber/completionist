import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UpcomingCalendar } from './upcoming-calendar';
import { environment } from '../../../environments/environment';

describe('UpcomingCalendar', () => {
  let component: UpcomingCalendar;
  let fixture: ComponentFixture<UpcomingCalendar>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UpcomingCalendar],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UpcomingCalendar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('places release covers on calendar days and opens details on click', () => {
    const today = new Date().toLocaleDateString('en-CA');
    http.expectOne(`${environment.apiUrl}/api/releases/upcoming`).flush({
      items: [
        {
          key: 'season:95396:2:out',
          kind: 'season',
          phase: 'out',
          reason: 'library',
          mediaType: 'tv',
          externalId: '95396',
          title: 'Severance',
          detail: 'Season 2',
          posterUrl: null,
          releaseOn: today,
        },
      ],
      settings: { seasons: true, authors: true, series: true, wants: true },
    });
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector('.cover-btn') as HTMLButtonElement;
    expect(component).toBeTruthy();
    expect(btn).toBeTruthy();

    btn.click();
    fixture.detectChanges();

    const modalText = (fixture.nativeElement as HTMLElement).querySelector('.release-modal')?.textContent ?? '';
    expect(modalText).toContain('Severance');
    expect(modalText).toContain('Season 2');
  });
});
