import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModificationGarde } from './modification-garde';

describe('ModificationGarde', () => {
  let component: ModificationGarde;
  let fixture: ComponentFixture<ModificationGarde>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModificationGarde]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ModificationGarde);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
