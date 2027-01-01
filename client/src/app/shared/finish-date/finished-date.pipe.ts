import { Pipe, PipeTransform } from '@angular/core';
import { formatFinished } from '../../models/dates';

// {{ w.finishedOn | finishedDate }} shows "Mar 5, 2024", "March 2024", or "2024"
@Pipe({ name: 'finishedDate' })
export class FinishedDatePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatFinished(value);
  }
}
