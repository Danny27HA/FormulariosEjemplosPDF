import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SalesOrderService } from '../../services/sales-order.service';
import { SalesOrder } from '../../models/sales-order.model';

import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import JsBarcode from 'jsbarcode';

@Component({
  selector: 'app-preview',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule],
  templateUrl: './preview.html',
  styleUrls: ['./preview.scss'],
})
export class Preview {
  order: SalesOrder | null = null;

  constructor(private orderSvc: SalesOrderService, public router: Router) {
    this.order = this.orderSvc.get();
    if (!this.order) this.router.navigateByUrl('/');

    // ✅ Fonts para pdfmake
    (pdfMake as any).vfs = (pdfFonts as any).pdfMake?.vfs || (pdfFonts as any).vfs;
  }

  // ✅ Estos 2 getters los usa tu preview.html
  get subtotal(): number {
    const o = this.order;
    if (!o) return 0;
    return o.items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.rate || 0), 0);
  }

  get total(): number {
    const o = this.order;
    if (!o) return 0;
    return this.subtotal + Number(o.creditCardFee ?? 0) + Number(o.shipping ?? 0);
  }

  // ---------- Helpers ----------
  private fmtMoney(n: number): string {
    const v = Number(n || 0);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(v);
  }

  private fmtDate(iso?: string | null): string {
    if (!iso) return '-';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return String(iso);
    return new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }).format(d);
  }

  private async assetToDataUrl(path: string): Promise<string | null> {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${path}`);
      const blob = await res.blob();

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = () => reject(new Error('FileReader failed'));
        r.readAsDataURL(blob);
      });

      if (!dataUrl.startsWith('data:image/')) return null;
      return dataUrl;
    } catch (e) {
      console.error('assetToDataUrl error:', e);
      return null;
    }
  }

  private barcodeToDataUrl(text: string): string {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, text || 'SO', {
      format: 'CODE128',
      displayValue: false,
      margin: 0,
      height: 46,
    });
    return canvas.toDataURL('image/png');
  }

  // ---------- PDF ----------
  async generatePdf() {
    if (!this.order) return;
    const o = this.order;

    // ✅ Logo servido por Angular como /assets/...
    const logo = await this.assetToDataUrl('/assets/aa-logo.png');

    const soText = `SO${o.orderNumber || ''}`.trim();
    const barcode = this.barcodeToDataUrl(soText);

    const subtotal = this.subtotal;
    const fee = Number(o.creditCardFee ?? 0);
    const ship = Number(o.shipping ?? 0);
    const total = subtotal + fee + ship;

    // --- Tabla Items ---
    const itemsBody = [
      [
        { text: 'Qty', style: 'th' },
        { text: 'Part Number', style: 'th' },
        { text: 'Description', style: 'th' },
        { text: 'Rate', style: 'thRight' },
        { text: 'Total', style: 'thRight' },
      ],
      ...o.items.map((it) => [
        { text: String(it.qty ?? ''), style: 'td' },
        { text: it.partNumber || '', style: 'td' },
        { text: it.description || '', style: 'td' },
        { text: this.fmtMoney(Number(it.rate || 0)), style: 'tdRight' },
        { text: this.fmtMoney(Number(it.qty || 0) * Number(it.rate || 0)), style: 'tdRight' },
      ]),
    ];

    // --- Totales (NO se parten + a la derecha + pegados a la tabla) ---
    const totalsBlock = {
      id: 'totalsBlock',
      unbreakable: true, // ✅ no se parte
      margin: [0, 10, 0, 0],
      columns: [
        { width: '*', text: '' }, // ✅ empuja a la derecha
        {
          width: 260,
          table: {
            dontBreakRows: true,
            widths: [160, 100],
            body: [
              [{ text: 'Subtotal:', style: 'totLabel' }, { text: this.fmtMoney(subtotal), style: 'totVal' }],
              [{ text: 'Credit Card Fee:', style: 'totLabel' }, { text: this.fmtMoney(fee), style: 'totVal' }],
              [{ text: 'Shipping:', style: 'totLabel' }, { text: this.fmtMoney(ship), style: 'totVal' }],
              [{ text: 'TOTAL:', style: 'totTotalLabel' }, { text: this.fmtMoney(total), style: 'totTotalVal' }],
            ],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: () => 0,
            paddingLeft: () => 10,
            paddingRight: () => 10,
            paddingTop: () => 6,
            paddingBottom: () => 6,
          },
        },
      ],
    };

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageMargins: [40, 88, 40, 78],

      // ✅ Si el bloque de totales queda muy abajo, hacemos salto antes para que NO se parta
      pageBreakBefore: (currentNode: any) => {
        if (currentNode?.id !== 'totalsBlock') return false;
        // LETTER(792) - top(88) - bottom(78) ≈ 626 de área útil.
        // Si el top ya va muy abajo, forzamos a la siguiente página.
        const top = currentNode?.startPosition?.top ?? 0;
        return top > 520; // umbral seguro para que quepa completo
      },

      header: () => ({
        margin: [40, 22, 40, 0],
        columns: [
          logo ? { image: logo, width: 120, margin: [0, 4, 0, 0] } : { text: '' },
          {
            width: '*',
            stack: [
              { text: 'Sales Order', fontSize: 14, bold: true, alignment: 'right' },
              { text: soText, fontSize: 9, alignment: 'right', margin: [0, 2, 0, 0] },
            ],
          },
        ],
      }),

      // ✅ Footer SIEMPRE con barcode (ya no desaparece)
      footer: (currentPage: number, pageCount: number) => ({
        margin: [40, 0, 40, 18],
        columns: [
          {
            width: 220,
            stack: [
              { image: barcode, width: 210, margin: [0, 0, 0, 2] },
              { text: soText, fontSize: 9, alignment: 'center' },
            ],
          },
          {
            width: '*',
            text: 'AA Medical 9830 W 190th St, Suite M | Mokena, IL 60448',
            fontSize: 9,
            alignment: 'center',
            margin: [0, 18, 0, 0],
          },
          {
            width: 80,
            text: `${currentPage} of ${pageCount}`,
            fontSize: 9,
            alignment: 'right',
            margin: [0, 18, 0, 0],
          },
        ],
      }),

      content: [
        // Info (Bill/Ship/Meta)
        {
          margin: [0, 10, 0, 10],
          columns: [
            {
              width: '*',
              stack: [
                { text: 'Bill To:', bold: true, fontSize: 10, margin: [0, 0, 0, 6] },
                { text: o.billToName || '-', fontSize: 9 },
                { text: o.billToCountry || '-', fontSize: 9 },
              ],
            },
            {
              width: '*',
              stack: [
                { text: 'Ship To:', bold: true, fontSize: 10, margin: [0, 0, 0, 6] },
                { text: o.shipToName || '-', fontSize: 9 },
                { text: o.shipToCountry || '-', fontSize: 9 },
              ],
            },
            {
              width: 220,
              fontSize: 9,
              stack: [
                { columns: [{ text: 'Date:', bold: true, width: 70 }, { text: this.fmtDate(o.date), width: '*' }] },
                {
                  columns: [{ text: 'Sales Rep:', bold: true, width: 70 }, { text: o.salesRep || '-', width: '*' }],
                  margin: [0, 4, 0, 0],
                },
                {
                  columns: [{ text: 'Terms:', bold: true, width: 70 }, { text: o.terms || '-', width: '*' }],
                  margin: [0, 4, 0, 0],
                },
                {
                  columns: [{ text: 'Ship Method:', bold: true, width: 70 }, { text: o.shipMethod || '-', width: '*' }],
                  margin: [0, 4, 0, 0],
                },
                {
                  columns: [{ text: 'Ship Date:', bold: true, width: 70 }, { text: this.fmtDate(o.shipDate), width: '*' }],
                  margin: [0, 4, 0, 0],
                },
              ],
            },
          ],
          columnGap: 18,
        },

        // Tabla multipágina
        {
          table: {
            headerRows: 1,
            widths: [34, 112, '*', 72, 72],
            body: itemsBody,
          },
          layout: {
            hLineColor: '#e6e6ea',
            vLineColor: '#ffffff',
            paddingLeft: () => 6,
            paddingRight: () => 6,
            paddingTop: () => 4,
            paddingBottom: () => 4,
          },
        },

        // ✅ Totales: justo después de la tabla + derecha + sin partir
        totalsBlock,
      ],

      styles: {
        th: { bold: true, fillColor: '#e9e9ec', fontSize: 9, margin: [0, 3, 0, 3] },
        thRight: { bold: true, fillColor: '#e9e9ec', fontSize: 9, alignment: 'right', margin: [0, 3, 0, 3] },
        td: { fontSize: 9, margin: [0, 3, 0, 3] },
        tdRight: { fontSize: 9, alignment: 'right', margin: [0, 3, 0, 3] },

        totLabel: { fontSize: 9, bold: true, fillColor: '#e9e9ec' },
        totVal: { fontSize: 9, fillColor: '#e9e9ec', alignment: 'right' },
        totTotalLabel: { fontSize: 9, bold: true, color: '#ffffff', fillColor: '#2c7aa0', margin: [0, 4, 0, 4] },
        totTotalVal: { fontSize: 9, bold: true, color: '#ffffff', fillColor: '#2c7aa0', alignment: 'right', margin: [0, 4, 0, 4] },
      },
    };

    const filename = `${soText || 'SO'}.pdf`;
    (pdfMake as any).createPdf(docDefinition).download(filename);
  }
}