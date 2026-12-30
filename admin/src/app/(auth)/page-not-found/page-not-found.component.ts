import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StorageService } from '../../services/storage/storage.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-page-not-found',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './page-not-found.component.html',
  styleUrl: './page-not-found.component.scss'
})
export class PageNotFoundComponent implements OnInit {

 public is_admin = false;

  constructor(private storage: StorageService) {}

  ngOnInit(): void {
    const raw = this.storage.getIsAdmin(); // should return number 0/1
    this.is_admin = Number(raw) === 1;

    console.log("raw =", raw, "rawType:", typeof raw);
    console.log("is_admin =", this.is_admin, "Type:", typeof this.is_admin);
  }
  
}
