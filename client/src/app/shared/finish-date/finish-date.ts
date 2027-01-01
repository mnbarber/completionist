import { Component, computed, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DatePrecision, MONTH_NAMES, precisionOf } from '../../models/dates';

const todayIso = () => new Date().toLocaleDateString('en-CA');

/**
 * A finish date that can be a day, a month, or just a year, for when you don't remember
 * exactly. Works like any form field: formControlName="finishedOn" gets "2024-03-05",
 * "2024-03", "2024", or '' while it's incomplete.
 */
@Component({
  selector: 'app-finish-date',
  templateUrl: './finish-date.html',
  styleUrl: './finish-date.css',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FinishDate), multi: true },
  ],
})
export class FinishDate implements ControlValueAccessor {
  protected readonly precisions: { id: DatePrecision; label: string }[] = [
    { id: 'day', label: 'Day' },
    { id: 'month', label: 'Month' },
    { id: 'year', label: 'Year' },
  ];
  protected readonly monthNames = MONTH_NAMES;
  protected readonly thisYear = new Date().getFullYear();

  protected readonly precision = signal<DatePrecision>('day');
  // Each part is kept separately, so switching Day -> Year -> Day doesn't lose anything
  protected readonly day = signal(todayIso());
  protected readonly month = signal(Number(todayIso().slice(5, 7)));
  protected readonly year = signal(new Date().getFullYear());
  protected readonly disabled = signal(false);

  protected readonly value = computed(() => {
    const y = this.year();
    const validYear = Number.isInteger(y) && y >= 1000 && y <= this.thisYear;
    switch (this.precision()) {
      case 'day':
        return this.day();
      case 'month':
        return validYear ? `${y}-${String(this.month()).padStart(2, '0')}` : '';
      default:
        return validYear ? String(y) : '';
    }
  });

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    const v = value ?? '';
    this.precision.set(precisionOf(v));
    if (!v) return;
    this.year.set(Number(v.slice(0, 4)));
    if (v.length >= 7) this.month.set(Number(v.slice(5, 7)));
    if (v.length >= 10) this.day.set(v);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected setPrecision(p: DatePrecision) {
    // Carry what's known across, so picking "Month" after a day keeps that month and year
    if (p !== 'day' && this.precision() === 'day' && this.day()) {
      this.year.set(Number(this.day().slice(0, 4)));
      this.month.set(Number(this.day().slice(5, 7)));
    }
    this.precision.set(p);
    this.emit();
  }

  protected setDay(v: string) {
    this.day.set(v);
    this.emit();
  }

  protected setMonth(v: string) {
    this.month.set(Number(v));
    this.emit();
  }

  protected setYear(v: string) {
    this.year.set(Number(v));
    this.emit();
  }

  private emit() {
    this.onChange(this.value());
  }
}
