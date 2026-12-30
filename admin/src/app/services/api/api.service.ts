import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ToastrService } from 'ngx-toastr';
import { Observable, BehaviorSubject } from 'rxjs';
import { CustomToastService } from '../toastr/custom-toastr.service';


@Injectable({
  providedIn: 'root'
})
export class ApiService {

  private baseUrl = environment.baseurl;
  private authurl = environment.authurl;


  constructor(private http: HttpClient, private toastr: ToastrService, private customToast: CustomToastService) { }

  setHeaders() {
    return ({ 'Access-Control-Allow-Origin': '*', 'Authorization': localStorage.getItem('token') || '' });
  }

  get(url: any) {
    const headers = this.setHeaders();
    return this.http.get(this.baseUrl + url, { headers });
  }

  post(url: any, body: any) {
    const headers = this.setHeaders();    
    return this.http.post(this.baseUrl + url , body, { headers });
  }

  postAuth(url: any, body: any) {
    const headers = this.setHeaders();
    return this.http.post(this.authurl + url , body, { headers } );
  }


  // resetPassword(url: any, body: any, token : any){
  //   const headers = ({ 'Access-Control-Allow-Origin': '*', 'Authorization': token || '' })

  //   console.log('headers =', headers);
  //   console.log('url =', url);
  //   console.log('body =', body);
    
  //   return this.http.post(this.authurl + url , body, { headers } );
  // }
  

  resetPassword(url: any, body: any, token: any) {
    const headers = new HttpHeaders({
      'Authorization': token || ''
    });
  
    console.log('headers =', headers);
    console.log('url =', url);
    console.log('body =', body);

    return this.http.post(this.baseUrl + url, body, { headers });
  }
  

  delete(url: any, id: any) {
    const headers = this.setHeaders();
    return this.http.delete(this.baseUrl + url + id, { headers });
  }


  getBlob(url: any): Observable<any> {
    let headers: any = {}
    headers = this.setHeaders();
    // headers.responseType = 'blob';
    return this.http.get(this.baseUrl + url, { responseType: 'blob', headers: headers });
  }

  postBlob(url: any, data : any ): Observable<any> {
    let headers: any = {}
    headers = this.setHeaders();
    // headers.responseType = 'blob';
    return this.http.post(this.baseUrl + url, data, { responseType: 'blob', headers: headers });
  }

  successMessage(message: any){
    this.customToast.showToast('success', message);

  }

  errorMessage(message: any){
    this.customToast.showToast('danger', message);
  }

  solidErrorMessage(message: any){
    this.customToast.showToast('solid-danger', message);
  }

  solidSuccessMessage(message: any){
    this.customToast.showToast('solid-success', message);
  }


  exceptionHandling(error: any){
    if(error && error.error && error.error.message){
      this.toastr.error(error.error.message);
    }
    else if(error && error.error){
      this.toastr.error(error.error);
    }
    else{
      this.toastr.error("Request Failed");
    }
  }

}
