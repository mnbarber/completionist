import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Notifications } from './notifications';
import { environment } from '../../environments/environment';

describe('Notifications', () => {
  let service: Notifications;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(Notifications);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.stop();
    http.verify();
  });

  it('checks unread count and marks notifications read on open', () => {
    service.checkUnread();
    http.expectOne(`${environment.apiUrl}/api/notifications/unread`).flush({ count: 3 });
    expect(service.unread()).toBe(3);

    service.open();
    http.expectOne(`${environment.apiUrl}/api/notifications`).flush({ items: [], unread: 3 });
    const markRead = http.expectOne(`${environment.apiUrl}/api/notifications/read`);
    expect(markRead.request.method).toBe('POST');
    markRead.flush(null);

    expect(service.unread()).toBe(0);
    expect(service.loading()).toBe(false);
  });

  it('reverts optimistic alert setting toggle if saving fails', () => {
    service.loadSettings();
    http
      .expectOne(`${environment.apiUrl}/api/notifications/settings`)
      .flush({ seasons: true, authors: true, series: true, wants: true });

    service.setSetting('seasons', false);
    expect(service.settings()?.seasons).toBe(false);

    const patch = http.expectOne(`${environment.apiUrl}/api/notifications/settings`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ error: 'failed' }, { status: 500, statusText: 'Server Error' });

    expect(service.settings()?.seasons).toBe(true);
    expect(service.error()).toContain('Could not save');
  });
});
