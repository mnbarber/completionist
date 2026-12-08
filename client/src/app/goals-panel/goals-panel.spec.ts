import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GoalsPanel } from './goals-panel';

describe('GoalsPanel', () => {
  let component: GoalsPanel;
  let fixture: ComponentFixture<GoalsPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalsPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalsPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
