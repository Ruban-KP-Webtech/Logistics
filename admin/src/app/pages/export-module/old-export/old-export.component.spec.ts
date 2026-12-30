import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OldExportComponent } from './old-export.component';

describe('OldExportComponent', () => {
  let component: OldExportComponent;
  let fixture: ComponentFixture<OldExportComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OldExportComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OldExportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
