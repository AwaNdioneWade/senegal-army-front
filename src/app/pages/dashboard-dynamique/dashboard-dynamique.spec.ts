import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DashboardDynamique } from './dashboard-dynamique';

describe('DashboardDynamique', () => {
  let component: DashboardDynamique;
  let fixture: ComponentFixture<DashboardDynamique>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardDynamique]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DashboardDynamique);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
