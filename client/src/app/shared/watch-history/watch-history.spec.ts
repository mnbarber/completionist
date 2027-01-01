import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { WatchHistory } from './watch-history';
import { Completion } from '../../models/completion';

const sampleEntry: Completion = {
  id: 'c1',
  mediaType: 'movie',
  status: 'done',
  title: 'The Matrix',
  year: 1999,
  rating: 4.5,
};

describe('WatchHistory', () => {
  let component: WatchHistory;
  let fixture: ComponentFixture<WatchHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WatchHistory],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(WatchHistory);
    fixture.componentRef.setInput('entry', sampleEntry);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
