import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NotificationMilitaireChefPoste } from './notification-militaire-chef-poste';

describe('NotificationMilitaireChefPoste', () => {
  let component: NotificationMilitaireChefPoste;
  let fixture: ComponentFixture<NotificationMilitaireChefPoste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationMilitaireChefPoste]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NotificationMilitaireChefPoste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
