import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ListSummary } from '../../models/list';

@Component({
  selector: 'app-list-card',
  imports: [RouterLink],
  templateUrl: './list-card.html',
  styleUrl: './list-card.css',
})
export class ListCard {
  readonly list = input.required<ListSummary>();
}