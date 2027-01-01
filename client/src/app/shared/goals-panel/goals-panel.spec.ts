import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { GoalsPanel } from './goals-panel';

describe('GoalsPanel', () => {
  let component: GoalsPanel;
  let fixture: ComponentFixture<GoalsPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalsPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalsPanel);
    fixture.componentRef.setInput('year', 2026);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
