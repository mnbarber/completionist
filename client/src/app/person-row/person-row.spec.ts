import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PersonRow } from './person-row';

describe('PersonRow', () => {
  let component: PersonRow;
  let fixture: ComponentFixture<PersonRow>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonRow],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonRow);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
