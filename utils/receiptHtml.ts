import { Order, BusinessInfo } from '@/types';
import { formatCurrency } from '@/utils/helpers';

export function generateReceiptHtml(order: Order, businessInfo: BusinessInfo): string {
  const logoHtml = businessInfo.logoUri
    ? `<img src="${businessInfo.logoUri}" style="width:80px;height:80px;object-fit:contain;border-radius:12px;margin-bottom:8px;" />`
    : `<div style="width:64px;height:64px;border-radius:32px;background:#1B5E20;display:flex;align-items:center;justify-content:center;margin-bottom:8px;">
        <span style="color:#fff;font-size:28px;font-weight:bold;">${businessInfo.name.charAt(0).toUpperCase()}</span>
       </div>`;

  const itemsHtml = order.items.map(ci => {
    const addOnsPrice = ci.selectedAddOns?.reduce((s, sa) => s + sa.addOn.price * sa.quantity, 0) ?? 0;
    const lineTotal = (ci.menuItem.price + addOnsPrice) * ci.quantity;
    const addOnsHtml = ci.selectedAddOns?.map(sa =>
      `<tr>
        <td style="padding:1px 0 1px 20px;font-size:11px;color:#888;">
          + ${sa.quantity > 1 ? `${sa.quantity}x ` : ''}${sa.addOn.name}
        </td>
        <td style="text-align:right;font-size:11px;color:#888;">
          ${sa.addOn.price > 0 ? formatCurrency(sa.addOn.price * sa.quantity) : ''}
        </td>
      </tr>`
    ).join('') ?? '';

    return `
      <tr>
        <td style="padding:4px 0;font-size:13px;">${ci.quantity}x ${ci.menuItem.name}</td>
        <td style="text-align:right;padding:4px 0;font-size:13px;">${formatCurrency(lineTotal)}</td>
      </tr>
      ${addOnsHtml}
    `;
  }).join('');

  const correctionHtml = order.status === 'corrected' && order.correctedFrom
    ? `<p style="font-size:11px;color:#F57C00;margin:4px 0;">Corrected from: ${order.correctedFrom}</p>`
    : '';

  const dateStr = new Date(order.date).toLocaleString();

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          font-family: 'Courier New', monospace;
          width: 280px;
          margin: 0 auto;
          padding: 16px 8px;
          color: #1a1a1a;
        }
        .center { text-align: center; }
        .divider {
          border-top: 1px dashed #ccc;
          margin: 10px 0;
        }
        .double-divider {
          border-top: 2px solid #333;
          margin: 10px 0;
        }
        table { width: 100%; border-collapse: collapse; }
      </style>
    </head>
    <body>
      <div class="center">
        ${logoHtml}
        <h2 style="font-size:16px;font-weight:bold;margin-bottom:2px;">${businessInfo.name}</h2>
        ${businessInfo.address ? `<p style="font-size:11px;color:#555;margin:2px 0;">${businessInfo.address}</p>` : ''}
        ${businessInfo.phone ? `<p style="font-size:11px;color:#555;margin:2px 0;">Tel: ${businessInfo.phone}</p>` : ''}
        ${businessInfo.tin ? `<p style="font-size:11px;color:#555;margin:2px 0;">TIN: ${businessInfo.tin}</p>` : ''}
        ${businessInfo.email ? `<p style="font-size:11px;color:#555;margin:2px 0;">${businessInfo.email}</p>` : ''}
      </div>

      <div class="divider"></div>

      <table>
        <tr>
          <td style="font-size:12px;font-weight:bold;">Invoice #</td>
          <td style="text-align:right;font-size:12px;">${order.invoiceNumber}</td>
        </tr>
        <tr>
          <td style="font-size:11px;color:#555;">Date</td>
          <td style="text-align:right;font-size:11px;color:#555;">${dateStr}</td>
        </tr>
        <tr>
          <td style="font-size:11px;color:#555;">Payment</td>
          <td style="text-align:right;font-size:11px;color:#555;">${order.paymentMethod}</td>
        </tr>
        ${order.status !== 'completed' ? `
        <tr>
          <td style="font-size:11px;color:#F57C00;">Status</td>
          <td style="text-align:right;font-size:11px;color:#F57C00;">${order.status.toUpperCase()}</td>
        </tr>` : ''}
      </table>

      ${correctionHtml}

      <div class="double-divider"></div>

      <table>
        <thead>
          <tr>
            <th style="text-align:left;font-size:12px;padding-bottom:4px;font-weight:bold;">Item</th>
            <th style="text-align:right;font-size:12px;padding-bottom:4px;font-weight:bold;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div class="double-divider"></div>

      <table>
        <tr>
          <td style="font-size:16px;font-weight:bold;padding:4px 0;">TOTAL</td>
          <td style="text-align:right;font-size:16px;font-weight:bold;padding:4px 0;">${formatCurrency(order.total)}</td>
        </tr>
      </table>

      <div class="divider"></div>

      <div class="center">
        <p style="font-size:11px;color:#555;margin:8px 0 2px;">Invoice Range: ${businessInfo.invoicePrefix}-${String(businessInfo.invoiceRangeStart).padStart(6, '0')} to ${businessInfo.invoicePrefix}-${String(businessInfo.invoiceRangeEnd).padStart(6, '0')}</p>
        <p style="font-size:12px;font-weight:bold;margin:8px 0 4px;">Thank you for your purchase!</p>
        <p style="font-size:10px;color:#888;">Powered by ZeePOs</p>
      </div>
    </body>
    </html>
  `;
}
