import { TestBed } from '@angular/core/testing';

import { CustomToastService } from './custom-toastr.service';

describe('CustomToastrService', () => {
  let service: CustomToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CustomToastService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
