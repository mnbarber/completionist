import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlexPage } from './plex-page';

describe('PlexPage', () => {
  let component: PlexPage;
  let fixture: ComponentFixture<PlexPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlexPage],
    }).compileComponents();

    fixture = TestBed.createComponent(PlexPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
