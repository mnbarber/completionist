import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { LogAgain } from './log-again';
import { Completion } from '../../models/completion';

const sampleEntry: Completion = {
  id: 'c1',
  mediaType: 'movie',
  status: 'done',
  title: 'The Matrix',
  year: 1999,
  rating: 5,
};

describe('LogAgain', () => {
  let component: LogAgain;
  let fixture: ComponentFixture<LogAgain>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogAgain],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(LogAgain);
    fixture.componentRef.setInput('entry', sampleEntry);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
