import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UsernameSetup } from './username-setup';

describe('UsernameSetup', () => {
  let component: UsernameSetup;
  let fixture: ComponentFixture<UsernameSetup>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsernameSetup],
    }).compileComponents();

    fixture = TestBed.createComponent(UsernameSetup);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
