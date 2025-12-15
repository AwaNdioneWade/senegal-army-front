import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoriquesGardesAdmin } from './historiques-gardes-admin';

describe('HistoriquesGardesAdmin', () => {
  let component: HistoriquesGardesAdmin;
  let fixture: ComponentFixture<HistoriquesGardesAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoriquesGardesAdmin]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoriquesGardesAdmin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
