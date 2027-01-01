import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PersonRow } from './person-row';
import { Person } from '../../models/person';

const samplePerson: Person = {
  username: 'alex',
  displayName: 'Alex',
  bio: 'Movie fan',
  isFollowing: false,
};

describe('PersonRow', () => {
  let component: PersonRow;
  let fixture: ComponentFixture<PersonRow>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonRow],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonRow);
    fixture.componentRef.setInput('person', samplePerson);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
