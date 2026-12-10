import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LogAgain } from './log-again';

describe('LogAgain', () => {
  let component: LogAgain;
  let fixture: ComponentFixture<LogAgain>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogAgain],
    }).compileComponents();

    fixture = TestBed.createComponent(LogAgain);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
