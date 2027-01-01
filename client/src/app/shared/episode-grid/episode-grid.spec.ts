import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EpisodeGrid } from './episode-grid';

describe('EpisodeGrid', () => {
  let component: EpisodeGrid;
  let fixture: ComponentFixture<EpisodeGrid>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EpisodeGrid],
    }).compileComponents();

    fixture = TestBed.createComponent(EpisodeGrid);
    fixture.componentRef.setInput('cells', []);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
