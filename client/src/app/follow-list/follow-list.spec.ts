import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FollowList } from './follow-list';

describe('FollowList', () => {
  let component: FollowList;
  let fixture: ComponentFixture<FollowList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FollowList],
    }).compileComponents();

    fixture = TestBed.createComponent(FollowList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
