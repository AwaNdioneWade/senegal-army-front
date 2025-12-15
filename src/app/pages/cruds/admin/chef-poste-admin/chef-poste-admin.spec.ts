import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChefPosteAdmin } from './chef-poste-admin';

describe('ChefPosteAdmin', () => {
  let component: ChefPosteAdmin;
  let fixture: ComponentFixture<ChefPosteAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChefPosteAdmin]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ChefPosteAdmin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
