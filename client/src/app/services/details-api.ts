import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { MediaType } from '../models/completion';
import { MediaDetails, PersonDetails } from '../models/details';

@Injectable({ providedIn: 'root' })
export class DetailsApi {
  private http = inject(HttpClient);

  get(type: MediaType, id: string) {
    return this.http.get<MediaDetails>(`${environment.apiUrl}/api/details/${type}/${id}`);
  }

  person(id: string) {
    return this.http.get<PersonDetails>(`${environment.apiUrl}/api/person/${id}`);
  }
}