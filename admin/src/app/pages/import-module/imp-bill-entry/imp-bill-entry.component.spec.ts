import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImpBillEntryComponent } from './imp-bill-entry.component';

describe('ImpBillEntryComponent', () => {
  let component: ImpBillEntryComponent;
  let fixture: ComponentFixture<ImpBillEntryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImpBillEntryComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImpBillEntryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
