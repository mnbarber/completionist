import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MyStuff } from './my-stuff';

describe('MyStuff', () => {
  let component: MyStuff;
  let fixture: ComponentFixture<MyStuff>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MyStuff],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MyStuff);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
