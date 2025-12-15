import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MesRapportsMilitaire } from './mes-rapports-militaire';

describe('MesRapportsMilitaire', () => {
  let component: MesRapportsMilitaire;
  let fixture: ComponentFixture<MesRapportsMilitaire>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MesRapportsMilitaire]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MesRapportsMilitaire);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
