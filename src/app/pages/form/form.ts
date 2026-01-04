import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SalesOrderService } from '../../services/sales-order.service';
import { SalesOrder } from '../../models/sales-order.model';
import { Subscription } from 'rxjs';
import { startWith } from 'rxjs/operators';

// Angular Material
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';

@Component({
  selector: 'app-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,

    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatDividerModule,
  ],
  templateUrl: './form.html',
  styleUrls: ['./form.scss'],
})
export class Form implements OnDestroy {
  form;

  subtotalValue = 0;
  totalValue = 0;
  private sub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private orderSvc: SalesOrderService
  ) {
    // ✅ OJO: Datepicker usa Date (no string)
    this.form = this.fb.group({
      orderNumber: ['', Validators.required],
      date: [null as Date | null, Validators.required],
      salesRep: [''],
      terms: ['Prepaid'],
      shipMethod: ['Pick Up/ Take With'],
      shipDate: [null as Date | null],

      billToName: [''],
      billToCountry: ['United States'],

      shipToName: [''],
      shipToCountry: ['United States'],

      creditCardFee: [0],
      shipping: [0],

      items: this.fb.array([this.newItem()]),
    });

    // ✅ Recalcular en vivo
    this.sub = this.form.valueChanges
      .pipe(startWith(this.form.getRawValue()))
      .subscribe(() => {
        const items = this.items.getRawValue() as any[];
        this.subtotalValue = items.reduce(
          (acc, it) => acc + Number(it.qty) * Number(it.rate),
          0
        );

        const fee = Number(this.form.value.creditCardFee ?? 0);
        const ship = Number(this.form.value.shipping ?? 0);
        this.totalValue = this.subtotalValue + fee + ship;
      });
  }

  get items() {
    return this.form.get('items') as FormArray;
  }

  newItem() {
    return this.fb.group({
      qty: [1, [Validators.required, Validators.min(1)]],
      partNumber: ['', Validators.required],
      description: ['', Validators.required],
      rate: [0, [Validators.required, Validators.min(0)]],
    });
  }

  addItem() {
    this.items.push(this.newItem());
  }

  removeItem(i: number) {
    if (this.items.length > 1) this.items.removeAt(i);
  }

  private toISODate(d: Date | null | undefined): string {
    if (!d) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  goPreview() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue() as any;

    const order: SalesOrder = {
      ...raw,
      date: this.toISODate(raw.date),
      shipDate: this.toISODate(raw.shipDate),
    };

    this.orderSvc.set(order);
    this.router.navigateByUrl('/preview');
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}