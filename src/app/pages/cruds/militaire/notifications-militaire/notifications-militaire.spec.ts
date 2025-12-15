import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NotificationsMilitaire } from './notifications-militaire';

describe('NotificationsMilitaire', () => {
  let component: NotificationsMilitaire;
  let fixture: ComponentFixture<NotificationsMilitaire>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationsMilitaire]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NotificationsMilitaire);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
