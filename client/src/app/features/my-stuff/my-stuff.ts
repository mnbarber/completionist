import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LIBRARY_TABS } from '../../models/completion';

@Component({
  selector: 'app-my-stuff',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './my-stuff.html',
  styleUrl: './my-stuff.css',
})
export class MyStuff {
  protected readonly tabs = LIBRARY_TABS;
}