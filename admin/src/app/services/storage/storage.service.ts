import { Injectable } from '@angular/core';
export type AccountType = 'MAIN_ADMIN' | 'SUB_ADMIN' | 'SELLER';

@Injectable({
  providedIn: 'root'
})


export class StorageService {

  constructor() { }

  setToken(params: any){
    localStorage.setItem('token',params);
  }

  getToken(){
    let token = localStorage.getItem('token')
    return token;
  }


  setUserDetails(params: any){
    localStorage.setItem('stmuser', JSON.stringify(params));
  }

  getUserDetails(): any {
    const userDetails = localStorage.getItem('stmuser');
    return userDetails ? JSON.parse(userDetails) : null;
  }
  

  setIsAdmin(params: any){
    localStorage.setItem('is_admin',params);
  }

  getIsAdmin(){
    let isAdmin = localStorage.getItem('is_admin')
    return isAdmin;
  }

  // storage.service.ts

  
setAccountType(type: 'MAIN_ADMIN' | 'SUB_ADMIN' | 'SELLER') {
  localStorage.setItem('accountType', type);
}


getAccountType(): AccountType | null {
  const v = localStorage.getItem('accountType');
  if (v === 'MAIN_ADMIN' || v === 'SUB_ADMIN' || v === 'SELLER') return v;
  return null;
}


  
}
