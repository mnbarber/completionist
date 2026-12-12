import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AddToList } from './add-to-list';

describe('AddToList', () => {
  let component: AddToList;
  let fixture: ComponentFixture<AddToList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddToList],
    }).compileComponents();

    fixture = TestBed.createComponent(AddToList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
