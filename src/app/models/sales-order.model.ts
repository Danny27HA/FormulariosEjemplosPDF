export interface SalesOrderItem {
  qty: number;
  partNumber: string;
  description: string;
  rate: number;
}

export interface SalesOrder {
  orderNumber: string;
  date: string;
  salesRep: string;
  terms: string;
  shipMethod: string;
  shipDate: string;

  billToName: string;
  billToCountry: string;

  shipToName: string;
  shipToCountry: string;

  items: SalesOrderItem[];

  creditCardFee: number;
  shipping: number;
}