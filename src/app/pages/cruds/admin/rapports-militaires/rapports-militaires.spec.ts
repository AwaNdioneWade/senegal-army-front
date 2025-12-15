import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RapportsMilitaires } from './rapports-militaires';

describe('RapportsMilitaires', () => {
  let component: RapportsMilitaires;
  let fixture: ComponentFixture<RapportsMilitaires>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RapportsMilitaires]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RapportsMilitaires);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
