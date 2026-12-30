import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BuyRateMasterComponent } from './buy-rate-master.component';

describe('BuyRateMasterComponent', () => {
  let component: BuyRateMasterComponent;
  let fixture: ComponentFixture<BuyRateMasterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BuyRateMasterComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(BuyRateMasterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
