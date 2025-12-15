import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FormDynamic } from './form-dynamic';

describe('FormDynamic', () => {
  let component: FormDynamic;
  let fixture: ComponentFixture<FormDynamic>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormDynamic]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FormDynamic);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
