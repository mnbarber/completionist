import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MovieForm } from './movie-form';
import { SearchResult } from '../../models/search-result';

const sampleItem: SearchResult = {
  mediaType: 'movie',
  externalId: '603',
  title: 'The Matrix',
  year: 1999,
  posterUrl: null,
  creator: null,
};

describe('MovieForm', () => {
  let component: MovieForm;
  let fixture: ComponentFixture<MovieForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MovieForm],
    }).compileComponents();

    fixture = TestBed.createComponent(MovieForm);
    fixture.componentRef.setInput('item', sampleItem);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
