import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ListCard } from './list-card';
import { ListSummary } from '../../models/list';

const sampleList: ListSummary = {
  id: 'list-1',
  title: 'Sci-Fi Favorites',
  description: 'All-time greats',
  visibility: 'public',
  ranked: true,
  itemCount: 3,
  previews: [],
  author: { username: 'megan', displayName: 'Megan' },
  likeCount: 2,
  likedByMe: false,
  isMine: true,
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('ListCard', () => {
  let component: ListCard;
  let fixture: ComponentFixture<ListCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ListCard],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ListCard);
    fixture.componentRef.setInput('list', sampleList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
