import { z } from 'zod';

// Version 2 is a stable export contract. Amounts are integers in JPY; null means unavailable.
export const SiteSchema = z.enum(['rakuten', 'yahoo']);
const Amount = z.number().int().nullable();
const FieldSchema = z.object({ label: z.string(), value: z.string() });
export const ItemSchema = z.object({
  name: z.string().min(1), url: z.string().url().nullable(), imageUrl: z.string().url().nullable(),
  unitPrice: Amount, quantity: z.number().int().nonnegative().nullable(),
  options: z.string().nullable(), rawText: z.string(),
});
export const OrderSchema = z.object({
  site: SiteSchema, id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  orderedAt: z.string().nullable(), detailUrl: z.string().url(),
  shop: z.object({ name: z.string().nullable(), url: z.string().url().nullable() }),
  status: z.string().nullable(), items: z.array(ItemSchema),
  amounts: z.object({ currency: z.literal('JPY'), subtotal: Amount, shipping: Amount, fees: Amount, discount: Amount, pointsUsed: Amount, total: Amount, breakdown: z.array(FieldSchema) }),
  payment: z.object({ method: z.string().nullable(), details: z.array(FieldSchema) }),
  shipping: z.object({ method: z.string().nullable(), recipient: z.string().nullable(), tracking: z.string().nullable() }),
  details: z.array(FieldSchema), rawText: z.string(), warnings: z.array(z.string()),
});
export const ExportSchema = z.object({
  format: z.literal('shopping-history'), version: z.literal(2), exportedAt: z.string().datetime(),
  period: z.object({ from: z.string(), to: z.string() }), sites: z.array(SiteSchema),
  status: z.enum(['running', 'done', 'stopped', 'error']), orders: z.array(OrderSchema),
  issues: z.array(z.object({ site: SiteSchema, id: z.string(), date: z.string(), detailUrl: z.string().url(), reason: z.string() })).optional(),
});
export type Site = z.infer<typeof SiteSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Order = z.infer<typeof OrderSchema>;
export type ExportData = z.infer<typeof ExportSchema>;
