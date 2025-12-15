import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MesGardesDayChefPoste } from './mes-gardes-day-chef-poste';

describe('MesGardesDayChefPoste', () => {
  let component: MesGardesDayChefPoste;
  let fixture: ComponentFixture<MesGardesDayChefPoste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MesGardesDayChefPoste]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MesGardesDayChefPoste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
