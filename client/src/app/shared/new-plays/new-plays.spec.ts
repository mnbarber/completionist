import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NewPlays } from './new-plays';

describe('NewPlays', () => {
  let component: NewPlays;
  let fixture: ComponentFixture<NewPlays>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewPlays],
    }).compileComponents();

    fixture = TestBed.createComponent(NewPlays);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
