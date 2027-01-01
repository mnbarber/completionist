import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DataImport } from './data-import';

describe('DataImport', () => {
  let component: DataImport;
  let fixture: ComponentFixture<DataImport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DataImport],
    }).compileComponents();

    fixture = TestBed.createComponent(DataImport);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
