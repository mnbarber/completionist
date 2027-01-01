import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MovieCard } from './movie-card';
import { Completion } from '../../models/completion';

const sampleCompletion: Completion = {
  id: 'c1',
  mediaType: 'movie',
  status: 'done',
  title: 'The Matrix',
  year: 1999,
  rating: 4.5,
  externalId: '603',
};

describe('MovieCard', () => {
  let component: MovieCard;
  let fixture: ComponentFixture<MovieCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MovieCard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MovieCard);
    fixture.componentRef.setInput('completion', sampleCompletion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
