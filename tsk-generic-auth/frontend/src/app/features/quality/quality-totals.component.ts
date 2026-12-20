import { Component, input } from '@angular/core';
import { QualityMeasures } from './library-quality.types';
import { MEASURES, MeasureColumn, RATINGS } from './quality-columns';
import { count, grade, percent } from './quality-format';

/** The library as a whole: coverage first, then every measure as a small tile, then the three ratings. */
@Component({
  selector: 'app-quality-totals',
  standalone: true,
  template: `
    <div class="tiles">
      @for (m of measures; track m.key) {
        <div class="tile" [class.lead]="m.key === 'coverage'" [class.attention]="needsAttention(m)">
          <span class="value">{{ show(m) }}</span>
          <span class="label">{{ m.label }}</span>
        </div>
      }
    </div>
    <div class="ratings">
      @for (r of ratings; track r.key) {
        <div class="rating">
          <span class="grade" [attr.data-grade]="grade(totals().ratings?.[r.key])">{{ grade(totals().ratings?.[r.key]) }}</span>
          <span class="label">{{ r.label }}</span>
        </div>
      }
    </div>
  `,
  styleUrl: './quality-totals.component.css'
})
export class QualityTotalsComponent {
  readonly totals = input.required<QualityMeasures>();

  protected readonly measures = MEASURES;
  protected readonly ratings = RATINGS;
  protected readonly grade = grade;

  protected show(m: MeasureColumn): string {
    const value = this.totals()[m.key];
    return m.kind === 'percent' ? percent(value) : count(value);
  }

  protected needsAttention(m: MeasureColumn): boolean {
    const value = this.totals()[m.key];
    return !!m.issue && value !== undefined && value > 0;
  }
}
