import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpAirwayBillComponent } from './exp-airway-bill.component';

describe('ExpAirwayBillComponent', () => {
  let component: ExpAirwayBillComponent;
  let fixture: ComponentFixture<ExpAirwayBillComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpAirwayBillComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpAirwayBillComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
