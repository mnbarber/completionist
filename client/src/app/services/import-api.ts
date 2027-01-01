import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { ImportItem } from './import-parsers';

export interface ImportResult {
  title: string;
  outcome: 'added' | 'duplicate' | 'unmatched' | 'invalid' | 'error';
}

@Injectable({ providedIn: 'root' })
export class ImportApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/api/import`;

  send(importId: string, items: ImportItem[]) {
    return this.http.post<{ results: ImportResult[] }>(this.base, { importId, items });
  }

  undo(importId: string) {
    return this.http.delete<{ deleted: number }>(`${this.base}/${importId}`);
  }
}