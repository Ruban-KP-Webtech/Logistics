import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpShippingBillComponent } from './exp-shipping-bill.component';

describe('ExpShippingBillComponent', () => {
  let component: ExpShippingBillComponent;
  let fixture: ComponentFixture<ExpShippingBillComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpShippingBillComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpShippingBillComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
