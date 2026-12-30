import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpCredDebtNoteComponent } from './exp-cred-debt-note.component';

describe('ExpCredDebtNoteComponent', () => {
  let component: ExpCredDebtNoteComponent;
  let fixture: ComponentFixture<ExpCredDebtNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpCredDebtNoteComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpCredDebtNoteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
