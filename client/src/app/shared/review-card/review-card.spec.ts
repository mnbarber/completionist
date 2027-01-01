import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReviewCard } from './review-card';
import { Review } from '../../models/review';

const sampleReview: Review = {
  id: 'rev-1',
  watchId: 'w-1',
  text: 'Loved every minute.',
  spoiler: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  likeCount: 1,
  likedByMe: false,
  reactions: [],
  isMine: false,
  author: { username: 'megan', displayName: 'Megan' },
  rating: 4.5,
  watchedOn: '2026-12-01',
  rewatch: false,
};

describe('ReviewCard', () => {
  let component: ReviewCard;
  let fixture: ComponentFixture<ReviewCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReviewCard],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewCard);
    fixture.componentRef.setInput('review', sampleReview);
    fixture.componentRef.setInput('mediaType', 'movie');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
