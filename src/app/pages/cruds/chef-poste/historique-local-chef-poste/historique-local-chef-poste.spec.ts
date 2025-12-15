import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoriqueLocalChefPoste } from './historique-local-chef-poste';

describe('HistoriqueLocalChefPoste', () => {
  let component: HistoriqueLocalChefPoste;
  let fixture: ComponentFixture<HistoriqueLocalChefPoste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoriqueLocalChefPoste]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoriqueLocalChefPoste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
