import { Injectable } from '@angular/core';
import { SalesOrder } from '../models/sales-order.model';

@Injectable({ providedIn: 'root' })
export class SalesOrderService {
  private order: SalesOrder | null = null;
  private key = 'sales_order_draft';

  set(order: SalesOrder) {
    this.order = order;
    localStorage.setItem(this.key, JSON.stringify(order));
  }

  get(): SalesOrder | null {
    if (this.order) return this.order;

    const raw = localStorage.getItem(this.key);
    if (!raw) return null;

    this.order = JSON.parse(raw) as SalesOrder;
    return this.order;
  }

  clear() {
    this.order = null;
    localStorage.removeItem(this.key);
  }
}