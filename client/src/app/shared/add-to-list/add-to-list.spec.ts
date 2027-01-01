import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AddToList } from './add-to-list';
import { SearchResult } from '../../models/search-result';

const sampleItem: SearchResult = {
  mediaType: 'movie',
  externalId: '603',
  title: 'The Matrix',
  year: 1999,
  posterUrl: null,
  creator: null,
};

describe('AddToList', () => {
  let component: AddToList;
  let fixture: ComponentFixture<AddToList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddToList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(AddToList);
    fixture.componentRef.setInput('item', sampleItem);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
