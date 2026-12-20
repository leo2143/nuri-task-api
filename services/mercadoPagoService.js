import chalk from 'chalk';

const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN;
const MP_API_BASE = 'https://api.mercadopago.com';

const SUBSCRIPTION_CONFIG = {
  reason: 'Nuri Task Premium',
  frequency: 1,
  frequencyType: 'months',
  transactionAmount: Number(process.env.MP_SUBSCRIPTION_AMOUNT) || 15,
  currencyId: 'ARS',
};

async function mpFetch(path, options = {}) {
  const url = `${MP_API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    console.error(chalk.red(`MercadoPago API error [${response.status}]:`, JSON.stringify(data)));
    throw new Error(data.message || `MercadoPago API error: ${response.status}`);
  }

  return data;
}

/** Date válida o null. */
function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Suma un período en UTC; en meses limita al último día del mes destino. Null si el tipo no es soportado. */
function addPeriodUtc(date, frequency, frequencyType) {
  const result = new Date(date.getTime());

  if (frequencyType === 'days') {
    result.setUTCDate(result.getUTCDate() + frequency);
    return result;
  }

  if (frequencyType !== 'months') return null;

  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + frequency);
  const lastDayOfMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), lastDayOfMonth));
  return result;
}

export class MercadoPagoService {
  static async createSubscription({ payerEmail, externalReference, backUrl, notificationUrl }) {
    return mpFetch('/preapproval', {
      method: 'POST',
      body: JSON.stringify({
        reason: SUBSCRIPTION_CONFIG.reason,
        external_reference: externalReference,
        payer_email: payerEmail,
        auto_recurring: {
          frequency: SUBSCRIPTION_CONFIG.frequency,
          frequency_type: SUBSCRIPTION_CONFIG.frequencyType,
          transaction_amount: SUBSCRIPTION_CONFIG.transactionAmount,
          currency_id: SUBSCRIPTION_CONFIG.currencyId,
        },
        back_url: backUrl,
        notification_url: notificationUrl,
      }),
    });
  }

  static async getSubscription(subscriptionId) {
    return mpFetch(`/preapproval/${subscriptionId}`);
  }

  /**
   * Fecha hasta la que el preapproval tiene el período pagado: último cobro más un período.
   * Sin último cobro usa `next_payment_date`; sin ninguno válido, ahora.
   * @returns {Date}
   */
  static computePaidThroughDate(preapproval) {
    const lastChargedDate = parseValidDate(preapproval?.summarized?.last_charged_date);

    if (lastChargedDate) {
      const recurring = preapproval.auto_recurring ?? {};
      const frequency = Number(recurring.frequency) > 0 ? Number(recurring.frequency) : SUBSCRIPTION_CONFIG.frequency;
      const frequencyType = recurring.frequency_type ?? SUBSCRIPTION_CONFIG.frequencyType;
      const paidThroughDate = addPeriodUtc(lastChargedDate, frequency, frequencyType);
      if (paidThroughDate) return paidThroughDate;
    }

    return parseValidDate(preapproval?.next_payment_date) ?? new Date();
  }

  static async cancelSubscription(subscriptionId) {
    return mpFetch(`/preapproval/${subscriptionId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'cancelled' }),
    });
  }
}
