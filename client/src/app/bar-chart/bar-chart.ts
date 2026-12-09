import { Component, computed, input } from '@angular/core';

export interface Bar {
  label: string;
  value: number;
  color?: string;
}

@Component({
  selector: 'app-bar-chart',
  templateUrl: './bar-chart.html',
  styleUrl: './bar-chart.css',
})
export class BarChart {
  bars = input.required<Bar[]>();
  caption = input('Chart');

  protected readonly max = computed(() => Math.max(1, ...this.bars().map((b) => b.value)));

  // A text version of the chart for screen readers
  protected readonly description = computed(
    () => `${this.caption()}: ` + this.bars().map((b) => `${b.label} ${b.value}`).join(', ')
  );

  protected percent(value: number) {
    return (value / this.max()) * 100;
  }
}