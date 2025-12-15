import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ProfilMilitaire } from './profil-militaire';

describe('ProfilMilitaire', () => {
  let component: ProfilMilitaire;
  let fixture: ComponentFixture<ProfilMilitaire>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilMilitaire]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProfilMilitaire);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
