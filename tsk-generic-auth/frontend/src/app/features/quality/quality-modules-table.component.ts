import { Component, computed, input, signal } from '@angular/core';
import { ModuleQuality } from './library-quality.types';
import { MEASURES, MeasureColumn, RATINGS } from './quality-columns';
import { ModuleSortKey, SortDirection, count, grade, percent, sortModules } from './quality-format';

/** Every library module with the same measures as the totals. Sorted by coverage, lowest first, until a header is clicked. */
@Component({
  selector: 'app-quality-modules-table',
  standalone: true,
  template: `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">
              <button type="button" (click)="sortBy('name')">Module{{ arrow('name') }}</button>
            </th>
            @for (m of measures; track m.key) {
              <th scope="col" [title]="m.label">
                @if (m.key === 'coverage') {
                  <button type="button" (click)="sortBy('coverage')">{{ m.short }}{{ arrow('coverage') }}</button>
                } @else {
                  {{ m.short }}
                }
              </th>
            }
            @for (r of ratings; track r.key) {
              <th scope="col" [title]="r.label + ' rating'">{{ r.short }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index) {
            <tr>
              <th scope="row"><code>{{ row.name ?? '–' }}</code></th>
              @for (m of measures; track m.key) {
                <td [class.lead]="m.key === 'coverage'" [class.attention]="needsAttention(row, m)">{{ show(row, m) }}</td>
              }
              @for (r of ratings; track r.key) {
                <td class="grade" [attr.data-grade]="grade(row.ratings?.[r.key])">{{ grade(row.ratings?.[r.key]) }}</td>
              }
            </tr>
          } @empty {
            <tr><td [attr.colspan]="columnCount">The scan lists no modules.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './quality-modules-table.component.css'
})
export class QualityModulesTableComponent {
  readonly modules = input.required<readonly ModuleQuality[]>();

  protected readonly measures = MEASURES;
  protected readonly ratings = RATINGS;
  protected readonly columnCount = 1 + MEASURES.length + RATINGS.length;
  protected readonly grade = grade;

  protected readonly sortKey = signal<ModuleSortKey>('coverage');
  protected readonly direction = signal<SortDirection>('asc');
  protected readonly rows = computed(() => sortModules(this.modules(), this.sortKey(), this.direction()));

  protected sortBy(key: ModuleSortKey): void {
    if (this.sortKey() === key) {
      this.direction.update(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(key);
      this.direction.set('asc');
    }
  }

  protected arrow(key: ModuleSortKey): string {
    if (this.sortKey() !== key) return '';
    return this.direction() === 'asc' ? ' ▲' : ' ▼';
  }

  protected show(row: ModuleQuality, m: MeasureColumn): string {
    const value = row[m.key];
    return m.kind === 'percent' ? percent(value) : count(value);
  }

  protected needsAttention(row: ModuleQuality, m: MeasureColumn): boolean {
    const value = row[m.key];
    return !!m.issue && value !== undefined && value > 0;
  }
}
