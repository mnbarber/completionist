import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { FollowList } from './follow-list';

describe('FollowList', () => {
  let component: FollowList;
  let fixture: ComponentFixture<FollowList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FollowList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(FollowList);
    fixture.componentRef.setInput('username', 'megan');
    fixture.componentRef.setInput('kind', 'followers');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
