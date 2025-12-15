import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MesGardesMilitaire } from './mes-gardes-militaire';

describe('MesGardesMilitaire', () => {
  let component: MesGardesMilitaire;
  let fixture: ComponentFixture<MesGardesMilitaire>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MesGardesMilitaire]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MesGardesMilitaire);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
