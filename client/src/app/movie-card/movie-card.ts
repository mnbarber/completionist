import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Completion } from '../models/completion';

@Component({
  selector: 'app-movie-card',
  imports: [DatePipe, RouterLink],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.css',
})
export class MovieCard {
  completion = input.required<Completion>();
  username = input<string>();
  canDelete = input(true);
  remove = output<string>();
  started = output<string>();
  finished = output<string>();
}