import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Militaires } from './militaires';

describe('Militaires', () => {
  let component: Militaires;
  let fixture: ComponentFixture<Militaires>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Militaires]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Militaires);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
